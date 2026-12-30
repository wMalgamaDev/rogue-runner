import { state, project, DEFAULT_WORLD } from './state.js';

const floorSrcCanvas = document.createElement('canvas');
const floorSrcCtx = floorSrcCanvas.getContext('2d', { willReadFrequently: true });

const floorRenderCanvas = document.createElement('canvas');
const floorRenderCtx = floorRenderCanvas.getContext('2d');
let floorRenderImgData = null;

let floorTexPool = [];
let floorTotalWeight = 0;
let lastFloorCacheSignature = '';

function hexToRgb(hex) {
    const clean = (hex || '#000000').replace('#', '');
    const num = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
    if (isNaN(num)) return { r: 0, g: 0, b: 0 };
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

export function resizeFloorBuffer() {
    const wCfg = state.gameConfig?.world || DEFAULT_WORLD;
    state.horizonY = Math.floor(state.height * wCfg.horizonRatio);

    const quality = Math.min(1, Math.max(0.2, wCfg.floorQuality || 0.45));
    const bufW = Math.max(120, Math.floor(state.width * quality));
    const bufH = Math.max(60, Math.floor((state.height - state.horizonY) * quality));

    if (floorRenderCanvas.width !== bufW || floorRenderCanvas.height !== bufH) {
        floorRenderCanvas.width = bufW;
        floorRenderCanvas.height = bufH;
        floorRenderImgData = floorRenderCtx.createImageData(bufW, bufH);
    }
}

function updateFloorTexturePool() {
    const cfg = state.gameConfig;
    if (!state.atlasLoaded || !state.atlasImage || !cfg) {
        floorTexPool = [];
        return;
    }

    const floorEntities = Object.entries(cfg.entities)
        .filter(([, ent]) => ent.kind === 'floor' && (ent.spawnWeight || 0) > 0 && ent.frames && ent.frames.length > 0);

    if (floorEntities.length === 0) {
        floorTexPool = [];
        return;
    }

    const animStep = Math.floor(state.animTime * cfg.fps);
    const sig = cfg.atlasFile + '|' + floorEntities.map(([k, ent]) => {
        const fIdx = animStep % ent.frames.length;
        const fr = ent.frames[fIdx];
        return `${k}:${ent.spawnWeight}:${fIdx}:${fr.x},${fr.y},${fr.w},${fr.h}`;
    }).join(';');

    if (sig === lastFloorCacheSignature && !state.floorCacheDirty) return;

    const newPool = [];
    let totalW = 0;

    for (const [key, ent] of floorEntities) {
        const fr = ent.frames[animStep % ent.frames.length];
        if (!fr || fr.w <= 0 || fr.h <= 0) continue;

        floorSrcCanvas.width = fr.w;
        floorSrcCanvas.height = fr.h;
        floorSrcCtx.imageSmoothingEnabled = false;
        floorSrcCtx.clearRect(0, 0, fr.w, fr.h);
        floorSrcCtx.drawImage(state.atlasImage, fr.x, fr.y, fr.w, fr.h, 0, 0, fr.w, fr.h);

        const pixels = floorSrcCtx.getImageData(0, 0, fr.w, fr.h).data;
        totalW += ent.spawnWeight;
        newPool.push({ key, cumWeight: totalW, pixels, w: fr.w, h: fr.h });
    }

    floorTexPool = newPool;
    floorTotalWeight = totalW;
    lastFloorCacheSignature = sig;
    state.floorCacheDirty = false;
}

function pickFloorTileForCell(tileX, tileZ) {
    if (floorTexPool.length === 1) return floorTexPool[0];
    let h = Math.imul(tileX + 101, 374761393) + Math.imul(tileZ, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const norm = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    const target = norm * floorTotalWeight;

    for (let i = 0; i < floorTexPool.length; i++) {
        if (target <= floorTexPool[i].cumWeight) return floorTexPool[i];
    }
    return floorTexPool[floorTexPool.length - 1];
}

export function draw3DPerspectiveFloor(ctx) {
    const wCfg = state.gameConfig?.world || DEFAULT_WORLD;
    const { width, height, horizonY, worldDistance } = state;

    ctx.fillStyle = wCfg.bgColor || '#000000';
    ctx.fillRect(0, 0, width, height);

    updateFloorTexturePool();
    resizeFloorBuffer();

    const bufW = floorRenderCanvas.width;
    const bufH = floorRenderCanvas.height;
    if (!floorRenderImgData) return;

    const dst = floorRenderImgData.data;
    const camHeight = height * wCfg.camHeight;
    const lanes = wCfg.laneCount || 3;
    const laneWidth = wCfg.laneWidth;
    const tileDepth = wCfg.tileDepth;
    const maxZ = wCfg.maxZ;
    const fov = wCfg.fov;

    const roadHalfWidth = laneWidth * (lanes / 2);
    const invScreenScaleX = width / bufW;
    const halfBufW = bufW * 0.5;

    const bgRgb = hexToRgb(wCfg.bgColor);
    const fogRgb = hexToRgb(wCfg.fogColor);
    const hasPool = floorTexPool.length > 0;

    for (let by = 0; by < bufH; by++) {
        const dy = ((by + 0.5) / bufH) * (height - horizonY);
        const rowOffset = by * bufW * 4;

        if (dy <= 0.5) {
            for (let bx = 0; bx < bufW; bx++) {
                const idx = rowOffset + bx * 4;
                dst[idx] = bgRgb.r; dst[idx + 1] = bgRgb.g; dst[idx + 2] = bgRgb.b; dst[idx + 3] = 255;
            }
            continue;
        }

        const scale = dy / camHeight;
        const z = fov / scale - fov;

        if (z < 0 || z > maxZ) {
            for (let bx = 0; bx < bufW; bx++) {
                const idx = rowOffset + bx * 4;
                dst[idx] = bgRgb.r; dst[idx + 1] = bgRgb.g; dst[idx + 2] = bgRgb.b; dst[idx + 3] = 255;
            }
            continue;
        }

        const fog = Math.min(1, Math.max(0, z / maxZ));
        const invFog = 1 - fog;

        const worldZ = z + worldDistance;
        const tileZ = Math.floor(worldZ / tileDepth);
        const vNorm = (((worldZ % tileDepth) + tileDepth) % tileDepth) / tileDepth;

        const worldXStep = invScreenScaleX / scale;
        let worldX = (-halfBufW + 0.5) * worldXStep;

        for (let bx = 0; bx < bufW; bx++) {
            const idx = rowOffset + bx * 4;

            if (worldX >= -roadHalfWidth && worldX <= roadHalfWidth) {
                const lanePos = (worldX + roadHalfWidth) / laneWidth;
                const tileX = Math.floor(lanePos);
                const uNorm = lanePos - tileX;

                let r, g, b;
                if (hasPool) {
                    const tileTex = pickFloorTileForCell(tileX, tileZ);
                    const texX = Math.min(tileTex.w - 1, Math.floor(uNorm * tileTex.w));
                    const texY = Math.min(tileTex.h - 1, Math.floor((1 - vNorm) * tileTex.h));
                    const tIdx = (texY * tileTex.w + texX) * 4;
                    const alpha = tileTex.pixels[tIdx + 3] / 255;

                    r = tileTex.pixels[tIdx] * alpha + bgRgb.r * (1 - alpha);
                    g = tileTex.pixels[tIdx + 1] * alpha + bgRgb.g * (1 - alpha);
                    b = tileTex.pixels[tIdx + 2] * alpha + bgRgb.b * (1 - alpha);
                } else {
                    const isEven = ((tileX + tileZ) & 1) === 0;
                    r = isEven ? 38 : 22;
                    g = isEven ? 38 : 22;
                    b = isEven ? 38 : 22;
                }

                dst[idx] = r * invFog + fogRgb.r * fog;
                dst[idx + 1] = g * invFog + fogRgb.g * fog;
                dst[idx + 2] = b * invFog + fogRgb.b * fog;
                dst[idx + 3] = 255;
            } else {
                dst[idx] = bgRgb.r; dst[idx + 1] = bgRgb.g; dst[idx + 2] = bgRgb.b; dst[idx + 3] = 255;
            }

            worldX += worldXStep;
        }
    }

    floorRenderCtx.putImageData(floorRenderImgData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(floorRenderCanvas, 0, horizonY, width, height - horizonY);
}

export function drawConfiguredBillboard(ctx, entityKey, worldX, baseWorldY, worldZ, fallbackColor, label) {
    const cfg = state.gameConfig;
    const ent = cfg.entities[entityKey];
    if (!ent) return;

    const sc = ent.scale || 1;
    const basePos = project(worldX, baseWorldY, worldZ);

    const texWorldX = worldX + (ent.drawX || 0) * sc;
    const texWorldY = baseWorldY + (ent.drawY || 0) * sc;
    const texPos = project(texWorldX, texWorldY, worldZ);

    const drawW = ent.drawW * sc * texPos.scale;
    const drawH = ent.drawH * sc * texPos.scale;
    const drawX = texPos.x - drawW / 2;
    const drawY = texPos.y - drawH;

    let drewSprite = false;
    if (state.atlasLoaded && ent.frames && ent.frames.length > 0) {
        const fr = ent.frames[Math.floor(state.animTime * cfg.fps) % ent.frames.length];
        if (fr && fr.w > 0 && fr.h > 0) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(state.atlasImage, fr.x, fr.y, fr.w, fr.h, drawX, drawY, drawW, drawH);
            drewSprite = true;
        }
    }

    if (!drewSprite) {
        ctx.fillStyle = fallbackColor;
        ctx.fillRect(drawX, drawY, drawW, drawH);
        ctx.strokeStyle = '#a3a3a3';
        ctx.lineWidth = Math.max(1, 2 * basePos.scale);
        ctx.strokeRect(drawX, drawY, drawW, drawH);
        if (label && drawW > 18) {
            ctx.fillStyle = '#000';
            ctx.font = `bold ${Math.max(8, Math.floor(11 * basePos.scale))}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(label, texPos.x, drawY + drawH / 2 + 4 * basePos.scale);
        }
    }

    if (cfg.showHitboxes && ent.hitW > 0 && ent.hitH > 0) {
        const hitWorldX = worldX + (ent.hitX || 0) * sc;
        const hitWorldY = baseWorldY + (ent.hitY || 0) * sc;
        const hitPos = project(hitWorldX, hitWorldY, worldZ);

        const hw = ent.hitW * sc * hitPos.scale;
        const hh = ent.hitH * sc * hitPos.scale;
        const hx = hitPos.x - hw / 2;
        const hy = hitPos.y - hh;

        ctx.strokeStyle = '#ff3b3b';
        ctx.lineWidth = 2;
        ctx.strokeRect(hx, hy, hw, hh);
        ctx.fillStyle = 'rgba(255, 59, 59, 0.25)';
        ctx.fillRect(hx, hy, hw, hh);
    }
}
