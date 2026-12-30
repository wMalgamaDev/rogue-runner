import { state, DEFAULT_WORLD, DEFAULT_SPAWN } from './state.js';
import { draw3DPerspectiveFloor, drawConfiguredBillboard, projectInViewport } from './renderer3d.js';

export class DevLivePreviews {
    constructor() {
        this.worldCanvas = document.getElementById('worldPreviewCanvas');
        this.wCtx = this.worldCanvas.getContext('2d');

        this.spawnCanvas = document.getElementById('spawnPreviewCanvas');
        this.sCtx = this.spawnCanvas.getContext('2d');

        this.animTime = 0;
        this.worldDist = 0;
        this.lastTs = 0;
        this.rafId = null;
    }

    start() {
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
    }

    syncCanvasSize(canvas) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            const w = Math.floor(rect.width);
            const h = Math.floor(rect.height);
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
        }
    }

    // Вьюпорт 1: Фон, Туман, 3D-пол, Линия горизонта, Полосы и Камера
        renderWorldViewport() {
        if (!state.gameConfig || this.worldCanvas.offsetParent === null) return;
        this.syncCanvasSize(this.worldCanvas);

        const wCfg = state.gameConfig.world || DEFAULT_WORLD;
        const vp = {
            width: this.worldCanvas.width,
            height: this.worldCanvas.height,
            horizonY: 0,
            worldDistance: this.worldDist,
            animTime: this.animTime
        };

        const ctx = this.wCtx;
        ctx.clearRect(0, 0, vp.width, vp.height);
        draw3DPerspectiveFloor(ctx, vp);

        // Игрок на центральной полосе для оценки ракурса и масштаба камеры
        const playerZ = 180;
        const shadow = projectInViewport(0, 0, playerZ, vp);
        if (!shadow.behind) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
            ctx.beginPath();
            ctx.ellipse(shadow.x, shadow.y, 34 * shadow.scale, 9 * shadow.scale, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        drawConfiguredBillboard(ctx, 'player_run', 0, 0, playerZ, '#d4d4d4', 'RUN', vp);

        // Информационная подпись углов и параметров камеры
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(6, 6, 225, 34);
        ctx.fillStyle = '#d4d4d4';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`Углы X:${wCfg.camPitch || 0}° Y:${wCfg.camYaw || 0}° Z:${wCfg.camRoll || 0}° | H:${wCfg.camHeight}`, 10, 19);
        ctx.fillText(`FOV:${wCfg.fov} | Полос:${wCfg.laneCount} | Туман:${wCfg.fogColor}`, 10, 32);
    }


    // Вьюпорт 2: Плотность рядов спавна, зона коллизии по Z и тени
    renderSpawnViewport() {
        if (!state.gameConfig || this.spawnCanvas.offsetParent === null) return;
        this.syncCanvasSize(this.spawnCanvas);

        const wCfg = state.gameConfig.world || DEFAULT_WORLD;
        const sCfg = state.gameConfig.spawn || DEFAULT_SPAWN;
        const vp = {
            width: this.spawnCanvas.width,
            height: this.spawnCanvas.height,
            horizonY: 0,
            worldDistance: this.worldDist,
            animTime: this.animTime
        };

        const ctx = this.sCtx;
        ctx.clearRect(0, 0, vp.width, vp.height);
        draw3DPerspectiveFloor(ctx, vp);

        const playerZ = 180;
        const laneW = wCfg.laneWidth;

        // Визуализация зоны коллизии по Z (±collisionDepth вокруг игрока)
        const zNear = Math.max(10, playerZ - sCfg.collisionDepth);
        const zFar = playerZ + sCfg.collisionDepth;
        const roadHalf = laneW * ((wCfg.laneCount || 3) / 2);

        const pFL = projectInViewport(-roadHalf, 0, zFar, vp);
        const pFR = projectInViewport(roadHalf, 0, zFar, vp);
        const pNR = projectInViewport(roadHalf, 0, zNear, vp);
        const pNL = projectInViewport(-roadHalf, 0, zNear, vp);

        ctx.fillStyle = 'rgba(255, 220, 80, 0.22)';
        ctx.beginPath();
        ctx.moveTo(pFL.x, pFL.y);
        ctx.lineTo(pFR.x, pFR.y);
        ctx.lineTo(pNR.x, pNR.y);
        ctx.lineTo(pNL.x, pNL.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 220, 80, 0.7)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Демонстрационные ряды препятствий через интервал spawnDist
        const sampleKeys = Object.keys(state.gameConfig.entities)
            .filter(k => ['obstacle', 'coin', 'decor'].includes(state.gameConfig.entities[k].kind));

        const items = [];
        for (let row = 1; row <= 3; row++) {
            const rowZ = playerZ + row * sCfg.spawnDist;
            if (rowZ > wCfg.maxZ) break;
            const entKey = sampleKeys[(row - 1) % sampleKeys.length] || 'obstacle_block';
            const lane = (row % 3) - 1;
            items.push({ isPlayer: false, z: rowZ, lane, entKey });
        }
        items.push({ isPlayer: true, z: playerZ, lane: 0 });
        items.sort((a, b) => b.z - a.z);

        for (const it of items) {
            const wx = it.lane * laneW;
            if (sCfg.shadowAlpha > 0) {
                const sh = projectInViewport(wx, 0, it.z, vp);
                ctx.fillStyle = `rgba(0, 0, 0, ${sCfg.shadowAlpha})`;
                ctx.beginPath();
                ctx.ellipse(sh.x, sh.y, 32 * sh.scale, 9 * sh.scale, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            if (it.isPlayer) {
                drawConfiguredBillboard(ctx, 'player_run', wx, 0, it.z, '#d4d4d4', 'RUN', vp);
            } else {
                drawConfiguredBillboard(ctx, it.entKey, wx, 0, it.z, '#a3a3a3', 'OBJ', vp);
            }
        }

        ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.fillRect(6, 6, 210, 20);
        ctx.fillStyle = '#d4d4d4';
        ctx.font = '10px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`Интервал рядов: ${sCfg.spawnDist}px | Зона Z: ±${sCfg.collisionDepth}px`, 10, 19);
    }
}
