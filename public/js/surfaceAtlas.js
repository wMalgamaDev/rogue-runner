import * as THREE from "three";
import { state } from "./state.js";

const TILE_PX = 16;
const SHEET_ROWS = 32; // Степень двойки (32 * 16 = 512 px)
const textureCache = new Map();
let lastCacheKey = "";

const DIGIT_3X5 = [
    [7, 5, 5, 5, 7],
    [2, 6, 2, 2, 7],
    [7, 1, 7, 4, 7],
    [7, 1, 7, 1, 7],
    [5, 5, 7, 1, 1],
    [7, 4, 7, 1, 7],
    [7, 4, 7, 5, 7],
    [7, 1, 1, 1, 1],
    [7, 5, 7, 5, 7],
    [7, 5, 7, 1, 7]
];

function nextPow2(v) {
    let p = 1;
    while (p < v) p <<= 1;
    return p;
}

function drawPixelNumber(ctx, num, cx, cy) {
    const str = String(num);
    const scale = 2;
    const charW = 3 * scale;
    const gap = 2;
    const totalW = str.length * charW + (str.length - 1) * gap;
    let startX = Math.round(cx - totalW / 2);
    const startY = Math.round(cy - (5 * scale) / 2);

    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < str.length; i++) {
        const glyph = DIGIT_3X5[str.charCodeAt(i) - 48];
        if (!glyph) continue;
        for (let r = 0; r < 5; r++) {
            const rowMask = glyph[r];
            for (let c = 0; c < 3; c++) {
                if (rowMask & (1 << (2 - c))) {
                    ctx.fillRect(startX + c * scale, startY + r * scale, scale, scale);
                }
            }
        }
        startX += charW + gap;
    }
}

function hashCell(col, row, seed, salt) {
    let h = Math.imul(col + 374761393, 668265263) ^ Math.imul(row + 1442695041, 2246822519);
    h ^= Math.imul((seed || 1) + salt * 1013904223, 3266489917);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function getSurfaceCandidates(kind, inCombat = false) {
    const cfg = state.gameConfig;
    if (!cfg || !cfg.entities) return [];
    const all = Object.entries(cfg.entities)
        .filter(([, ent]) => ent.kind === kind && ((ent.spawnWeight || 0) > 0 || (ent.tilePlacement === 'fixed' && Array.isArray(ent.placementRules) && ent.placementRules.length > 0)));
    const filtered = inCombat ? all.filter(([, ent]) => ent.spawnDuringCombat !== false) : all;
    const pool = filtered.length > 0 ? filtered : all;
    return pool
        .map(([key, ent], index) => {
            const rules = Array.isArray(ent.placementRules) ? ent.placementRules.map(r => {
                const posList = String(r.positions ?? '0')
                    .split(',')
                    .map(s => parseInt(s.trim(), 10))
                    .filter(n => Number.isFinite(n));
                return { ...r, posSet: new Set(posList) };
            }) : [];
            return { key, ent, index, rules };
        });
}

function findFixedCandidate(candidates, col, row, seed, salt) {
    for (const c of candidates) {
        if (c.ent.tilePlacement !== 'fixed') continue;
        for (let i = 0; i < c.rules.length; i++) {
            const r = c.rules[i];
            if (!r.posSet.has(col)) continue;
            const rawMin = Math.max(1, Math.round(Number(r.everyMin ?? r.every) || 1));
            const rawMax = Math.max(rawMin, Math.round(Number(r.everyMax ?? r.every) || rawMin));
            const offset = Math.max(0, Math.round(Number(r.offset) || 0));

            if (rawMin === rawMax) {
                if ((row % rawMin) === (offset % rawMin)) return { candidate: c, rule: r };
            } else {
                if (!r._activeRows) {
                    r._activeRows = new Set();
                    let cur = offset % rawMax;
                    while (cur < SHEET_ROWS) {
                        r._activeRows.add(cur);
                        const roll = hashCell(col + i, cur, seed, salt + 77);
                        cur += rawMin + Math.floor(roll * (rawMax - rawMin + 1));
                    }
                }
                if (r._activeRows.has(row)) return { candidate: c, rule: r };
            }
        }
    }
    return null;
}

function pickWeightedIndex(candidates, roll) {
    const total = candidates.reduce((sum, c) => sum + (c.ent.spawnWeight || 0), 0);
    if (total <= 0) return 0;
    let acc = roll * total;
    for (let i = 0; i < candidates.length; i++) {
        acc -= candidates[i].ent.spawnWeight || 0;
        if (acc <= 0) return i;
    }
    return candidates.length - 1;
}

function drawFallbackVariationTile(ctx, dx, dy, kind, varIdx) {
    const baseShades = {
        floor: [38, 24],
        wall: [32, 20],
        ceiling: [26, 16]
    };
    const [b1, b2] = baseShades[kind] || [34, 22];
    const shift = ((varIdx * 19) % 36) - 12;
    const c1 = Math.max(10, Math.min(95, b1 + shift));
    const c2 = Math.max(6, Math.min(80, b2 + shift));
    const half = TILE_PX >> 1;

    ctx.fillStyle = `rgb(${c1},${c1},${c1})`;
    ctx.fillRect(dx, dy, TILE_PX, TILE_PX);
    ctx.fillStyle = `rgb(${c2},${c2},${c2})`;
    ctx.fillRect(dx + half, dy, half, half);
    ctx.fillRect(dx, dy + half, half, half);

    drawPixelNumber(ctx, varIdx, dx + half, dy + half);
}

function drawVariationFrame(ctx, dx, dy, kind, candidate, varIdx, animStep, rule = null) {
    const frames = candidate?.ent?.frames;
    const flipX = Boolean(rule?.flipX);
    const flipY = Boolean(rule?.flipY);
    const angle = Number(rule?.angle) || 0;
    const hasTransform = flipX || flipY || angle !== 0;

    if (hasTransform) {
        ctx.save();
        ctx.translate(dx + TILE_PX / 2, dy + TILE_PX / 2);
        if (angle !== 0) ctx.rotate((angle * Math.PI) / 180);
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        ctx.translate(-TILE_PX / 2, -TILE_PX / 2);
    }

    const drawX = hasTransform ? 0 : dx;
    const drawY = hasTransform ? 0 : dy;

    if (state.atlasLoaded && state.atlasImage && frames && frames.length > 0) {
        const fr = frames[animStep % frames.length];
        if (fr && fr.w > 0 && fr.h > 0) {
            ctx.drawImage(state.atlasImage, fr.x, fr.y, fr.w, fr.h, drawX, drawY, TILE_PX, TILE_PX);
            if (hasTransform) ctx.restore();
            return;
        }
    }
    drawFallbackVariationTile(ctx, drawX, drawY, kind, varIdx);
    if (hasTransform) ctx.restore();
}

function computeAnimPeriod(candidates) {
    let period = 1;
    for (const c of candidates) {
        const len = c.ent.frames?.length || 0;
        if (len > 1) period = Math.max(period, len);
    }
    return period;
}

let cachedCandidatesByKind = new Map();
let cachedPeriodByKind = new Map();

export function getRandomizedSurfaceTexture({ kind, cols, animStep, seed, salt = 1, transpose = false }) {
    const inCombat = Boolean(state.combat?.active);
    const sig = `${state.textureRevision}_${state.atlasLoaded ? 1 : 0}_${seed}_${inCombat ? 1 : 0}`;

    if (sig !== lastCacheKey) {
        for (const tex of textureCache.values()) tex.dispose();
        textureCache.clear();
        cachedCandidatesByKind.clear();
        cachedPeriodByKind.clear();
        lastCacheKey = sig;
    }

    let candidates = cachedCandidatesByKind.get(kind);
    if (!candidates) {
        candidates = getSurfaceCandidates(kind, inCombat);
        cachedCandidatesByKind.set(kind, candidates);
        cachedPeriodByKind.set(kind, state.atlasLoaded ? computeAnimPeriod(candidates) : 1);
    }

    const safeCols = Math.max(1, Math.min(16, Math.round(cols)));
    const pow2Cols = nextPow2(safeCols);
    const period = cachedPeriodByKind.get(kind) || 1;
    const frameSlot = period > 1 ? (animStep % period) : 0;
    const cacheKey = `${kind}_${safeCols}_${frameSlot}_${salt}_${transpose ? 1 : 0}`;

    if (textureCache.has(cacheKey)) {
        return { texture: textureCache.get(cacheKey), rows: SHEET_ROWS, colScale: safeCols / pow2Cols };
    }

    // Гарантируем Power-of-Two размеры текстуры (например 64x512 или 512x64) для аппаратного RepeatWrapping в WebGL
    const canvas = document.createElement("canvas");
    canvas.width = (transpose ? SHEET_ROWS : pow2Cols) * TILE_PX;
    canvas.height = (transpose ? pow2Cols : SHEET_ROWS) * TILE_PX;
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.imageSmoothingEnabled = false;

    const randomCandidates = candidates.filter(c => c.ent.tilePlacement !== 'fixed' && (c.ent.spawnWeight || 0) > 0);
    for (let r = 0; r < SHEET_ROWS; r++) {
        for (let c = 0; c < pow2Cols; c++) {
            const srcCol = c % safeCols;
            const fixedHit = findFixedCandidate(candidates, srcCol, r, seed, salt);
            let candidate = fixedHit ? fixedHit.candidate : null;
            let rule = fixedHit ? fixedHit.rule : null;
            let varIdx = candidate ? candidate.index : 0;
            if (!candidate && randomCandidates.length > 0) {
                const roll = hashCell(srcCol, r, seed, salt);
                const rIdx = pickWeightedIndex(randomCandidates, roll);
                candidate = randomCandidates[rIdx];
                varIdx = candidate ? candidate.index : 0;
            }
            const dx = (transpose ? r : c) * TILE_PX;
            const dy = (transpose ? c : r) * TILE_PX;
            drawVariationFrame(ctx, dx, dy, kind, candidate, varIdx, frameSlot, rule);
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;

    textureCache.set(cacheKey, tex);
    return { texture: tex, rows: SHEET_ROWS, colScale: safeCols / pow2Cols };
}
