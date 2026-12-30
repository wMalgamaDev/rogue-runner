import * as THREE from "three";
import { state } from "./state.js";
import { buildDefaultGroup } from "./schema.js";
import { getAtlasFrameTexture, getFallbackSurfaceTexture, getFallbackBillboardTexture } from "./threeTextures.js";

const DEG2RAD = Math.PI / 180;

export class TunnelRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(60, 1, 1, 6000);

        this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
        this.floorMesh.rotation.x = -Math.PI / 2;

        this.ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
        this.ceilMesh.rotation.x = Math.PI / 2;

        this.leftWallMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
        this.leftWallMesh.rotation.y = Math.PI / 2;

        this.rightWallMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
        this.rightWallMesh.rotation.y = -Math.PI / 2;

        this.scene.add(this.floorMesh, this.ceilMesh, this.leftWallMesh, this.rightWallMesh);

        this.billboardGroup = new THREE.Group();
        this.scene.add(this.billboardGroup);
        this.debugGroup = new THREE.Group();
        this.scene.add(this.debugGroup);

        this.spritePool = [];
        this.shadowPool = [];
        this.hitboxPool = [];

        this.shadowGeo = new THREE.CircleGeometry(1, 16);
        this.shadowGeo.rotateX(-Math.PI / 2);
        this.planeGeo = new THREE.PlaneGeometry(1, 1);
        this.boxEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    }

    resize(width, height) {
        if (width <= 0 || height <= 0) return;
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
    }

    pickSurfaceTexture(kind, animTime) {
        const cfg = state.gameConfig;
        if (!cfg) return getFallbackSurfaceTexture(kind);
        const candidates = Object.values(cfg.entities)
            .filter(e => e.kind === kind && (e.spawnWeight || 0) > 0 && e.frames?.length > 0);
        if (candidates.length === 0) return getFallbackSurfaceTexture(kind);
        candidates.sort((a, b) => (b.spawnWeight || 0) - (a.spawnWeight || 0));
        const chosen = candidates[0];
        const fr = chosen.frames[Math.floor(animTime * cfg.fps) % chosen.frames.length];
        return getAtlasFrameTexture(fr, true) || getFallbackSurfaceTexture(kind);
    }

    updateCorridor(wCfg, worldDistance, animTime) {
        const lanes = wCfg.laneCount || 3;
        const roadW = wCfg.laneWidth * lanes;
        const wallH = Math.max(1, wCfg.wallHeight || 420);
        const depth = Math.max(100, (wCfg.maxZ || 2200) + 600);
        const tileD = Math.max(1, wCfg.tileDepth || 140);
        const tileW = Math.max(1, wCfg.laneWidth || 140);
        // Коридор тянется от +400 (позади камеры) до -maxZ (вглубь экрана)
        const centerZ = 400 - depth / 2;

        const bgCol = new THREE.Color(wCfg.bgColor || "#000000");
        const fogCol = new THREE.Color(wCfg.fogColor || "#000000");
        this.scene.background = bgCol;
        if (!this.scene.fog) {
            this.scene.fog = new THREE.Fog(fogCol, wCfg.fogNear || 600, wCfg.maxZ || 2200);
        } else {
            this.scene.fog.color.copy(fogCol);
            this.scene.fog.near = wCfg.fogNear ?? 600;
            this.scene.fog.far = wCfg.maxZ || 2200;
        }

        const repeatZ = depth / tileD;
        const scrollV = (worldDistance % tileD) / tileD;

        // Пол (y = 0)
        const floorTex = this.pickSurfaceTexture("floor", animTime).clone();
        floorTex.repeat.set(lanes, repeatZ);
        floorTex.offset.set(0, scrollV);
        floorTex.needsUpdate = true;
        if (this.floorMesh.material.map) this.floorMesh.material.map.dispose();
        this.floorMesh.material.map = floorTex;
        this.floorMesh.material.needsUpdate = true;
        this.floorMesh.scale.set(roadW, depth, 1);
        this.floorMesh.position.set(0, 0, centerZ);

        // Потолок (y = wallH)
        this.ceilMesh.visible = wCfg.showCeiling !== false;
        if (this.ceilMesh.visible) {
            const ceilTex = this.pickSurfaceTexture("ceiling", animTime).clone();
            ceilTex.repeat.set(lanes, repeatZ);
            ceilTex.offset.set(0, -scrollV);
            ceilTex.needsUpdate = true;
            if (this.ceilMesh.material.map) this.ceilMesh.material.map.dispose();
            this.ceilMesh.material.map = ceilTex;
            this.ceilMesh.material.needsUpdate = true;
            this.ceilMesh.scale.set(roadW, depth, 1);
            this.ceilMesh.position.set(0, wallH, centerZ);
        }

        // Стены (x = -roadW/2 левая, x = +roadW/2 правая)
        const showWalls = wCfg.showWalls !== false;
        this.leftWallMesh.visible = showWalls;
        this.rightWallMesh.visible = showWalls;
        if (showWalls) {
            const baseWallTex = this.pickSurfaceTexture("wall", animTime);
            const repeatY = wallH / tileW;

            // Левая стена: клонируем текстуру, чтобы задать свой offset (+scrollV)
            const leftTex = baseWallTex.clone();
            leftTex.repeat.set(repeatZ, repeatY);
            leftTex.offset.set(scrollV, 0);
            leftTex.needsUpdate = true;
            if (this.leftWallMesh.material.map) this.leftWallMesh.material.map.dispose();
            this.leftWallMesh.material.map = leftTex;
            this.leftWallMesh.material.needsUpdate = true;
            this.leftWallMesh.scale.set(depth, wallH, 1);
            this.leftWallMesh.position.set(-roadW / 2, wallH / 2, centerZ);

            // Правая стена: свой offset (-scrollV), чтобы обе стены ехали на игрока
            const rightTex = baseWallTex.clone();
            rightTex.repeat.set(repeatZ, repeatY);
            rightTex.offset.set(-scrollV, 0);
            rightTex.needsUpdate = true;
            if (this.rightWallMesh.material.map) this.rightWallMesh.material.map.dispose();
            this.rightWallMesh.material.map = rightTex;
            this.rightWallMesh.material.needsUpdate = true;
            this.rightWallMesh.scale.set(depth, wallH, 1);
            this.rightWallMesh.position.set(roadW / 2, wallH / 2, centerZ);
        }
    }

    updateCamera(wCfg, playerDistZ = 180) {
        this.camera.fov = wCfg.fov || 60;
        this.camera.far = (wCfg.maxZ || 2200) + 800;
        this.camera.updateProjectionMatrix();

        const pitch = (wCfg.camPitch ?? 12) * DEG2RAD;
        const yaw = (wCfg.camYaw ?? 0) * DEG2RAD;
        const roll = (wCfg.camRoll ?? 0) * DEG2RAD;

        const arm = Number.isFinite(wCfg.camZOffset) ? wCfg.camZOffset : 480;
        const baseY = Number.isFinite(wCfg.camHeight) ? wCfg.camHeight : 190;

        // В Three.js взгляд вдаль — это -Z, поэтому игрок на -playerDistZ
        const player3dZ = -playerDistZ;
        const targetX = 0;
        const targetZ = player3dZ - 35;

        // Позиция камеры на сферической орбите вокруг цели: угол pitch и yaw не зависят от дистанции arm
        const horizDist = Math.cos(pitch) * arm;
        const px = targetX + Math.sin(yaw) * horizDist;
        const pz = targetZ + Math.cos(yaw) * horizDist;

        const py = baseY;
        // Высота точки прицеливания подстраивается под pitch и arm, сохраняя постоянный угол наклона
        const targetY = py - Math.sin(pitch) * arm;

        this.camera.position.set(px, py, pz);
        this.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
        this.camera.lookAt(targetX, targetY, targetZ);
    }

    acquireSprite(idx) {
        if (!this.spritePool[idx]) {
            const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.05, side: THREE.DoubleSide });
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

    acquireHitbox(idx) {
        if (!this.hitboxPool[idx]) {
            const mat = new THREE.LineBasicMaterial({ color: 0xff3b3b });
            const line = new THREE.LineSegments(this.boxEdgesGeo, mat);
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
        const sCfg = cfg.spawn || buildDefaultGroup("spawn");

        this.updateCorridor(wCfg, worldDistance, animTime);
        this.updateCamera(wCfg, playerZ);

        this.spritePool.forEach(m => { m.visible = false; });
        this.shadowPool.forEach(m => { m.visible = false; });
        this.hitboxPool.forEach(m => { m.visible = false; });
        this.debugGroup.clear();

        if (collisionZoneZ !== null) {
            const roadW = wCfg.laneWidth * (wCfg.laneCount || 3);
            const zoneGeo = new THREE.PlaneGeometry(roadW, collisionZoneZ * 2);
            zoneGeo.rotateX(-Math.PI / 2);
            const zoneMat = new THREE.MeshBasicMaterial({ color: 0xffdc50, transparent: true, opacity: 0.25, side: THREE.DoubleSide });
            const zoneMesh = new THREE.Mesh(zoneGeo, zoneMat);
            zoneMesh.position.set(0, 1, -playerZ);
            this.debugGroup.add(zoneMesh);
        }

        let spIdx = 0, shIdx = 0, hbIdx = 0;
        const kindColors = { player: "#d4d4d4", obstacle: "#a3a3a3", coin: "#e5e5e5", decor: "#666666" };

        for (const item of items) {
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
                tex = getFallbackBillboardTexture(kindColors[ent.kind] || "#888888", ent.label || ent.kind);
            }

            sp.material.map = tex;
            sp.material.needsUpdate = true;
            sp.scale.set(dw, dh, 1);
            sp.position.set(
                wx + (ent.drawX || 0) * sc,
                wy + (ent.drawY || 0) * sc + dh / 2,
                wz
            );
            sp.quaternion.copy(this.camera.quaternion);

            if (cfg.showHitboxes && ent.hitW > 0 && ent.hitH > 0) {
                const hb = this.acquireHitbox(hbIdx++);
                const hw = ent.hitW * sc;
                const hh = ent.hitH * sc;
                const hd = Math.max(10, (sCfg.collisionDepth || 25) * 2);
                hb.scale.set(hw, hh, hd);
                hb.position.set(
                    wx + (ent.hitX || 0) * sc,
                    wy + (ent.hitY || 0) * sc + hh / 2,
                    wz
                );
            }
        }

        this.renderer.render(this.scene, this.camera);
    }
}
