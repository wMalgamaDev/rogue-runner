import { state, DEFAULT_WORLD } from './state.js';
import { getCameraBasis, projectPoint3D } from './camera3d.js';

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

export function projectInViewport(x, y, z, vp = null) {
    const basis = getCameraBasis(vp);
    return projectPoint3D(x, y, z, basis);
}

export function resizeFloorBuffer(vp = null) {
    const wCfg = state.gameConfig?.world || DEFAULT_WORLD;
    const width = vp ? vp.width : state.width;
    const height = vp ? vp.height : state.height;
    state.horizonY = Math.floor(state.height * wCfg.horizonRatio);

    const quality = Math.min(1, Math.max(0.2, wCfg.floorQuality || 0.45));
    const bufW = Math.max(120, Math.floor(width * quality));
    const bufH = Math.max(80, Math.floor(height * quality));

    if (floorRenderCanvas.width !== bufW || floorRenderCanvas.height !== bufH) {
        floorRenderCanvas.width = bufW;
        floorRenderCanvas.height = bufH;
        floorRenderImgData = floorRenderCtx.createImageData(bufW, bufH);
    }
}

function updateFloorTexturePool(animTime) {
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

    const animStep = Math.floor(animTime * cfg.fps);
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

export function draw3DPerspectiveFloor(ctx, vp = null) {
    const wCfg = state.gameConfig?.world || DEFAULT_WORLD;
    const width = vp ? vp.width : state.width;
    const height = vp ? vp.height : state.height;
    const worldDistance = vp ? vp.worldDistance : state.worldDistance;
    const animTime = vp ? vp.animTime : state.animTime;

    updateFloorTexturePool(animTime);
    resizeFloorBuffer({ width, height });

    const bufW = floorRenderCanvas.width;
    const bufH = floorRenderCanvas.height;
    if (!floorRenderImgData) return;

    const basis = getCameraBasis({ width, height });
    const dst = floorRenderImgData.data;

    const lanes = wCfg.laneCount || 3;
    const laneWidth = wCfg.laneWidth;
    const tileDepth = wCfg.tileDepth;
    const maxZ = wCfg.maxZ;
    const roadHalfWidth = laneWidth * (lanes / 2);

    const bgRgb = hexToRgb(wCfg.bgColor);
    const fogRgb = hexToRgb(wCfg.fogColor);
    const hasPool = floorTexPool.length > 0;

    const scaleX = width / bufW;
    const scaleY = height / bufH;

    for (let by = 0; by < bufH; by++) {
        const sy = (by + 0.5) * scaleY;
        const yc = (basis.cy - sy) / basis.fov;
        const rowOffset = by * bufW * 4;

        const baseDirX = yc * basis.ux + basis.fx;
        const baseDirY = yc * basis.uy + basis.fy;
        const baseDirZ = yc * basis.uz + basis.fz;

        const stepXc = scaleX / basis.fov;
        let xc = (0.5 * scaleX - basis.cx) / basis.fov;

        for (let bx = 0; bx < bufW; bx++) {
            const idx = rowOffset + bx * 4;
            const dirY = baseDirY + xc * basis.ry;

            if (dirY < -0.0005) {
                const t = -basis.camY / dirY;
                const hitZ = basis.camZ + t * (baseDirZ + xc * basis.rz);

                if (hitZ >= 0 && hitZ <= maxZ) {
                    const hitX = basis.camX + t * (baseDirX + xc * basis.rx);

                    if (hitX >= -roadHalfWidth && hitX <= roadHalfWidth) {
                        const fog = Math.min(1, Math.max(0, hitZ / maxZ));
                        const invFog = 1 - fog;

                        const worldZ = hitZ + worldDistance;
                        const tileZ = Math.floor(worldZ / tileDepth);
                        const vNorm = (((worldZ % tileDepth) + tileDepth) % tileDepth) / tileDepth;

                        const lanePos = (hitX + roadHalfWidth) / laneWidth;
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

                        xc += stepXc;
                        continue;
                    }
                }
            }

            dst[idx] = bgRgb.r;
            dst[idx + 1] = bgRgb.g;
            dst[idx + 2] = bgRgb.b;
            dst[idx + 3] = 255;

            xc += stepXc;
        }
    }

    floorRenderCtx.putImageData(floorRenderImgData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(floorRenderCanvas, 0, 0, width, height);
}

export function drawConfiguredBillboard(ctx, entityKey, worldX, baseWorldY, worldZ, fallbackColor, label, vp = null) {
    const cfg = state.gameConfig;
    const ent = cfg.entities[entityKey];
    if (!ent) return;

    const animTime = vp ? vp.animTime : state.animTime;
    const sc = ent.scale || 1;
    const basis = getCameraBasis(vp);
    const rollRad = ((cfg.world?.camRoll || 0) * Math.PI) / 180;

    const basePos = projectPoint3D(worldX, baseWorldY, worldZ, basis);
    if (basePos.behind) return;

    const texWorldX = worldX + (ent.drawX || 0) * sc;
    const texWorldY = baseWorldY + (ent.drawY || 0) * sc;
    const texPos = projectPoint3D(texWorldX, texWorldY, worldZ, basis);
    if (texPos.behind) return;

    const pitchSquash = Math.max(0.35, Math.abs(basis.cosP));
    const drawW = ent.drawW * sc * texPos.scale;
    const drawH = ent.drawH * sc * texPos.scale * pitchSquash;

    ctx.save();
    ctx.translate(texPos.x, texPos.y);
    if (rollRad !== 0) ctx.rotate(-rollRad);

    let drewSprite = false;
    if (state.atlasLoaded && ent.frames && ent.frames.length > 0) {
        const fr = ent.frames[Math.floor(animTime * cfg.fps) % ent.frames.length];
        if (fr && fr.w > 0 && fr.h > 0) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(state.atlasImage, fr.x, fr.y, fr.w, fr.h, -drawW / 2, -drawH, drawW, drawH);
            drewSprite = true;
        }
    }

    if (!drewSprite) {
        ctx.fillStyle = fallbackColor;
        ctx.fillRect(-drawW / 2, -drawH, drawW, drawH);
        ctx.strokeStyle = '#a3a3a3';
        ctx.lineWidth = Math.max(1, 2 * basePos.scale);
        ctx.strokeRect(-drawW / 2, -drawH, drawW, drawH);
        if (label && drawW > 18) {
            ctx.fillStyle = '#000';
            ctx.font = `bold ${Math.max(8, Math.floor(11 * basePos.scale))}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(label, 0, -drawH / 2 + 4 * basePos.scale);
        }
    }
    ctx.restore();

    if (cfg.showHitboxes && ent.hitW > 0 && ent.hitH > 0) {
        const hitWorldX = worldX + (ent.hitX || 0) * sc;
        const hitWorldY = baseWorldY + (ent.hitY || 0) * sc;
        const hitPos = projectPoint3D(hitWorldX, hitWorldY, worldZ, basis);
        if (!hitPos.behind) {
            const hw = ent.hitW * sc * hitPos.scale;
            const hh = ent.hitH * sc * hitPos.scale * pitchSquash;

            ctx.save();
            ctx.translate(hitPos.x, hitPos.y);
            if (rollRad !== 0) ctx.rotate(-rollRad);
            ctx.strokeStyle = '#ff3b3b';
            ctx.lineWidth = 2;
            ctx.strokeRect(-hw / 2, -hh, hw, hh);
            ctx.fillStyle = 'rgba(255, 59, 59, 0.25)';
            ctx.fillRect(-hw / 2, -hh, hw, hh);
            ctx.restore();
        }
    }
}
