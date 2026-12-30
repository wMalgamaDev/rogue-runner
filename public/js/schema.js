// public/js/schema.js

export const ENTITY_KINDS = {
    player: {
        badge: 'ИГРОК',
        optionLabel: null,
        isSurface: false,
        hasHitbox: true,
        hasSpawnWeight: false,
        defaultSize: { w: 80, h: 105 },
        defaultHit: { w: 45, h: 90, x: 0, y: 0 }
    },
    obstacle: {
        badge: 'ПРЕПЯТСТВИЕ',
        optionLabel: 'Препятствие (урон)',
        isSurface: false,
        hasHitbox: true,
        hasSpawnWeight: true,
        defaultSize: { w: 90, h: 80 },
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
        defaultSize: { w: 50, h: 50 },
        defaultHit: { w: 55, h: 55, x: 0, y: 25 }
    },
    decor: {
        badge: 'ДЕКОР',
        optionLabel: 'Декор (без урона)',
        isSurface: false,
        hasHitbox: false,
        hasSpawnWeight: true,
        defaultSize: { w: 80, h: 80 },
        defaultHit: { w: 0, h: 0, x: 0, y: 0 }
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
        { section: 'Геометрия коридора и цвета', key: 'maxZ', label: 'Дальность прорисовки (MAX_Z)', type: 'number', min: 500, max: 5000, step: 100, default: 2200 },
        { section: 'Геометрия коридора и цвета', key: 'fogNear', label: 'Начало тумана (px)', type: 'number', min: 0, max: 3000, step: 50, default: 600 },
        { section: 'Геометрия коридора и цвета', key: 'laneWidth', label: 'Ширина полосы (px)', type: 'number', min: 60, max: 300, step: 5, default: 140 },
        { section: 'Геометрия коридора и цвета', key: 'tileDepth', label: 'Глубина тайла (px)', type: 'number', min: 40, max: 400, step: 10, default: 140 },
        { section: 'Геометрия коридора и цвета', key: 'wallHeight', label: 'Высота коридора (px)', type: 'number', min: 80, max: 1000, step: 10, default: 420 },
        { section: 'Геометрия коридора и цвета', key: 'laneCount', label: 'Количество полос', type: 'select', options: [{ value: 3, label: '3 полосы' }, { value: 5, label: '5 полос' }], default: 3 },
        { section: 'Геометрия коридора и цвета', key: 'showWalls', label: 'Стены коридора', type: 'checkbox', default: true },
        { section: 'Геометрия коридора и цвета', key: 'showCeiling', label: 'Потолок коридора', type: 'checkbox', default: true },
        { section: 'Геометрия коридора и цвета', key: 'randomTiles', label: 'Рандомизация тайлов', type: 'checkbox', default: true },
        { section: 'Геометрия коридора и цвета', key: 'tileSeed', label: 'Сид вариаций тайлов', type: 'number', min: 1, max: 999999, step: 1, default: 1337 },
        { section: 'Геометрия коридора и цвета', key: 'bgColor', label: 'Цвет фона', type: 'color', default: '#000000' },
        { section: 'Геометрия коридора и цвета', key: 'fogColor', label: 'Цвет тумана', type: 'color', default: '#000000' }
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
        { section: 'Движение игрока', key: 'swipeThreshold', label: 'Порог свайпа (px)', type: 'number', min: 5, max: 100, step: 5, default: 25 }
    ],
    spawn: [
        { section: 'Генерация трассы', key: 'spawnDist', label: 'Дистанция между рядами (px)', type: 'number', min: 200, max: 2000, step: 25, default: 650 },
        { section: 'Генерация трассы', key: 'doubleObsChance', label: 'Шанс 2-х препятствий (0-1)', type: 'number', min: 0, max: 1, step: 0.05, default: 0.45 },
        { section: 'Генерация трассы', key: 'bonusChance', label: 'Шанс бонуса/декора (0-1)', type: 'number', min: 0, max: 1, step: 0.05, default: 0.8 },
        { section: 'Генерация трассы', key: 'collisionDepth', label: 'Глубина зоны коллизии (±px)', type: 'number', min: 5, max: 100, step: 5, default: 25 },
        { section: 'Отладка и тени', key: 'shadowAlpha', label: 'Прозрачность теней (0-1)', type: 'number', min: 0, max: 1, step: 0.05, default: 0.55 },
        { section: 'Отладка и тени', key: 'godMode', label: 'Режим бессмертия', type: 'checkbox', default: false },
        { section: 'Отладка и тени', key: 'showFps', label: 'Показывать счётчик FPS', type: 'checkbox', default: true }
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
        showHitboxes: false,
        world: buildDefaultGroup('world'),
        physics: buildDefaultGroup('physics'),
        spawn: buildDefaultGroup('spawn'),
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
            ceiling_tile: createEntityTemplate('ceiling', 'Тайл потолка (Базовый)', false, { spawnWeight: 100 })
        }
    };
}
