import { state, DEFAULT_WORLD } from './state.js';
import { getCameraBasis, projectPoint3D } from './camera3d.js';

const srcCanvas = document.createElement('canvas');
const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });

const renderCanvas = document.createElement('canvas');
const renderCtx = renderCanvas.getContext('2d');
let renderImgData = null;

// Отдельные пулы текстур для пола, стен и потолка
let surfacePools = {
    floor: { list: [], totalWeight: 0 },
    wall: { list: [], totalWeight: 0 },
    ceiling: { list: [], totalWeight: 0 }
};
let lastSurfaceSignature = '';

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

    if (renderCanvas.width !== bufW || renderCanvas.height !== bufH) {
        renderCanvas.width = bufW;
        renderCanvas.height = bufH;
        renderImgData = renderCtx.createImageData(bufW, bufH);
    }
}

function updateSurfacePools(animTime) {
    const cfg = state.gameConfig;
    if (!state.atlasLoaded || !state.atlasImage || !cfg) {
        surfacePools = {
            floor: { list: [], totalWeight: 0 },
            wall: { list: [], totalWeight: 0 },
            ceiling: { list: [], totalWeight: 0 }
        };
        return;
    }

    const animStep = Math.floor(animTime * cfg.fps);
    const surfaceKinds = ['floor', 'wall', 'ceiling'];
    const relevant = Object.entries(cfg.entities)
        .filter(([, ent]) => surfaceKinds.includes(ent.kind) && (ent.spawnWeight || 0) > 0 && ent.frames && ent.frames.length > 0);

    const sig = cfg.atlasFile + '|' + relevant.map(([k, ent]) => {
        const fIdx = animStep % ent.frames.length;
        const fr = ent.frames[fIdx];
        return `${k}:${ent.kind}:${ent.spawnWeight}:${fIdx}:${fr.x},${fr.y},${fr.w},${fr.h}`;
    }).join(';');

    if (sig === lastSurfaceSignature && !state.floorCacheDirty) return;

    const nextPools = {
        floor: { list: [], totalWeight: 0 },
        wall: { list: [], totalWeight: 0 },
        ceiling: { list: [], totalWeight: 0 }
    };

    for (const [key, ent] of relevant) {
        const fr = ent.frames[animStep % ent.frames.length];
        if (!fr || fr.w <= 0 || fr.h <= 0) continue;

        srcCanvas.width = fr.w;
        srcCanvas.height = fr.h;
        srcCtx.imageSmoothingEnabled = false;
        srcCtx.clearRect(0, 0, fr.w, fr.h);
        srcCtx.drawImage(state.atlasImage, fr.x, fr.y, fr.w, fr.h, 0, 0, fr.w, fr.h);

        const pixels = srcCtx.getImageData(0, 0, fr.w, fr.h).data;
        const pool = nextPools[ent.kind];
        pool.totalWeight += ent.spawnWeight;
        pool.list.push({ key, cumWeight: pool.totalWeight, pixels, w: fr.w, h: fr.h });
    }

    surfacePools = nextPools;
    lastSurfaceSignature = sig;
    state.floorCacheDirty = false;
}

function pickSurfaceTile(pool, c1, c2, salt) {
    if (pool.list.length === 1) return pool.list[0];
    let h = Math.imul(c1 + salt, 374761393) + Math.imul(c2, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const norm = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    const target = norm * pool.totalWeight;

    for (let i = 0; i < pool.list.length; i++) {
        if (target <= pool.list[i].cumWeight) return pool.list[i];
    }
    return pool.list[pool.list.length - 1];
}

// Честный 3D Raycast коридора (Пол + Потолок + Левая и Правая стены)
export function draw3DPerspectiveFloor(ctx, vp = null) {
    const wCfg = state.gameConfig?.world || DEFAULT_WORLD;
    const width = vp ? vp.width : state.width;
    const height = vp ? vp.height : state.height;
    const worldDistance = vp ? vp.worldDistance : state.worldDistance;
    const animTime = vp ? vp.animTime : state.animTime;

    updateSurfacePools(animTime);
    resizeFloorBuffer({ width, height });

    const bufW = renderCanvas.width;
    const bufH = renderCanvas.height;
    if (!renderImgData) return;

    const basis = getCameraBasis({ width, height });
    const dst = renderImgData.data;

    const lanes = wCfg.laneCount || 3;
    const laneWidth = wCfg.laneWidth;
    const tileDepth = wCfg.tileDepth;
    const maxZ = wCfg.maxZ;
    const wallHeight = Math.max(60, wCfg.wallHeight || 280);
    const showWalls = wCfg.showWalls !== false;
    const showCeiling = wCfg.showCeiling !== false;

    const roadHalfWidth = laneWidth * (lanes / 2);
    const bgRgb = hexToRgb(wCfg.bgColor);
    const fogRgb = hexToRgb(wCfg.fogColor);

    const floorPool = surfacePools.floor;
    const wallPool = surfacePools.wall;
    const ceilPool = surfacePools.ceiling;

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

            const dirX = baseDirX + xc * basis.rx;
            const dirY = baseDirY + xc * basis.ry;
            const dirZ = baseDirZ + xc * basis.rz;

            let bestT = Infinity;
            let hitType = 0; // 1 = floor, 2 = ceiling, 3 = leftWall, 4 = rightWall
            let hitX = 0, hitY = 0, hitZ = 0;

            // 1. Пол (y = 0)
            if (dirY < -0.0005) {
                const t = -basis.camY / dirY;
                if (t > 0 && t < bestT) {
                    const z = basis.camZ + t * dirZ;
                    if (z >= 0 && z <= maxZ) {
                        const x = basis.camX + t * dirX;
                        if (x >= -roadHalfWidth && x <= roadHalfWidth) {
                            bestT = t; hitType = 1; hitX = x; hitZ = z;
                        }
                    }
                }
            }

            // 2. Потолок (y = wallHeight)
            if (showCeiling && dirY > 0.0005) {
                const t = (wallHeight - basis.camY) / dirY;
                if (t > 0 && t < bestT) {
                    const z = basis.camZ + t * dirZ;
                    if (z >= 0 && z <= maxZ) {
                        const x = basis.camX + t * dirX;
                        if (x >= -roadHalfWidth && x <= roadHalfWidth) {
                            bestT = t; hitType = 2; hitX = x; hitZ = z;
                        }
                    }
                }
            }

            // 3. Левая стена (x = -roadHalfWidth)
            if (showWalls && dirX < -0.0005) {
                const t = (-roadHalfWidth - basis.camX) / dirX;
                if (t > 0 && t < bestT) {
                    const z = basis.camZ + t * dirZ;
                    if (z >= 0 && z <= maxZ) {
                        const y = basis.camY + t * dirY;
                        if (y >= 0 && y <= wallHeight) {
                            bestT = t; hitType = 3; hitY = y; hitZ = z;
                        }
                    }
                }
            }

            // 4. Правая стена (x = +roadHalfWidth)
            if (showWalls && dirX > 0.0005) {
                const t = (roadHalfWidth - basis.camX) / dirX;
                if (t > 0 && t < bestT) {
                    const z = basis.camZ + t * dirZ;
                    if (z >= 0 && z <= maxZ) {
                        const y = basis.camY + t * dirY;
                        if (y >= 0 && y <= wallHeight) {
                            bestT = t; hitType = 4; hitY = y; hitZ = z;
                        }
                    }
                }
            }

            if (hitType > 0) {
                const fog = Math.min(1, Math.max(0, hitZ / maxZ));
                const invFog = 1 - fog;
                const worldZ = hitZ + worldDistance;
                const tileZ = Math.floor(worldZ / tileDepth);
                const zNorm = (((worldZ % tileDepth) + tileDepth) % tileDepth) / tileDepth;

                let r = 0, g = 0, b = 0;

                if (hitType === 1 || hitType === 2) {
                    // Пол или потолок
                    const lanePos = (hitX + roadHalfWidth) / laneWidth;
                    const tileX = Math.floor(lanePos);
                    const uNorm = lanePos - tileX;
                    const pool = hitType === 1 ? floorPool : ceilPool;

                    if (pool.list.length > 0) {
                        const tex = pickSurfaceTile(pool, tileX, tileZ, hitType === 1 ? 101 : 307);
                        const texX = Math.min(tex.w - 1, Math.floor(uNorm * tex.w));
                        const texY = Math.min(tex.h - 1, Math.floor((1 - zNorm) * tex.h));
                        const tIdx = (texY * tex.w + texX) * 4;
                        const alpha = tex.pixels[tIdx + 3] / 255;

                        r = tex.pixels[tIdx] * alpha + bgRgb.r * (1 - alpha);
                        g = tex.pixels[tIdx + 1] * alpha + bgRgb.g * (1 - alpha);
                        b = tex.pixels[tIdx + 2] * alpha + bgRgb.b * (1 - alpha);
                    } else {
                        const isEven = ((tileX + tileZ) & 1) === 0;
                        const shade = hitType === 1 ? (isEven ? 38 : 22) : (isEven ? 24 : 14);
                        r = shade; g = shade; b = shade;
                    }
                } else {
                    // Левая или правая стена (тайлы укладываются по глубине Z и высоте Y с шагом laneWidth)
                    const heightPos = hitY / laneWidth;
                    const tileY = Math.floor(heightPos);
                    const vHeightNorm = heightPos - tileY;

                    if (wallPool.list.length > 0) {
                        const tex = pickSurfaceTile(wallPool, tileY, tileZ, hitType === 3 ? 509 : 701);
                        const uWall = hitType === 3 ? zNorm : (1 - zNorm);
                        const texX = Math.min(tex.w - 1, Math.floor(uWall * tex.w));
                        const texY = Math.min(tex.h - 1, Math.floor((1 - vHeightNorm) * tex.h));
                        const tIdx = (texY * tex.w + texX) * 4;
                        const alpha = tex.pixels[tIdx + 3] / 255;

                        r = tex.pixels[tIdx] * alpha + bgRgb.r * (1 - alpha);
                        g = tex.pixels[tIdx + 1] * alpha + bgRgb.g * (1 - alpha);
                        b = tex.pixels[tIdx + 2] * alpha + bgRgb.b * (1 - alpha);
                    } else {
                        // Фоллбэк-кирпичики/панели на стенах (чуть темнее пола для объема)
                        const isEven = ((tileY + tileZ) & 1) === 0;
                        const shade = isEven ? 30 : 18;
                        r = shade; g = shade; b = shade;
                    }
                }

                dst[idx] = r * invFog + fogRgb.r * fog;
                dst[idx + 1] = g * invFog + fogRgb.g * fog;
                dst[idx + 2] = b * invFog + fogRgb.b * fog;
                dst[idx + 3] = 255;
            } else {
                // Дальний выход из тоннеля / фон
                dst[idx] = bgRgb.r;
                dst[idx + 1] = bgRgb.g;
                dst[idx + 2] = bgRgb.b;
                dst[idx + 3] = 255;
            }

            xc += stepXc;
        }
    }

    renderCtx.putImageData(renderImgData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(renderCanvas, 0, 0, width, height);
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
