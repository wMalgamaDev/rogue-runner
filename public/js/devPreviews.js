import { state } from './state.js';
import { ENTITY_KINDS } from './schema.js';
import { TunnelRenderer } from './renderer3d.js';

export class DevLivePreviews {
    constructor() {
        this.worldCanvas = document.getElementById('worldPreviewCanvas');
        this.spawnCanvas = document.getElementById('spawnPreviewCanvas');

        this.worldRenderer = null;
        this.spawnRenderer = null;

        this.animTime = 0;
        this.worldDist = 0;
        this.lastTs = 0;
        this.rafId = null;
    }

    ensureRenderers() {
        if (!this.worldRenderer && this.worldCanvas) this.worldRenderer = new TunnelRenderer(this.worldCanvas);
        if (!this.spawnRenderer && this.spawnCanvas) this.spawnRenderer = new TunnelRenderer(this.spawnCanvas);
    }

    start() {
        this.ensureRenderers();
        if (this.rafId) return;
        this.lastTs = 0;
        const tick = (ts) => {
            if (!this.rafId) return;
            if (!this.lastTs) this.lastTs = ts;
            const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
            this.lastTs = ts;

            this.animTime += dt;
            const speed = state.gameConfig?.physics?.baseSpeed || 15;
            this.worldDist += speed * dt * 35;

            this.renderWorldViewport();
            this.renderSpawnViewport();

            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    }

    stop() {
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        if (this.worldRenderer) {
            this.worldRenderer.renderer.dispose();
            this.worldRenderer.renderer.forceContextLoss();
            this.worldRenderer = null;
        }
        if (this.spawnRenderer) {
            this.spawnRenderer.renderer.dispose();
            this.spawnRenderer.renderer.forceContextLoss();
            this.spawnRenderer = null;
        }
    }

    syncRendererSize(canvas, renderer) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            renderer.resize(Math.floor(rect.width), Math.floor(rect.height));
        }
    }

    renderWorldViewport() {
        if (!state.gameConfig || this.worldCanvas.offsetParent === null) return;
        this.ensureRenderers();
        this.syncRendererSize(this.worldCanvas, this.worldRenderer);

        this.worldRenderer.renderScene({
            items: [
                { entityKey: 'player_run', x: 0, y: 0, z: 180, hasShadow: true, shadowRadius: 34 }
            ],
            worldDistance: this.worldDist,
            animTime: this.animTime,
            playerZ: 180
        });
    }

    renderSpawnViewport() {
        if (!state.gameConfig || this.spawnCanvas.offsetParent === null) return;
        this.ensureRenderers();
        this.syncRendererSize(this.spawnCanvas, this.spawnRenderer);

        const cfg = state.gameConfig;
        const laneW = cfg.world.laneWidth;
        const spawnDist = cfg.spawn.spawnDist;
        const playerZ = 180;

        const laneKeys = Object.keys(cfg.entities).filter(k => {
            const meta = ENTITY_KINDS[cfg.entities[k].kind];
            return meta && !meta.isSurface && cfg.entities[k].kind !== 'player';
        });

        const items = [
            { entityKey: 'player_run', x: 0, y: 0, z: playerZ, hasShadow: true, shadowRadius: 34 }
        ];

        for (let row = 1; row <= 3; row++) {
            const rz = playerZ + row * spawnDist;
            if (rz > cfg.world.maxZ) break;
            const key = laneKeys[(row - 1) % laneKeys.length] || 'obstacle_block';
            const lane = (row % 3) - 1;
            items.push({
                entityKey: key,
                x: lane * laneW,
                y: 0,
                z: rz,
                hasShadow: true,
                shadowRadius: 24
            });
        }

        this.spawnRenderer.renderScene({
            items,
            worldDistance: this.worldDist,
            animTime: this.animTime,
            playerZ,
            collisionZoneZ: cfg.spawn.collisionDepth
        });
    }
}
