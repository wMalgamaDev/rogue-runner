import * as THREE from "three";
import { state } from "./state.js";

const frameTextureCache = new Map();
const fallbackTextureCache = new Map();
let cachedRevision = -1;

function configurePixelTexture(tex, repeat = false) {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeat) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
    }
    tex.needsUpdate = true;
    return tex;
}

export function getAtlasFrameTexture(fr, repeat = false) {
    if (!state.atlasLoaded || !state.atlasImage || !fr || fr.w <= 0 || fr.h <= 0) {
        return null;
    }

    if (cachedRevision !== state.textureRevision) {
        for (const tex of frameTextureCache.values()) tex.dispose();
        frameTextureCache.clear();
        cachedRevision = state.textureRevision;
    }

    const cacheKey = `${fr.x}_${fr.y}_${fr.w}_${fr.h}_${repeat ? 1 : 0}`;
    if (frameTextureCache.has(cacheKey)) {
        return frameTextureCache.get(cacheKey);
    }

    const c = document.createElement("canvas");
    // Для repeat-текстур коридора приводим размер к степени двойки (64x64), чтобы WebGL не ломал тайлинг
    c.width = repeat ? 64 : fr.w;
    c.height = repeat ? 64 : fr.h;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(state.atlasImage, fr.x, fr.y, fr.w, fr.h, 0, 0, c.width, c.height);

    const tex = configurePixelTexture(new THREE.CanvasTexture(c), repeat);
    frameTextureCache.set(cacheKey, tex);
    return tex;
}

export function getFallbackSurfaceTexture(kind) {
    if (fallbackTextureCache.has(kind)) return fallbackTextureCache.get(kind);

    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");

    const palettes = {
        floor: ["#262626", "#171717"],
        wall: ["#1f1f1f", "#121212"],
        ceiling: ["#181818", "#0e0e0e"]
    };
    const [c1, c2] = palettes[kind] || ["#222222", "#141414"];

    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillRect(32, 32, 32, 32);
    ctx.fillStyle = c2;
    ctx.fillRect(32, 0, 32, 32);
    ctx.fillRect(0, 32, 32, 32);

    const tex = configurePixelTexture(new THREE.CanvasTexture(c), true);
    fallbackTextureCache.set(kind, tex);
    return tex;
}

export function getFallbackBillboardTexture(colorHex, label) {
    const key = `${colorHex}_${label}`;
    if (fallbackTextureCache.has(key)) return fallbackTextureCache.get(key);

    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");

    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = "#a3a3a3";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 60, 60);

    if (label) {
        ctx.fillStyle = "#000000";
        ctx.font = "bold 14px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label.slice(0, 5), 32, 32);
    }

    const tex = configurePixelTexture(new THREE.CanvasTexture(c), false);
    fallbackTextureCache.set(key, tex);
    return tex;
}
