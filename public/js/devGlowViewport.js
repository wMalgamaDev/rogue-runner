import * as THREE from 'three';
import { state } from './state.js';
import { getWorldPpu } from './schema.js';
import { getAtlasFrameTexture, getFallbackBillboardTexture } from './threeTextures.js';

export class GlowOrbitViewport {
    constructor(canvas, getEntity) {
        this.canvas = canvas;
        this.getEntity = getEntity;
        this.renderer = null;
        this.scene = null;
        this.camera = null;

        this.yaw = 0.55;
        this.pitch = 0.35;
        this.dist = 260;
        this.dragging = false;
        this.lastPt = { x: 0, y: 0 };
        this.ruleIndex = -1;

        this.bindOrbitEvents();
    }

    ensureScene() {
        if (!this.canvas || this.canvas.offsetParent === null) return false;
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;

        if (!this.renderer) {
            this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: false, antialias: false });
            this.renderer.setPixelRatio(1);
            this.renderer.outputColorSpace = THREE.SRGBColorSpace;

            this.scene = new THREE.Scene();
            this.scene.background = new THREE.Color(0x0b0b0b);
            this.camera = new THREE.PerspectiveCamera(50, 1, 1, 2000);

            this.ambient = new THREE.AmbientLight(0xffffff, 0.25);
            this.pointLight = new THREE.PointLight(0xffe4a0, 35, 600, 0.8);
            this.scene.add(this.ambient, this.pointLight);

            this.scene.add(new THREE.GridHelper(280, 7, 0x444444, 0x222222));

            const floor = new THREE.Mesh(
                new THREE.PlaneGeometry(280, 280).rotateX(-Math.PI / 2),
                new THREE.MeshLambertMaterial({ color: 0x303030 })
            );
            floor.position.y = -0.5;
            this.scene.add(floor);

            this.spriteMesh = new THREE.Mesh(
                new THREE.PlaneGeometry(1, 1),
                new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
            );
            this.scene.add(this.spriteMesh);

            this.bulbMesh = new THREE.Mesh(
                new THREE.SphereGeometry(7, 12, 10),
                new THREE.MeshBasicMaterial({ color: 0xffe4a0 })
            );
            this.haloMesh = new THREE.Mesh(
                new THREE.SphereGeometry(24, 14, 10),
                new THREE.MeshBasicMaterial({ color: 0xffe4a0, wireframe: true, transparent: true, opacity: 0.45 })
            );
            this.scene.add(this.bulbMesh, this.haloMesh);
        }

        this.renderer.setSize(Math.floor(rect.width), Math.floor(rect.height), false);
        this.camera.aspect = rect.width / rect.height;
        this.camera.updateProjectionMatrix();
        return true;
    }

    dispose() {
        if (this.renderer) {
            try { this.renderer.forceContextLoss(); } catch (_) {}
            this.renderer.dispose();
            this.renderer = null;
        }
    }

    bindOrbitEvents() {
        if (!this.canvas) return;
        const getPt = e => e.touches ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : { x: e.clientX, y: e.clientY };
        const down = (e) => { e.preventDefault(); this.dragging = true; this.lastPt = getPt(e); };
        const move = (e) => {
            if (!this.dragging) return;
            e.preventDefault();
            const pt = getPt(e);
            this.yaw -= (pt.x - this.lastPt.x) * 0.012;
            this.pitch = Math.max(-1.2, Math.min(1.35, this.pitch + (pt.y - this.lastPt.y) * 0.012));
            this.lastPt = pt;
            this.render();
        };
        const up = () => { this.dragging = false; };

        this.canvas.addEventListener('mousedown', down);
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
        this.canvas.addEventListener('touchstart', down, { passive: false });
        this.canvas.addEventListener('touchmove', move, { passive: false });
        window.addEventListener('touchend', up);
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.dist = Math.max(100, Math.min(600, this.dist + e.deltaY * 0.25));
            this.render();
        }, { passive: false });
    }

    render() {
        const ent = this.getEntity ? this.getEntity() : null;
        if (!ent || !ent.glow || !this.ensureScene()) return;

        const ppu = getWorldPpu(state.gameConfig);
        const sc = ent.scale || 1;
        const dw = (ent.drawW || 64) * sc;
        const dh = (ent.drawH || 64) * sc;

        let tex = null;
        if (state.atlasLoaded && ent.frames?.length > 0) {
            tex = getAtlasFrameTexture(ent.frames[0], false);
        }
        if (!tex) tex = getFallbackBillboardTexture('#a3a3a3', ent.label || ent.kind);

        if (this.spriteMesh.material.map !== tex) {
            this.spriteMesh.material.map = tex;
            this.spriteMesh.material.needsUpdate = true;
        }

        const rules = (ent.tilePlacement === 'fixed' && Array.isArray(ent.placementRules)) ? ent.placementRules : [];
        const activeRule = (this.ruleIndex >= 0 && rules[this.ruleIndex]) ? rules[this.ruleIndex] : null;
        const flipX = Boolean(activeRule?.flipX);
        const flipY = Boolean(activeRule?.flipY);
        const angle = Number(activeRule?.angle) || 0;

        const rawGx = activeRule && typeof activeRule.glowX === 'number' ? activeRule.glowX : (Number(ent.glowX) || 0);
        const rawGy = activeRule && typeof activeRule.glowY === 'number' ? activeRule.glowY : (Number(ent.glowY) || 0);
        const rawGz = activeRule && typeof activeRule.glowZ === 'number' ? activeRule.glowZ : (Number(ent.glowZ) || 0);

        const gCol = ent.glowColor || '#ffe4a0';
        const gLvl = Math.max(0.05, Number(ent.glowIntensity) || 1);

        const spCenterX = ((ent.drawX || 0) * (flipX ? -1 : 1)) * sc;
        const spCenterY = ((ent.drawY || 0) * (flipY ? -1 : 1)) * sc + dh / 2;

        // Смещение точки света относительно центра спрайта с учётом flipX, flipY и поворота angle
        const relX = (rawGx * (flipX ? -1 : 1)) * sc - spCenterX;
        const relY = (rawGy * (flipY ? -1 : 1)) * sc - spCenterY;
        const rad = (angle * Math.PI) / 180;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);

        const gx = spCenterX + (relX * cosA - relY * sinA);
        const gy = spCenterY + (relX * sinA + relY * cosA);
        const gz = -rawGz * sc;

        this.spriteMesh.scale.set(flipX ? -dw : dw, flipY ? -dh : dh, 1);
        this.spriteMesh.rotation.set(0, 0, rad);
        this.spriteMesh.position.set(spCenterX, spCenterY, 0);
        this.spriteMesh.material.emissiveMap = tex;
        this.spriteMesh.material.emissive.set(gCol);
        this.spriteMesh.material.emissiveIntensity = Math.min(2.5, 0.7 + gLvl * 0.4);

        this.bulbMesh.material.color.set(gCol);
        this.bulbMesh.position.set(gx, gy, gz);

        this.haloMesh.material.color.set(gCol);
        this.haloMesh.position.set(gx, gy, gz);
        const haloScale = Math.max(0.4, gLvl);
        this.haloMesh.scale.set(haloScale, haloScale, haloScale);

        this.pointLight.color.set(gCol);
        this.pointLight.intensity = gLvl * 35;
        this.pointLight.position.set(gx, gy, gz);

        const targetY = Math.max(30, dh * 0.5);
        const cx = Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist;
        const cy = targetY + Math.sin(this.pitch) * this.dist;
        const cz = Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist;

        this.camera.position.set(cx, cy, cz);
        this.camera.lookAt(0, targetY, 0);
        this.renderer.render(this.scene, this.camera);
    }
}
