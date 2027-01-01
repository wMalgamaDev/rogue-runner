import { buildDefaultConfig, buildDefaultGroup } from './schema.js';

export const state = {
    saveData: { highScore: 0, coins: 0, runs: 0, hp: 0 },
    gameConfig: null,
    texts: null,
    atlasFilesList: [],
    fontFilesList: [],
    atlasImage: null,
    atlasLoaded: false,
    textureRevision: 1,

    width: 0,
    height: 0,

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
    },
    combat: { active: false, timer: 0, enemyKey: null, enemyZ: 0, enemyHp: 0, enemyMaxHp: 1, attackTimer: 0, projectiles: [] }
};

export function ensureFullConfig(cfg) {
    const def = buildDefaultConfig();
    cfg.world = { ...buildDefaultGroup('world'), ...(cfg.world || {}) };
    cfg.physics = { ...buildDefaultGroup('physics'), ...(cfg.physics || {}) };
    cfg.spawn = { ...buildDefaultGroup('spawn'), ...(cfg.spawn || {}) };
    cfg.combat = { ...buildDefaultGroup('combat'), ...(cfg.combat || {}) };
    if (!cfg.attackPatterns || typeof cfg.attackPatterns !== 'object') cfg.attackPatterns = def.attackPatterns;

    if (!cfg.entities || Object.keys(cfg.entities).length === 0) {
        cfg.entities = def.entities;
    } else {
        for (const [k, defEnt] of Object.entries(def.entities)) {
            if (!cfg.entities[k]) cfg.entities[k] = defEnt;
        }
        for (const ent of Object.values(cfg.entities)) {
            if (typeof ent.spawnDuringCombat !== 'boolean') {
                ent.spawnDuringCombat = ent.kind === 'decor';
            }
            if (ent.kind === 'destructible') {
                if (!Number.isFinite(Number(ent.tapTiles))) ent.tapTiles = 5;
                delete ent.tapW; delete ent.tapH; delete ent.tapD;
                delete ent.tapX; delete ent.tapY; delete ent.tapZ;
            }
            if (!Array.isArray(ent.placementRules)) {
                ent.placementRules = [];
                if (ent.tilePlacement === 'fixed') {
                    ent.placementRules.push({
                        every: ent.fixedEvery ?? 4,
                        offset: ent.fixedOffset ?? 0,
                        positions: ent.fixedPositions ?? '1',
                        heightTiles: ent.fixedHeightTiles ?? 0,
                        flipX: false,
                        flipY: false,
                        angle: 0
                    });
                }
            }
        }
    }

    if (typeof cfg.fps !== 'number') cfg.fps = 10;
    if (typeof cfg.showHitboxes !== 'boolean') cfg.showHitboxes = false;
    return cfg;
}

export function loadAtlasImage(filename, onComplete) {
    state.textureRevision++;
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
        state.textureRevision++;
        if (onComplete) onComplete(true);
    };
    img.onerror = () => {
        state.atlasLoaded = false;
        state.atlasImage = null;
        state.textureRevision++;
        if (onComplete) onComplete(false);
    };
    img.src = `/atlases/${filename}?t=${Date.now()}`;
}
