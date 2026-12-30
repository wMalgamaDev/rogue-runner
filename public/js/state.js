export const DEFAULT_WORLD = {
    fov: 320,
    camHeight: 0.56,
    horizonRatio: 0.36,
    maxZ: 2100,
    laneWidth: 140,
    tileDepth: 140,
    laneCount: 3,
    floorQuality: 0.45,
    bgColor: '#000000',
    fogColor: '#000000'
};

export const DEFAULT_PHYSICS = {
    baseSpeed: 15,
    maxSpeed: 34,
    speedGrowth: 0.004,
    scoreMult: 0.05,
    jumpForce: 22,
    gravity: 1.3,
    fastFall: 26,
    slideDuration: 35,
    laneLerp: 0.25,
    swipeThreshold: 25
};

export const DEFAULT_SPAWN = {
    spawnDist: 650,
    doubleObsChance: 0.45,
    bonusChance: 0.8,
    collisionDepth: 25,
    shadowAlpha: 0.55,
    godMode: false
};

export const state = {
    saveData: { highScore: 0, coins: 0, runs: 0 },
    gameConfig: null,
    atlasFilesList: [],
    atlasImage: null,
    atlasLoaded: false,
    floorCacheDirty: true,

    width: 0,
    height: 0,
    horizonY: 0,

    isPlaying: false,
    score: 0,
    sessionCoins: 0,
    speed: 15,
    objects: [],
    spawnTimer: 0,
    worldDistance: 0,
    animTime: 0,

    player: {
        lane: 0,
        x: 0,
        y: 0,
        vy: 0,
        z: 180,
        isJumping: false,
        slideTimer: 0
    }
};

export function ensureFullConfig(cfg) {
    cfg.world = { ...DEFAULT_WORLD, ...(cfg.world || {}) };
    cfg.physics = { ...DEFAULT_PHYSICS, ...(cfg.physics || {}) };
    cfg.spawn = { ...DEFAULT_SPAWN, ...(cfg.spawn || {}) };
    if (typeof cfg.fps !== 'number') cfg.fps = 10;
    if (typeof cfg.showHitboxes !== 'boolean') cfg.showHitboxes = false;
    return cfg;
}

export function project(x, y, z) {
    const w = state.gameConfig?.world || DEFAULT_WORLD;
    const scale = w.fov / (w.fov + z);
    const screenX = state.width / 2 + x * scale;
    const screenY = state.horizonY + (state.height * w.camHeight - y) * scale;
    return { x: screenX, y: screenY, scale };
}

export function loadAtlasImage(filename, onComplete) {
    state.floorCacheDirty = true;
    if (!filename) {
        state.atlasLoaded = false;
        state.atlasImage = null;
        if (onComplete) onComplete(false);
        return;
    }

    const img = new Image();
    img.onload = () => {
        state.atlasImage = img;
        state.atlasLoaded = true;
        state.floorCacheDirty = true;
        if (onComplete) onComplete(true);
    };
    img.onerror = () => {
        state.atlasLoaded = false;
        state.atlasImage = null;
        if (onComplete) onComplete(false);
    };
    img.src = `/atlases/${filename}?t=${Date.now()}`;
}
