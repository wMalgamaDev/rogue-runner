export const DEFAULT_WORLD = {
    fov: 320,
    camHeight: 0.42,
    horizonRatio: 0.48,
    camPitch: 0,
    camYaw: 0,
    camRoll: 0,
    maxZ: 2100,
    laneWidth: 140,
    tileDepth: 140,
    laneCount: 3,
    wallHeight: 280,
    showWalls: true,
    showCeiling: true,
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

export const DEFAULT_ENTITIES = {
    player_run: {
        label: 'Игрок: Бег (run)', kind: 'player', custom: false, spawnWeight: 0,
        scale: 1, drawW: 80, drawH: 105, drawX: 0, drawY: 0,
        hitW: 45, hitH: 90, hitX: 0, hitY: 0, frames: []
    },
    player_jump: {
        label: 'Игрок: Прыжок (jump)', kind: 'player', custom: false, spawnWeight: 0,
        scale: 1, drawW: 80, drawH: 105, drawX: 0, drawY: 0,
        hitW: 45, hitH: 85, hitX: 0, hitY: 0, frames: []
    },
    player_slide: {
        label: 'Игрок: Подкат (slide)', kind: 'player', custom: false, spawnWeight: 0,
        scale: 1, drawW: 90, drawH: 55, drawX: 0, drawY: 0,
        hitW: 50, hitH: 45, hitX: 0, hitY: 0, frames: []
    },
    obstacle_block: {
        label: 'Препятствие: Блок', kind: 'obstacle', custom: false, spawnWeight: 40,
        scale: 1, drawW: 105, drawH: 75, drawX: 0, drawY: 0,
        hitW: 85, hitH: 55, hitX: 0, hitY: 0, frames: []
    },
    obstacle_tall: {
        label: 'Препятствие: Стена', kind: 'obstacle', custom: false, spawnWeight: 30,
        scale: 1, drawW: 110, drawH: 145, drawX: 0, drawY: 0,
        hitW: 85, hitH: 140, hitX: 0, hitY: 0, frames: []
    },
    obstacle_high: {
        label: 'Препятствие: Балка', kind: 'obstacle', custom: false, spawnWeight: 30,
        scale: 1, drawW: 120, drawH: 75, drawX: 0, drawY: 0,
        hitW: 95, hitH: 70, hitX: 0, hitY: 55, frames: []
    },
    coin: {
        label: 'Монетка', kind: 'coin', custom: false, spawnWeight: 75,
        scale: 1, drawW: 50, drawH: 50, drawX: 0, drawY: 0,
        hitW: 55, hitH: 55, hitX: 0, hitY: 25, frames: []
    },
    floor_tile: {
        label: 'Тайл пола (Базовый)', kind: 'floor', custom: false, spawnWeight: 100,
        scale: 1, drawW: 140, drawH: 140, drawX: 0, drawY: 0,
        hitW: 0, hitH: 0, hitX: 0, hitY: 0, frames: []
    },
    wall_tile: {
        label: 'Тайл стены (Базовый)', kind: 'wall', custom: false, spawnWeight: 100,
        scale: 1, drawW: 140, drawH: 140, drawX: 0, drawY: 0,
        hitW: 0, hitH: 0, hitX: 0, hitY: 0, frames: []
    },
    ceiling_tile: {
        label: 'Тайл потолка (Базовый)', kind: 'ceiling', custom: false, spawnWeight: 100,
        scale: 1, drawW: 140, drawH: 140, drawX: 0, drawY: 0,
        hitW: 0, hitH: 0, hitX: 0, hitY: 0, frames: []
    }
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
    if (!cfg.entities || Object.keys(cfg.entities).length === 0) {
        cfg.entities = JSON.parse(JSON.stringify(DEFAULT_ENTITIES));
    } else {
        if (!cfg.entities.wall_tile) cfg.entities.wall_tile = JSON.parse(JSON.stringify(DEFAULT_ENTITIES.wall_tile));
        if (!cfg.entities.ceiling_tile) cfg.entities.ceiling_tile = JSON.parse(JSON.stringify(DEFAULT_ENTITIES.ceiling_tile));
    }
    if (typeof cfg.fps !== 'number') cfg.fps = 10;
    if (typeof cfg.showHitboxes !== 'boolean') cfg.showHitboxes = false;
    return cfg;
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
