import * as THREE from "three";

export class RendererOverlays {
    constructor(parentGroup) {
        this.group = parentGroup;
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
    }

    hideAll() {
        for (let i = 0; i < this.spritePool.length; i++) this.spritePool[i].visible = false;
        for (let i = 0; i < this.shadowPool.length; i++) this.shadowPool[i].visible = false;
        for (let i = 0; i < this.hitboxPool.length; i++) this.hitboxPool[i].visible = false;
        for (let i = 0; i < this.hpBarPool.length; i++) this.hpBarPool[i].visible = false;
        for (let i = 0; i < this.glowMarkerPool.length; i++) this.glowMarkerPool[i].visible = false;
    }

    acquireSprite(idx) {
        if (!this.spritePool[idx]) {
            const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, emissive: 0x000000 });
            const mesh = new THREE.Mesh(this.planeGeo, mat);
            this.group.add(mesh);
            this.spritePool[idx] = mesh;
        }
        this.spritePool[idx].visible = true;
        return this.spritePool[idx];
    }

    acquireShadow(idx) {
        if (!this.shadowPool[idx]) {
            const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false });
            const mesh = new THREE.Mesh(this.shadowGeo, mat);
            this.group.add(mesh);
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
            this.group.add(group);
            this.hpBarPool[idx] = group;
        }
        this.hpBarPool[idx].visible = true;
        return this.hpBarPool[idx];
    }

    acquireGlowMarker(idx) {
        if (!this.glowMarkerPool[idx]) {
            const mat = new THREE.MeshBasicMaterial({ color: 0xffe4a0, wireframe: true });
            const mesh = new THREE.Mesh(this.glowSphereGeo, mat);
            this.group.add(mesh);
            this.glowMarkerPool[idx] = mesh;
        }
        this.glowMarkerPool[idx].visible = true;
        return this.glowMarkerPool[idx];
    }

    acquireHitbox(idx) {
        if (!this.hitboxPool[idx]) {
            const mat = new THREE.LineBasicMaterial({ color: 0xff3b3b });
            const line = new THREE.LineSegments(this.planeEdgesGeo, mat);
            this.group.add(line);
            this.hitboxPool[idx] = line;
        }
        this.hitboxPool[idx].visible = true;
        return this.hitboxPool[idx];
    }
}
