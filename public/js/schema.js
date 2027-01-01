// public/js/schema.js

export const ENTITY_KINDS = {
    player: {
        badge: 'ИГРОК',
        optionLabel: null,
        isSurface: false,
        hasHitbox: true,
        hasSpawnWeight: false,
        defaultSize: { w: 140, h: 140 },
        defaultHit: { w: 45, h: 90, x: 0, y: 0 }
    },
    obstacle: {
        badge: 'ПРЕПЯТСТВИЕ',
        optionLabel: 'Препятствие (урон)',
        isSurface: false,
        hasHitbox: true,
        hasSpawnWeight: true,
        defaultSize: { w: 140, h: 140 },
        defaultHit: { w: 70, h: 65, x: 0, y: 0 }
    },
    floor: {
        badge: 'ТАЙЛ ПОЛА',
        optionLabel: 'Тайл пола',
        isSurface: true,
        hasHitbox: false,
        hasSpawnWeight: true,
        defaultSize: { w: 140, h: 140 },
        defaultHit: { w: 0, h: 0, x: 0, y: 0 }
    },
    wall: {
        badge: 'ТАЙЛ СТЕНЫ',
        optionLabel: 'Тайл стены',
        isSurface: true,
        hasHitbox: false,
        hasSpawnWeight: true,
        defaultSize: { w: 140, h: 140 },
        defaultHit: { w: 0, h: 0, x: 0, y: 0 }
    },
    ceiling: {
        badge: 'ТАЙЛ ПОТОЛКА',
        optionLabel: 'Тайл потолка',
        isSurface: true,
        hasHitbox: false,
        hasSpawnWeight: true,
        defaultSize: { w: 140, h: 140 },
        defaultHit: { w: 0, h: 0, x: 0, y: 0 }
    },
    coin: {
        badge: 'БОНУС',
        optionLabel: 'Монета / Бонус',
        isSurface: false,
        hasHitbox: true,
        hasSpawnWeight: true,
        defaultSize: { w: 70, h: 70 },
        defaultHit: { w: 55, h: 55, x: 0, y: 25 }
    },
    decor: {
        badge: 'ДЕКОР',
        optionLabel: 'Декор (без урона)',
        isSurface: false,
        hasHitbox: false,
        hasSpawnWeight: true,
        defaultSize: { w: 140, h: 140 },
        defaultHit: { w: 0, h: 0, x: 0, y: 0 }
    },
    enemy: {
        badge: 'ВРАГ',
        optionLabel: 'Враг (босс/дуэль)',
        isSurface: false,
        hasHitbox: true,
        hasSpawnWeight: true,
        defaultSize: { w: 140, h: 140 },
        defaultHit: { w: 110, h: 150, x: 0, y: 0 }
    },
    projectile: {
        badge: 'СНАРЯД',
        optionLabel: 'Снаряд врага',
        isSurface: false,
        hasHitbox: true,
        hasSpawnWeight: true,
        defaultSize: { w: 70, h: 70 },
        defaultHit: { w: 65, h: 60, x: 0, y: 0 }
    },
    destructible: {
        badge: 'ТАП-ЦЕЛЬ',
        optionLabel: 'Разрушаемый (тап)',
        isSurface: false,
        hasHitbox: true,
        hasSpawnWeight: true,
        defaultSize: { w: 100, h: 100 },
        defaultHit: { w: 90, h: 90, x: 0, y: 0 }
    }
};

export const SETTINGS_SCHEMA = {
    world: [
        { section: 'Камера и 3D-перспектива', key: 'renderScale', label: 'Качество рендера (0.25-1)', type: 'number', min: 0.25, max: 1, step: 0.05, default: 0.75 },
        { section: 'Камера и 3D-перспектива', key: 'fov', label: 'Угол обзора (FOV °)', type: 'number', min: 10, max: 170, step: 2, default: 68 },
        { section: 'Камера и 3D-перспектива', key: 'camHeight', label: 'Высота камеры (px)', type: 'number', min: -500, max: 3000, step: 10, default: 190 },
        { section: 'Камера и 3D-перспектива', key: 'camZOffset', label: 'Дистанция камеры от игрока', type: 'number', min: -1000, max: 3000, step: 10, default: 480 },
        { section: 'Камера и 3D-перспектива', key: 'camPitch', label: 'Наклон X (Pitch °)', type: 'number', min: -180, max: 180, step: 1, default: 8 },
        { section: 'Камера и 3D-перспектива', key: 'camYaw', label: 'Поворот Y (Yaw °)', type: 'number', min: -180, max: 180, step: 1, default: 0 },
        { section: 'Камера и 3D-перспектива', key: 'camRoll', label: 'Крен Z (Roll °)', type: 'number', min: -180, max: 180, step: 1, default: 0 },
        { section: 'Камера и 3D-перспектива', key: 'camOffsetX', label: 'Смещение экрана X (%)', type: 'number', min: -100, max: 100, step: 1, default: 0 },
        { section: 'Камера и 3D-перспектива', key: 'camOffsetY', label: 'Смещение экрана Y (%)', type: 'number', min: -100, max: 100, step: 1, default: 0 },
        { section: 'Геометрия коридора и цвета', key: 'maxZ', label: 'Дальность прорисовки (MAX_Z)', type: 'number', min: 500, max: 5000, step: 100, default: 2200 },
        { section: 'Геометрия коридора и цвета', key: 'fogNear', label: 'Начало тумана (px)', type: 'number', min: 0, max: 3000, step: 50, default: 600 },
        { section: 'Геометрия коридора и цвета', key: 'fogFar', label: 'Конец тумана / тьма (px)', type: 'number', min: 100, max: 5000, step: 50, default: 2100 },
        { section: 'Геометрия коридора и цвета', key: 'laneWidth', label: 'Ширина полосы (px)', type: 'number', min: 60, max: 300, step: 5, default: 140 },
        { section: 'Геометрия коридора и цвета', key: 'tileDepth', label: 'Глубина тайла (px)', type: 'number', min: 40, max: 400, step: 10, default: 140 },
        { section: 'Геометрия коридора и цвета', key: 'wallHeight', label: 'Высота коридора (px)', type: 'number', min: 80, max: 1000, step: 10, default: 420 },
        { section: 'Геометрия коридора и цвета', key: 'laneCount', label: 'Количество полос', type: 'select', options: [{ value: 3, label: '3 полосы' }, { value: 5, label: '5 полос' }], default: 3 },
        { section: 'Геометрия коридора и цвета', key: 'showWalls', label: 'Стены коридора', type: 'checkbox', default: true },
        { section: 'Геометрия коридора и цвета', key: 'showCeiling', label: 'Потолок коридора', type: 'checkbox', default: true },
        { section: 'Геометрия коридора и цвета', key: 'randomTiles', label: 'Рандомизация тайлов', type: 'checkbox', default: true },
        { section: 'Геометрия коридора и цвета', key: 'tileSeed', label: 'Сид вариаций тайлов', type: 'number', min: 1, max: 999999, step: 1, default: 1337 },
        { section: 'Геометрия коридора и цвета', key: 'bgColor', label: 'Цвет фона', type: 'color', default: '#000000' },
        { section: 'Геометрия коридора и цвета', key: 'fogColor', label: 'Цвет тумана', type: 'color', default: '#000000' },
        { section: 'Геометрия коридора и цвета', key: 'ambientLight', label: 'Освещение уровня (0-1)', type: 'number', min: 0, max: 1.5, step: 0.05, default: 1 },
        { section: 'Геометрия коридора и цвета', key: 'lightColor', label: 'Цвет освещения', type: 'color', default: '#ffffff' }
    ],
    physics: [
        { section: 'Скорость и очки', key: 'baseSpeed', label: 'Начальная скорость', type: 'number', min: 1, max: 100, step: 0.5, default: 15 },
        { section: 'Скорость и очки', key: 'maxSpeed', label: 'Максимальная скорость', type: 'number', min: 5, max: 150, step: 1, default: 34 },
        { section: 'Скорость и очки', key: 'speedGrowth', label: 'Прирост скорости', type: 'number', min: 0, max: 0.1, step: 0.001, default: 0.004 },
        { section: 'Скорость и очки', key: 'scoreMult', label: 'Множитель очков', type: 'number', min: 0.01, max: 5, step: 0.01, default: 0.05 },
        { section: 'Движение игрока', key: 'jumpForce', label: 'Сила прыжка', type: 'number', min: 5, max: 80, step: 1, default: 22 },
        { section: 'Движение игрока', key: 'gravity', label: 'Гравитация', type: 'number', min: 0.1, max: 10, step: 0.1, default: 1.3 },
        { section: 'Движение игрока', key: 'fastFall', label: 'Ускорение вниз (подкат)', type: 'number', min: 5, max: 80, step: 1, default: 26 },
        { section: 'Движение игрока', key: 'slideDuration', label: 'Длительность подката (кадры)', type: 'number', min: 5, max: 120, step: 1, default: 35 },
        { section: 'Движение игрока', key: 'laneLerp', label: 'Плавность перестроения', type: 'number', min: 0.05, max: 1, step: 0.05, default: 0.25 },
        { section: 'Движение игрока', key: 'swipeThreshold', label: 'Порог свайпа (px)', type: 'number', min: 5, max: 100, step: 5, default: 25 },
        { section: 'Здоровье и магазин', key: 'lifePrice', label: 'Цена 1 жизни (монет)', type: 'number', min: 1, max: 100000, step: 5, default: 50 },
        { section: 'Здоровье и магазин', key: 'maxLives', label: 'Макс. жизней (0 = без лимита)', type: 'number', min: 0, max: 99, step: 1, default: 5 },
        { section: 'Здоровье и магазин', key: 'hitInvulnSec', label: 'Неуязвимость после удара (сек)', type: 'number', min: 0, max: 5, step: 0.1, default: 0.6 }
    ],
    spawn: [
        { section: 'Генерация трассы', key: 'spawnDist', label: 'Дистанция между рядами (px)', type: 'number', min: 200, max: 2000, step: 25, default: 650 },
        { section: 'Генерация трассы', key: 'spawnSpeedScale', label: 'Растяжение дистанции от скорости (0-2)', type: 'number', min: 0, max: 2, step: 0.1, default: 1 },
        { section: 'Генерация трассы', key: 'doubleObsChance', label: 'Шанс 2-х препятствий (0-1)', type: 'number', min: 0, max: 1, step: 0.05, default: 0.45 },
        { section: 'Генерация трассы', key: 'bonusChance', label: 'Шанс бонуса/декора (0-1)', type: 'number', min: 0, max: 1, step: 0.05, default: 0.8 },
        { section: 'Генерация трассы', key: 'collisionDepth', label: 'Глубина зоны коллизии (±px)', type: 'number', min: 5, max: 100, step: 5, default: 25 },
        { section: 'Отладка и тени', key: 'shadowAlpha', label: 'Прозрачность теней (0-1)', type: 'number', min: 0, max: 1, step: 0.05, default: 0.55 },
        { section: 'Отладка и тени', key: 'godMode', label: 'Режим бессмертия', type: 'checkbox', default: false },
        { section: 'Отладка и тени', key: 'showFps', label: 'Показывать счётчик FPS', type: 'checkbox', default: true },
        { section: 'Отладка и тени', key: 'fullscreenOnStart', label: 'Запускать игру в фуллскрине', type: 'checkbox', default: true },
        { section: 'Отладка и тени', key: 'devPort', label: 'Порт для Dev-меню (0 = любой)', type: 'number', min: 0, max: 65535, step: 1, default: 3000 }
    ],
    combat: [
        { section: 'Встречи с врагами', key: 'encounterMinSec', label: 'Мин. время до врага (сек)', type: 'number', min: 0, max: 300, step: 0.5, default: 30 },
        { section: 'Встречи с врагами', key: 'encounterMaxSec', label: 'Макс. время до врага (сек)', type: 'number', min: 0, max: 300, step: 0.5, default: 60 },
        { section: 'Встречи с врагами', key: 'stopTilesBeforeEnemy', label: 'Дистанция полёта врага (тайлов)', type: 'number', min: 1, max: 30, step: 0.5, default: 8 },
        { section: 'Встречи с врагами', key: 'stopSmoothness', label: 'Плавность выхода врага (0.02-1)', type: 'number', min: 0.02, max: 1, step: 0.02, default: 0.15 },
        { section: 'Встречи с врагами', key: 'safeTilesBeforeEnemy', label: 'Чистая зона перед врагом (тайлов)', type: 'number', min: 0, max: 30, step: 1, default: 6 },
        { section: 'Встречи с врагами', key: 'reflectSpeedMult', label: 'Скорость отражённого снаряда (x)', type: 'number', min: 0.5, max: 5, step: 0.1, default: 1.5 },
        { section: 'Встречи с врагами', key: 'clearObstaclesOnBattle', label: 'Убирать препятствия при бое', type: 'checkbox', default: true },
        { section: 'Полоска HP врага', key: 'hpBarWidth', label: 'Ширина полоски HP (px)', type: 'number', min: 40, max: 400, step: 5, default: 120 },
        { section: 'Полоска HP врага', key: 'hpBarHeight', label: 'Высота полоски HP (px)', type: 'number', min: 4, max: 60, step: 2, default: 14 },
        { section: 'Полоска HP врага', key: 'hpBarOffsetY', label: 'Отступ HP над врагом (px)', type: 'number', min: 0, max: 200, step: 5, default: 20 }
    ]
};

export function createEntityTemplate(kind, label, custom = true, overrides = {}) {
    const meta = ENTITY_KINDS[kind] || ENTITY_KINDS.obstacle;
    return {
        label,
        kind,
        custom,
        spawnWeight: meta.hasSpawnWeight ? 50 : 0,
        scale: 1,
        drawW: meta.defaultSize.w,
        drawH: meta.defaultSize.h,
        drawX: 0,
        drawY: 0,
        hitW: meta.defaultHit.w,
        hitH: meta.defaultHit.h,
        hitX: meta.defaultHit.x,
        hitY: meta.defaultHit.y,
        frames: [],
        glow: false,
        glowIntensity: 1,
        glowColor: '#ffe4a0',
        glowX: 0,
        glowY: 40,
        glowZ: 0,
        ...(meta.hasSpawnWeight && kind !== 'enemy' && kind !== 'projectile' ? { tilePlacement: 'random', placementRules: [], spawnDuringCombat: kind === 'decor' } : {}),
        ...(kind === 'enemy' ? { maxHp: 3, attackInterval: 1.4, projectileSpeed: 22, rewardCoins: 10 } : kind === 'projectile' ? { projBehavior: 'dodge', speedMult: 1, trajRules: [] } : kind === 'destructible' ? { rewardCoins: 2, rewardScore: 25, damageOnHit: true, tapTiles: 5 } : {}),
        ...overrides
    };
}

export function buildDefaultGroup(groupName) {
    const res = {};
    for (const item of SETTINGS_SCHEMA[groupName]) {
        res[item.key] = item.default;
    }
    return res;
}

export function buildDefaultConfig() {
    return {
        atlasFile: '',
        fps: 10,
        showHitboxes: true,
        world: buildDefaultGroup('world'),
        physics: buildDefaultGroup('physics'),
        spawn: buildDefaultGroup('spawn'),
        combat: buildDefaultGroup('combat'),
        attackPatterns: {
            pattern_wave_reflect: {
                label: 'Волна + Сфера отражения',
                enemyKey: '',
                weight: 50,
                nextDelay: 0,
                steps: [
                    { time: 0.0, lane: -1, projectileKey: 'proj_low' },
                    { time: 0.45, lane: 1, projectileKey: 'proj_high' },
                    { time: 0.95, lane: 0, projectileKey: 'proj_reflect' }
                ]
            },
            pattern_volley: {
                label: 'Двойной залп по бокам',
                enemyKey: '',
                weight: 40,
                nextDelay: 0,
                steps: [
                    { time: 0.0, lane: -1, projectileKey: 'proj_low' },
                    { time: 0.0, lane: 1, projectileKey: 'proj_low' },
                    { time: 0.65, lane: 'random', projectileKey: 'proj_reflect' }
                ]
            }
        },
        entities: {
            player_run: createEntityTemplate('player', 'Игрок: Бег (run)', false),
            player_jump: createEntityTemplate('player', 'Игрок: Прыжок (jump)', false, { hitH: 85 }),
            player_slide: createEntityTemplate('player', 'Игрок: Подкат (slide)', false, { drawW: 90, drawH: 55, hitW: 50, hitH: 45 }),
            obstacle_block: createEntityTemplate('obstacle', 'Препятствие: Блок', false, { spawnWeight: 40, drawW: 105, drawH: 75, hitW: 85, hitH: 55 }),
            obstacle_tall: createEntityTemplate('obstacle', 'Препятствие: Стена', false, { spawnWeight: 30, drawW: 110, drawH: 145, hitW: 85, hitH: 140 }),
            obstacle_high: createEntityTemplate('obstacle', 'Препятствие: Балка', false, { spawnWeight: 30, drawW: 120, drawH: 75, hitW: 95, hitH: 70, hitY: 55 }),
            coin: createEntityTemplate('coin', 'Монетка', false, { spawnWeight: 75 }),
            floor_tile: createEntityTemplate('floor', 'Тайл пола (Базовый)', false, { spawnWeight: 100 }),
            wall_tile: createEntityTemplate('wall', 'Тайл стены (Базовый)', false, { spawnWeight: 100 }),
            ceiling_tile: createEntityTemplate('ceiling', 'Тайл потолка (Базовый)', false, { spawnWeight: 100 }),
            custom_floor_1798659817539: createEntityTemplate('floor', 'Новый (ТАЙЛ ПОЛА)', true, { spawnWeight: 50 }),
            enemy_guardian: createEntityTemplate('enemy', 'Страж Тоннеля', false, { spawnWeight: 100, maxHp: 3, attackInterval: 1.4, projectileSpeed: 22, rewardCoins: 15 }),
            proj_low: createEntityTemplate('projectile', 'Снаряд: Низкий (прыжок)', false, { spawnWeight: 40, projBehavior: 'dodge', drawW: 90, drawH: 55, hitW: 75, hitH: 45, hitY: 0 }),
            proj_high: createEntityTemplate('projectile', 'Снаряд: Высокий (подкат)', false, { spawnWeight: 40, projBehavior: 'dodge', drawW: 100, drawH: 60, drawX: 0, drawY: 55, hitW: 85, hitH: 55, hitY: 55 }),
            proj_reflect: createEntityTemplate('projectile', 'Снаряд: Сфера (отразить!)', false, { spawnWeight: 45, projBehavior: 'reflect', drawW: 75, drawH: 75, hitW: 70, hitH: 70, hitY: 10 })
        }
    };
}

export function normalizePatternSteps(pattern) {
    if (!pattern || !Array.isArray(pattern.steps)) return [];
    let acc = 0, changed = false;
    for (const st of pattern.steps) {
        if (typeof st.time === 'number' && Number.isFinite(st.time)) {
            st.time = Math.max(0, Math.round(st.time * 1000) / 1000);
            acc = st.time;
        } else {
            acc += Math.max(0, Number(st.delay) || 0);
            st.time = Math.round(acc * 1000) / 1000;
            delete st.delay;
            changed = true;
        }
    }
    if (changed) pattern.steps.sort((a, b) => a.time - b.time);
    return pattern.steps;
}

export function getWorldPpu(cfg) {
    const tileW = Number(cfg?.world?.laneWidth) || 140;
    const floorEnt = cfg?.entities
        ? Object.values(cfg.entities).find(e => e.kind === 'floor' && e.frames?.length > 0)
        : null;
    const tileFrW = floorEnt?.frames?.[0]?.w || 16;
    return tileW / Math.max(1, tileFrW);
}
