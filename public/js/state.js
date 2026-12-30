export const CONSTANTS = {
    FOV: 320,
    LANE_WIDTH: 140,
    TILE_DEPTH: 140,
    MAX_Z: 2100
};

export const state = {
    saveData: { highScore: 0, coins: 0, runs: 0 },
    gameConfig: null,
    atlasFilesList: [],
    atlasImage: null,
    atlasLoaded: false,
    floorCacheDirty: true,

    // Размеры экрана
    width: 0,
    height: 0,
    horizonY: 0,

    // Состояние забега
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

export function project(x, y, z) {
    const scale = CONSTANTS.FOV / (CONSTANTS.FOV + z);
    const screenX = state.width / 2 + x * scale;
    const screenY = state.horizonY + (state.height * 0.56 - y) * scale;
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
