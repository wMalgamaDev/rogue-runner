import * as THREE from "three";
import { state } from "./state.js";
import { buildDefaultGroup, getWorldPpu } from "./schema.js";
import { getAtlasFrameTexture, getFallbackSurfaceTexture, getFallbackBillboardTexture } from "./threeTextures.js";
import { getRandomizedSurfaceTexture } from "./surfaceAtlas.js";

const DEG2RAD = Math.PI / 180;

export class TunnelRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, stencil: false, powerPreference: "high-performance" });
        this._lastRenderScale = 1;
        this.renderer.setPixelRatio(1);
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(60, 1, 1, 6000);

        this.ambientLight = new THREE.AmbientLight(0xffffff, 1);
        this.scene.add(this.ambientLight);

        this.pointLights = [];
        for (let i = 0; i < 8; i++) {
            const pl = new THREE.PointLight(0xffe4a0, 0, 600, 0.8);
            pl.visible = true;
            this.scene.add(pl);
            this.pointLights.push(pl);
        }

        this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial());
        this.floorMesh.rotation.x = -Math.PI / 2;

        this.ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial());
        this.ceilMesh.rotation.x = Math.PI / 2;

        this.leftWallMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial());
        this.leftWallMesh.rotation.y = Math.PI / 2;

        this.rightWallMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial());
        this.rightWallMesh.rotation.y = -Math.PI / 2;

        this.scene.add(this.floorMesh, this.ceilMesh, this.leftWallMesh, this.rightWallMesh);

        this.billboardGroup = new THREE.Group();
        this.scene.add(this.billboardGroup);
        this.debugZoneMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xffdc50, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
        );
        this.debugZoneMesh.visible = false;
        this.scene.add(this.debugZoneMesh);
        this._lastBgHex = "";
        this._lastFogHex = "";
        this._lastFov = 0;
        this._lastFar = 0;
        this._lastViewSig = "";

        this.spritePool = [];
        this.shadowPool = [];
        this.hitboxPool = [];
        this.hpBarPool = [];
        this.glowMarkerPool = [];
        this.glowSphereGeo = new THREE.SphereGeometry(8, 10, 8);

        this.shadowGeo = new THREE.CircleGeometry(1, 16);
        this.shadowGeo.rotateX(-Math.PI / 2);
        this.planeGeo = new THREE.PlaneGeometry(1, 1);
        this.planeEdgesGeo = new THREE.EdgesGeometry(this.planeGeo);
        this.boxEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    }

    resize(width, height) {
        if (width <= 0 || height <= 0) return;
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
    }

    applySurfaceMaterial(mesh, tex, repeatU, repeatV, offsetU, offsetV) {
        if (mesh.material.map !== tex) {
            mesh.material.map = tex;
            mesh.material.needsUpdate = true;
        }
        tex.repeat.set(repeatU, repeatV);
        tex.offset.set(offsetU, offsetV);
    }

    pickSimpleSurfaceTexture(kind, animStep) {
        const cfg = state.gameConfig;
        if (!cfg) return getFallbackSurfaceTexture(kind);
        const candidates = Object.values(cfg.entities)
            .filter(e => e.kind === kind && (e.spawnWeight || 0) > 0 && e.frames?.length > 0);
        if (candidates.length === 0) return getFallbackSurfaceTexture(kind);
        candidates.sort((a, b) => (b.spawnWeight || 0) - (a.spawnWeight || 0));
        const chosen = candidates[0];
        const fr = chosen.frames[animStep % chosen.frames.length];
        return getAtlasFrameTexture(fr, true) || getFallbackSurfaceTexture(kind);
    }

    updateCorridor(wCfg, worldDistance, animTime) {
        const lanes = wCfg.laneCount || 3;
        const roadW = wCfg.laneWidth * lanes;
        const wallH = Math.max(1, wCfg.wallHeight || 420);
        const depth = Math.max(100, (wCfg.maxZ || 2200) + 600);
        const tileD = Math.max(1, wCfg.tileDepth || 140);
        const tileW = Math.max(1, wCfg.laneWidth || 140);
        const centerZ = 400 - depth / 2;

        const bgHex = wCfg.bgColor || "#000000";
        const fogHex = wCfg.fogColor || "#000000";
        if (this._lastBgHex !== bgHex) {
            this.scene.background = new THREE.Color(bgHex);
            this._lastBgHex = bgHex;
        }
        if (!this.scene.fog) {
            this.scene.fog = new THREE.Fog(fogHex, wCfg.fogNear || 600, wCfg.fogFar || wCfg.maxZ || 2100);
            this._lastFogHex = fogHex;
        } else {
            if (this._lastFogHex !== fogHex) {
                this.scene.fog.color.set(fogHex);
                this._lastFogHex = fogHex;
            }
            this.scene.fog.near = wCfg.fogNear ?? 600;
            this.scene.fog.far = wCfg.fogFar ?? wCfg.maxZ ?? 2100;
        }

        const ambLevel = Number.isFinite(Number(wCfg.ambientLight)) ? Math.max(0, Number(wCfg.ambientLight)) : 1;
        this.ambientLight.color.set(wCfg.lightColor || "#ffffff");
        this.ambientLight.intensity = ambLevel;

        const fps = state.gameConfig?.fps || 10;
        const animStep = Math.floor(animTime * fps);
        const useRandom = wCfg.randomTiles !== false;
        const tilesAlongZ = depth / tileD;
        const tileProgress = worldDistance / tileD;

        if (!useRandom) {
            const scrollV = -(tileProgress % 1);
            const floorTex = this.pickSimpleSurfaceTexture("floor", animStep);
            this.applySurfaceMaterial(this.floorMesh, floorTex, lanes, tilesAlongZ, 0, scrollV);
            this.floorMesh.scale.set(roadW, depth, 1);
            this.floorMesh.position.set(0, 0, centerZ);

            this.ceilMesh.visible = wCfg.showCeiling !== false;
            if (this.ceilMesh.visible) {
                const ceilTex = this.pickSimpleSurfaceTexture("ceiling", animStep);
                this.applySurfaceMaterial(this.ceilMesh, ceilTex, lanes, tilesAlongZ, 0, -scrollV);
                this.ceilMesh.scale.set(roadW, depth, 1);
                this.ceilMesh.position.set(0, wallH, centerZ);
            }

            const showWalls = wCfg.showWalls !== false;
            this.leftWallMesh.visible = showWalls;
            this.rightWallMesh.visible = showWalls;
            if (showWalls) {
                const wallTex = this.pickSimpleSurfaceTexture("wall", animStep);
                const repeatY = wallH / tileW;
                this.applySurfaceMaterial(this.leftWallMesh, wallTex, tilesAlongZ, repeatY, scrollV, 0);
                this.leftWallMesh.scale.set(depth, wallH, 1);
                this.leftWallMesh.position.set(-roadW / 2, wallH / 2, centerZ);

                if (!this._rightWallSimpleTex || this._rightWallSimpleTex._src !== wallTex) {
                    if (this._rightWallSimpleTex) this._rightWallSimpleTex.dispose();
                    this._rightWallSimpleTex = wallTex.clone();
                    this._rightWallSimpleTex._src = wallTex;
                }
                this.applySurfaceMaterial(this.rightWallMesh, this._rightWallSimpleTex, tilesAlongZ, repeatY, -scrollV, 0);
                this.rightWallMesh.scale.set(depth, wallH, 1);
                this.rightWallMesh.position.set(roadW / 2, wallH / 2, centerZ);
            }
            return;
        }

        const seed = Number.isFinite(wCfg.tileSeed) ? wCfg.tileSeed : 1337;

        // Пол (y = 0)
        const floorSheet = getRandomizedSurfaceTexture({
            kind: "floor",
            cols: lanes,
            animStep,
            seed,
            salt: 1,
            transpose: false
        });
        const repeatV = tilesAlongZ / floorSheet.rows;
        const scrollV = (tileProgress / floorSheet.rows) % 1;
        this.applySurfaceMaterial(this.floorMesh, floorSheet.texture, floorSheet.colScale, repeatV, 0, scrollV);
        this.floorMesh.scale.set(roadW, depth, 1);
        this.floorMesh.position.set(0, 0, centerZ);

        // Потолок (y = wallH)
        this.ceilMesh.visible = wCfg.showCeiling !== false;
        if (this.ceilMesh.visible) {
            const ceilSheet = getRandomizedSurfaceTexture({
                kind: "ceiling",
                cols: lanes,
                animStep,
                seed,
                salt: 2,
                transpose: false
            });
            this.applySurfaceMaterial(this.ceilMesh, ceilSheet.texture, ceilSheet.colScale, repeatV, 0, -scrollV);
            this.ceilMesh.scale.set(roadW, depth, 1);
            this.ceilMesh.position.set(0, wallH, centerZ);
        }

        // Стены (x = -roadW/2 левая, x = +roadW/2 правая)
        const showWalls = wCfg.showWalls !== false;
        this.leftWallMesh.visible = showWalls;
        this.rightWallMesh.visible = showWalls;
        if (showWalls) {
            const wallRowsY = Math.max(1, Math.round(wallH / tileW));
            const leftSheet = getRandomizedSurfaceTexture({
                kind: "wall",
                cols: wallRowsY,
                animStep,
                seed,
                salt: 3,
                transpose: true
            });
            const repeatU = tilesAlongZ / leftSheet.rows;
            const scrollU = (tileProgress / leftSheet.rows) % 1;
            this.applySurfaceMaterial(this.leftWallMesh, leftSheet.texture, repeatU, leftSheet.colScale, scrollU, 0);
            this.leftWallMesh.scale.set(depth, wallH, 1);
            this.leftWallMesh.position.set(-roadW / 2, wallH / 2, centerZ);

            const rightSheet = getRandomizedSurfaceTexture({
                kind: "wall",
                cols: wallRowsY,
                animStep,
                seed,
                salt: 4,
                transpose: true
            });
            this.applySurfaceMaterial(this.rightWallMesh, rightSheet.texture, repeatU, rightSheet.colScale, -scrollU, 0);
            this.rightWallMesh.scale.set(depth, wallH, 1);
            this.rightWallMesh.position.set(roadW / 2, wallH / 2, centerZ);
        }
    }

    updateCamera(wCfg, playerDistZ = 180) {
        const nextFov = wCfg.fov || 60;
        const nextFar = (wCfg.maxZ || 2200) + 800;
        if (this._lastFov !== nextFov || this._lastFar !== nextFar) {
            this.camera.fov = nextFov;
            this.camera.far = nextFar;
            this.camera.updateProjectionMatrix();
            this._lastFov = nextFov;
            this._lastFar = nextFar;
        }

        const pitch = (wCfg.camPitch ?? 12) * DEG2RAD;
        const yaw = (wCfg.camYaw ?? 0) * DEG2RAD;
        const roll = (wCfg.camRoll ?? 0) * DEG2RAD;

        const arm = Number.isFinite(wCfg.camZOffset) ? wCfg.camZOffset : 480;
        const baseY = Number.isFinite(wCfg.camHeight) ? wCfg.camHeight : 190;

        // В Three.js взгляд вдаль — это -Z, поэтому игрок на -playerDistZ
        const player3dZ = -playerDistZ;

        // Независимая позиция камеры: высота (py) и дистанция (arm) не меняют углы pitch/yaw
        const px = Math.sin(yaw) * arm;
        const py = baseY;
        const pz = player3dZ + Math.cos(yaw) * arm;

        const dirX = -Math.sin(yaw) * Math.cos(pitch);
        const dirY = -Math.sin(pitch);
        const dirZ = -Math.cos(yaw) * Math.cos(pitch);

        this.camera.position.set(px, py, pz);
        this.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
        this.camera.lookAt(px + dirX * 100, py + dirY * 100, pz + dirZ * 100);

        const offX = Number(wCfg.camOffsetX) || 0;
        const offY = Number(wCfg.camOffsetY) || 0;
        const cw = this.canvas?.width || 1;
        const ch = this.canvas?.height || 1;
        const viewSig = `${cw}_${ch}_${offX}_${offY}`;
        if (this._lastViewSig !== viewSig) {
            this._lastViewSig = viewSig;
            if (offX !== 0 || offY !== 0) {
                this.camera.setViewOffset(cw, ch, -(offX / 100) * cw, -(offY / 100) * ch, cw, ch);
            } else if (this.camera.view) {
                this.camera.clearViewOffset();
            }
        }
    }

    acquireSprite(idx) {
        if (!this.spritePool[idx]) {
            const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, emissive: 0x000000 });
            const mesh = new THREE.Mesh(this.planeGeo, mat);
            this.billboardGroup.add(mesh);
            this.spritePool[idx] = mesh;
        }
        this.spritePool[idx].visible = true;
        return this.spritePool[idx];
    }

    acquireShadow(idx) {
        if (!this.shadowPool[idx]) {
            const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false });
            const mesh = new THREE.Mesh(this.shadowGeo, mat);
            this.billboardGroup.add(mesh);
            this.shadowPool[idx] = mesh;
        }
        this.shadowPool[idx].visible = true;
        return this.shadowPool[idx];
    }

    acquireHpBar(idx) {
        if (!this.hpBarPool[idx]) {
            const group = new THREE.Group();
            const bgMesh = new THREE.Mesh(this.planeGeo, new THREE.MeshBasicMaterial({ color: 0x111111, depthTest: false, side: THREE.DoubleSide }));
            const fillMesh = new THREE.Mesh(this.planeGeo, new THREE.MeshBasicMaterial({ color: 0xef4444, depthTest: false, side: THREE.DoubleSide }));
            fillMesh.position.z = 0.2;
            group.add(bgMesh, fillMesh);
            group.userData = { bgMesh, fillMesh };
            this.billboardGroup.add(group);
            this.hpBarPool[idx] = group;
        }
        this.hpBarPool[idx].visible = true;
        return this.hpBarPool[idx];
    }

    acquireGlowMarker(idx) {
        if (!this.glowMarkerPool[idx]) {
            const mat = new THREE.MeshBasicMaterial({ color: 0xffe4a0, wireframe: true });
            const mesh = new THREE.Mesh(this.glowSphereGeo, mat);
            this.billboardGroup.add(mesh);
            this.glowMarkerPool[idx] = mesh;
        }
        this.glowMarkerPool[idx].visible = true;
        return this.glowMarkerPool[idx];
    }

    acquireHitbox(idx) {
        if (!this.hitboxPool[idx]) {
            const mat = new THREE.LineBasicMaterial({ color: 0xff3b3b });
            const line = new THREE.LineSegments(this.planeEdgesGeo, mat);
            this.billboardGroup.add(line);
            this.hitboxPool[idx] = line;
        }
        this.hitboxPool[idx].visible = true;
        return this.hitboxPool[idx];
    }

    renderScene({ items, worldDistance, animTime, playerZ = 180, collisionZoneZ = null }) {
        const cfg = state.gameConfig;
        if (!cfg) return;
        const wCfg = cfg.world || buildDefaultGroup("world");
        const ppu = getWorldPpu(cfg);
        const sCfg = cfg.spawn || buildDefaultGroup("spawn");

        const targetScale = Math.max(0.25, Math.min(2, Number(wCfg.renderScale) || 0.75));
        if (this._lastRenderScale !== targetScale) {
            this.renderer.setPixelRatio(targetScale);
            this._lastRenderScale = targetScale;
        }

        this.updateCorridor(wCfg, worldDistance, animTime);
        this.updateCamera(wCfg, playerZ);

        for (let i = 0; i < this.spritePool.length; i++) this.spritePool[i].visible = false;
        for (let i = 0; i < this.shadowPool.length; i++) this.shadowPool[i].visible = false;
        for (let i = 0; i < this.hitboxPool.length; i++) this.hitboxPool[i].visible = false;
        for (let i = 0; i < this.hpBarPool.length; i++) this.hpBarPool[i].visible = false;
        for (let i = 0; i < this.pointLights.length; i++) this.pointLights[i].intensity = 0;
        for (let i = 0; i < this.glowMarkerPool.length; i++) this.glowMarkerPool[i].visible = false;

        if (collisionZoneZ !== null) {
            const roadW = wCfg.laneWidth * (wCfg.laneCount || 3);
            this.debugZoneMesh.visible = true;
            this.debugZoneMesh.scale.set(roadW, 1, collisionZoneZ * 2);
            this.debugZoneMesh.position.set(0, 1, -playerZ);
        } else {
            this.debugZoneMesh.visible = false;
        }

        let spIdx = 0, shIdx = 0, hbIdx = 0, hpIdx = 0, glIdx = 0, gmIdx = 0;
        const kindColors = { player: "#d4d4d4", obstacle: "#a3a3a3", coin: "#e5e5e5", decor: "#666666", enemy: "#f87171", projectile: "#fbbf24", destructible: "#38bdf8" };

        const orderedItems = items.length > 1
            ? [...items].sort((a, b) => Math.abs((a.z ?? 0) - playerZ) - Math.abs((b.z ?? 0) - playerZ))
            : items;
        for (const item of orderedItems) {
            const ent = cfg.entities[item.entityKey];
            if (!ent) continue;

            const sc = ent.scale || 1;
            const dw = ent.drawW * sc;
            const dh = ent.drawH * sc;
            const wx = item.x;
            const wy = item.y || 0;
            // Глубина вдаль по -Z
            const wz = -item.z;

            if (item.hasShadow && (sCfg.shadowAlpha || 0) > 0) {
                const sh = this.acquireShadow(shIdx++);
                const r = item.shadowRadius || 32;
                sh.scale.set(r, 1, r * 0.45);
                sh.position.set(wx, 0.5, wz);
                sh.material.opacity = sCfg.shadowAlpha;
            }

            const sp = this.acquireSprite(spIdx++);
            let tex = null;
            if (state.atlasLoaded && ent.frames?.length > 0) {
                const fr = ent.frames[Math.floor(animTime * cfg.fps) % ent.frames.length];
                tex = getAtlasFrameTexture(fr, false);
            }
            if (!tex) {
                tex = getFallbackBillboardTexture(item.tintHex || kindColors[ent.kind] || "#888888", ent.label || ent.kind);
            }

            if (sp.material.map !== tex) {
                sp.material.map = tex;
                sp.material.needsUpdate = true;
            }
            if (ent.glow) {
                const gLvl = Math.max(0.05, Number(ent.glowIntensity) || 1);
                const gCol = ent.glowColor || wCfg.lightColor || "#ffe4a0";
                const rawGx = typeof item.glowX === "number" ? item.glowX : (Number(ent.glowX) || 0);
                const rawGy = typeof item.glowY === "number" ? item.glowY : (Number(ent.glowY) || 0);
                const rawGz = typeof item.glowZ === "number" ? item.glowZ : (Number(ent.glowZ) || 0);

                const spCx = wx + ((ent.drawX || 0) * (item.flipX ? -1 : 1)) * sc;
                const spCy = wy + ((ent.drawY || 0) * (item.flipY ? -1 : 1)) * sc + dh / 2;
                const relX = (rawGx * (item.flipX ? -1 : 1)) * sc - ((ent.drawX || 0) * (item.flipX ? -1 : 1)) * sc;
                const relY = (rawGy * (item.flipY ? -1 : 1)) * sc - (((ent.drawY || 0) * (item.flipY ? -1 : 1)) * sc + dh / 2);
                const angRad = (Number(item.angle) || 0) * DEG2RAD;
                const cosA = Math.cos(angRad);
                const sinA = Math.sin(angRad);

                const gx = spCx + (relX * cosA - relY * sinA);
                const gy = spCy + (relX * sinA + relY * cosA);
                const gz = wz - rawGz * sc;

                const fogStart = Number(wCfg.fogNear ?? 600);
                const fogEnd = Number(wCfg.fogFar ?? wCfg.maxZ ?? 2100);
                const rawFade = fogEnd > fogStart
                    ? Math.max(0, Math.min(1, (fogEnd - item.z) / (fogEnd - fogStart)))
                    : (item.z <= fogEnd ? 1 : 0);
                const fogFade = rawFade * rawFade;

                sp.material.emissiveMap = tex;
                sp.material.emissive.set(gCol);
                sp.material.emissiveIntensity = Math.min(3, 0.75 + gLvl * 0.55) * fogFade;

                const lightDist = 320 + gLvl * 480;
                const minVisibleZ = -(Math.max(0, Number(wCfg.camZOffset) || 480) + lightDist);
                const maxLightZ = fogEnd + lightDist;
                if (glIdx < this.pointLights.length && item.z > minVisibleZ && item.z < maxLightZ && fogFade > 0.01) {
                    const pl = this.pointLights[glIdx++];
                    pl.color.set(gCol);
                    pl.intensity = gLvl * 28 * fogFade;
                    pl.distance = lightDist;
                    pl.position.set(gx, gy, gz);
                }

                if (cfg.showHitboxes) {
                    const gm = this.acquireGlowMarker(gmIdx++);
                    gm.material.color.set(gCol);
                    gm.position.set(gx, gy, gz);
                }
            } else {
                sp.material.emissiveMap = null;
                sp.material.emissive.setHex(0x000000);
                sp.material.emissiveIntensity = 0;
            }
            const sx = item.flipX ? -dw : dw;
            const sy = item.flipY ? -dh : dh;
            sp.scale.set(sx, sy, 1);
            sp.position.set(
                wx + (ent.drawX || 0) * ppu * sc,
                wy + (ent.drawY || 0) * ppu * sc + dh / 2,
                wz
            );
            sp.quaternion.copy(this.camera.quaternion);
            if (item.angle) {
                sp.rotateZ((Number(item.angle) || 0) * DEG2RAD);
            }

            if (typeof item.hpRatio === "number") {
                const bar = this.acquireHpBar(hpIdx++);
                const bw = item.hpBarW || 120;
                const bh = item.hpBarH || 14;
                const ratio = Math.max(0, Math.min(1, item.hpRatio));
                const { bgMesh, fillMesh } = bar.userData;
                bgMesh.scale.set(bw + 4, bh + 4, 1);
                fillMesh.scale.set(Math.max(0.001, bw * ratio), bh, 1);
                fillMesh.position.x = -((1 - ratio) * bw) / 2;
                bar.position.set(wx + (ent.drawX || 0) * ppu * sc, wy + (ent.drawY || 0) * ppu * sc + dh + (item.hpBarOffsetY || 20), wz);
                bar.quaternion.copy(this.camera.quaternion);
            }

            if (cfg.showHitboxes && ent.hitW > 0 && ent.hitH > 0) {
                const hb = this.acquireHitbox(hbIdx++);
                const hw = ent.hitW * sc;
                const hh = ent.hitH * sc;
                hb.scale.set(hw, hh, 1);
                hb.position.set(
                    wx + (ent.hitX || 0) * ppu * sc,
                    wy + (ent.hitY || 0) * ppu * sc + hh / 2,
                    wz + 0.5
                );
            }
        }

        this.renderer.render(this.scene, this.camera);
    }

}
