# Project Context: 2.5D Three.js Sprite Runner (`rogue-runner`)

## 1. Обзор проекта
Мобильный браузерный 2.5D бесконечный раннер с боевыми дуэлями (HD-2D стиль: аппаратный 3D-коридор на **Three.js** с полом, стенами, потолком и туманом + плоские анимированные 2D-спрайты/billboards в 3D-пространстве).
Рендерится строго в портретном мобильном формате (`9:16` через контейнер `#appShell`), разрабатывается в Termux (Android) с прицелом на упаковку в Android APK через **Capacitor** и оснащён **Data-Driven Dev-меню** в темно-серых тонах.
После любого изменения в коде обязательно запускать `npm test` (проверяет синтаксис всех `.js`, импорты/экспорты, синхронизацию с `CONTEXT.md` и валидность `data/config.json`).

## 2. Ключевые архитектурные принципы
1. **Хранение данных на диске и изоляция сейва по порту**: на `devPort` прогресс (`data/save.json`), полная конфигурация (`data/config.json`) и атласы (`atlases/`) хранятся внутри проекта через REST API `server.js`; на остальных портах Dev-меню отключено, а прогресс игрока изолируется в локальном хранилище браузера (`localStorage`), не затрагивая `data/save.json`.
2. **Единый источник правды (`public/js/schema.js`)**:
   * Все категории сущностей (`ENTITY_KINDS`: `player`, `obstacle`, `floor`, `wall`, `ceiling`, `coin`, `decor`, `enemy`, `projectile`, `destructible`) и группы настроек (`SETTINGS_SCHEMA`: `world`, `physics`, `combat`, `spawn`) описаны декларативно только в `schema.js`.
   * UI-вкладки в `devMenu.js`, миграции дефолтов и проверки типов генерируются автоматически из `schema.js`; единый масштаб текселей вычисляется через `getWorldPpu(cfg)`.
3. **Пиксель-арт, производительность и WebGL (Three.js)**:
   * `TunnelRenderer` использует непрозрачный буфер (`alpha: false`), масштаб разрешения (`renderScale`), освещение через `THREE.AmbientLight` + пул `THREE.PointLight` (настройки `glow`, `glowColor`, `glowIntensity`, `glowX/Y/Z`) на `MeshLambertMaterial`.
   * В `surfaceAtlas.js` тайлы поддерживают случайный спавн по весам и фиксированное размещение по сетке (`tilePlacement: "fixed"`, массив `placementRules`), кэшируясь в Power-of-Two листы.
   * Библиотека `three` подключается через `<script type="importmap">` по пути `/vendor/three.module.js`, а `server.js` раздаёт `node_modules/three/build/` по префиксу `/vendor/`.
   * Дополнительные WebGL-рендереры в `devPreviews.js` создаются лениво только при реальной видимости (`offsetParent !== null`) и освобождаются через `dispose()` без `forceContextLoss()`.
4. **Игровой цикл (`deltaTime`) и боевые дуэли (`combat.js`)**:
   * Физика, движение и спавн в `game.js` работают через `deltaTime` (нормированный шаг `dt * 60`).
   * Каждые `encounterMinSec..encounterMaxSec` секунд бега появляется враг (`enemy`), выходит на дистанцию `stopTilesBeforeEnemy` тайлов и атакует по паттернам из `attackPatterns` (`steps: [{ time, lane, projectileKey, speed? }]`, `nextDelay`). Снаряды `dodge` требуют уклонения, снаряды `reflect` отражаются тапом/свайпом обратно во врага.
5. **Система координат Three.js**:
   * Движение вглубь коридора — вдоль отрицательной оси **`-Z`**, вправо — **`+X`**, вверх — **`+Y`**. Камера находится позади игрока (`+Z`) и смотрит в `-Z` через `camera.lookAt()`.

## 3. Контракты данных (Data Contracts)
* **Глобальный `state` (`public/js/state.js`)**:
  * Мета и ресурсы: `saveData: { highScore, coins, runs, hp }`, `gameConfig`, `texts`, `atlasFilesList`, `fontFilesList`, `atlasImage`, `atlasLoaded`, `textureRevision`, `width`, `height`.
  * Раннер: `isPlaying`, `score`, `sessionCoins`, `speed`, `objects` (массив активных объектов на трассе), `spawnTimer`, `worldDistance`, `animTime`.
  * Игрок: `player: { lane, x, y, vy, z, isJumping, slideTimer }`.
  * Бой: `combat: { active, timer, enemyKey, enemyZ, enemyHp, enemyMaxHp, attackTimer, projectiles }`.
* **Конфиг `gameConfig` (`public/js/schema.js`)**:
  * Корневые поля: `atlasFile`, `fps`, `showHitboxes`, `world`, `physics`, `spawn`, `combat`, `attackPatterns`, `entities`.
  * `world`: `renderScale, fov, camHeight, camZOffset, camPitch, camYaw, camRoll, camOffsetX, camOffsetY, maxZ, fogNear, fogFar, laneWidth, tileDepth, wallHeight, laneCount, showWalls, showCeiling, randomTiles, tileSeed, bgColor, fogColor, ambientLight, lightColor`.
  * `physics`: `baseSpeed, maxSpeed, speedGrowth, scoreMult, jumpForce, gravity, fastFall, slideDuration, laneLerp, swipeThreshold, lifePrice, maxLives, hitInvulnSec`.
  * `spawn`: `spawnDist, spawnSpeedScale, doubleObsChance, bonusChance, collisionDepth, shadowAlpha, godMode, showFps, fullscreenOnStart, devPort`.
  * `combat`: `encounterMinSec, encounterMaxSec, stopTilesBeforeEnemy, stopSmoothness, safeTilesBeforeEnemy, reflectSpeedMult, clearObstaclesOnBattle, hpBarWidth, hpBarHeight, hpBarOffsetY`.
  * **Сущность (`entities[key]`)**: `{ label, kind, custom, spawnWeight, scale, drawW, drawH, drawX, drawY, hitW, hitH, hitX, hitY, frames: [{ x, y, w, h }], glow, glowIntensity, glowColor, glowX, glowY, glowZ }` + спецполя по `kind`:
    * `obstacle / coin / decor / floor / wall / ceiling`: `tilePlacement ('random'|'fixed')`, `placementRules`, `spawnDuringCombat`.
    * `enemy`: `maxHp`, `attackInterval`, `projectileSpeed`, `rewardCoins`, `patternKeys?`.
    * `projectile`: `projBehavior ('dodge'|'reflect')`, `speedMult`, `trajRules`.
    * `destructible`: `rewardCoins`, `rewardScore`, `damageOnHit`, `tapTiles`.

## 4. Структура проекта и публичные экспорты

    rogue-runner/
    ├── package.json               # "type": "module", зависимость "three", скрипт "test": "node scripts/check.js"
    ├── server.js                  # HTTP-сервер (порт через argv[2]/PORT, default 3000), статика, /vendor/*, REST API для data/, atlases/, fonts/
    ├── CONTEXT.md                 # Этот файл контекста проекта
    ├── scripts/
    │   └── check.js               # Валидатор проекта (npm test): синтаксис JS, импорты/экспорты, CONTEXT.md, config.json
    ├── data/
    │   ├── save.json              # Прогресс игрока: { highScore, coins, runs, hp }
    │   ├── config.json            # Активный конфиг (world, physics, combat, spawn, entities, attackPatterns)
    │   ├── texts.json             # Все игровые тексты интерфейса (HUD, меню, Game Over, магазин)
    │   └── default_config.json    # Пользовательский эталон дефолтного конфига (задаётся из Dev-меню)
    ├── atlases/                   # Загруженные PNG/JPG/WEBP атласы текстур
    ├── fonts/                     # Загруженные шрифты интерфейса (TTF/OTF/WOFF/WOFF2)
    └── public/
        ├── index.html             # Портретный контейнер (9:16), загрузочный экран, HUD, пауза, 5-вкладочное Dev-меню + importmap
        └── js/
            ├── schema.js          # ЕДИНЫЙ ИСТОЧНИК ПРАВДЫ -> ENTITY_KINDS, SETTINGS_SCHEMA, createEntityTemplate, buildDefaultGroup, buildDefaultConfig, normalizePatternSteps, getWorldPpu
            ├── texts.js           # Словарь текстов и i18n -> TEXT_GROUPS, buildDefaultTexts, ensureFullTexts, t, applyStaticTexts
            ├── fontLoader.js      # Управление шрифтами -> applyGameFont, FontFileManager
            ├── storage.js         # REST API клиент -> ProjectStorage
            ├── state.js           # Живое состояние и миграция -> state, ensureFullConfig, loadAtlasImage
            ├── threeTextures.js   # Нарезка пиксельных текстур -> getAtlasFrameTexture, getFallbackSurfaceTexture, getFallbackBillboardTexture
            ├── surfaceAtlas.js    # Генерация вариаций тайлов коридора -> getSurfaceCandidates, getRandomizedSurfaceTexture
            ├── rendererOverlays.js # Пулы 3D-спрайтов, теней, хитбоксов, HP-баров и маркеров света -> RendererOverlays
            ├── renderer3d.js      # Three.js рендерер -> TunnelRenderer
            ├── projectileMotion.js # Траектории снарядов -> initProjectileMotion, stepProjectileMotion
            ├── combat.js          # Боевая система и дуэли -> resetCombatState, isSpawningBlockedByEnemy, startEnemyEncounter, updateCombat, appendCombatRenderItems
            ├── gridSpawner.js     # Спавн по тайловой сетке -> parseGridPositions, spawnFixedGridRows
            ├── shop.js            # Магазин жизней -> normalizeSaveData, initShop
            ├── input.js           # Жесты, клавиатура, прыжок/подкат и тап по объектам -> setupControls, jump, slide, tryTapDestructible
            ├── spawnerAndCollision.js # Весовой спавн рядов и AABB-коллизии -> spawnRow, getPlayerStateKey, checkCollision
            ├── game.js            # Игровой цикл и управление состоянием забега -> initGameEngine, resizeGameCanvas, isRunActive, pauseGame, resumeGame, returnToMenu, startGame
            ├── devAtlasManager.js # Файлы атласов на сервере -> AtlasFileManager
            ├── devAtlasCanvas.js  # 2D-редактор кадров на атласе -> AtlasCanvasEditor
            ├── devPreviews.js     # Живые 3D-вьюпорты в Dev-меню -> DevLivePreviews
            ├── devPatternTimeline.js # Таймлайн кейфреймов паттерна -> PatternTimelineView
            ├── devPatternEditor.js # Конструктор паттернов атак -> AttackPatternEditor
            ├── devProjectileEditor.js # Конструктор траекторий снарядов -> ProjectileTrajectoryEditor
            ├── devPlacementEditor.js # Редактор правил сетки -> PlacementRulesEditor
            ├── devColorPicker.js  # Кастомный колор-пикер -> mountCustomColorPicker
            ├── devGlowViewport.js # 3D-вьюпорт точки света -> GlowOrbitViewport
            ├── devTextsEditor.js  # Редактор текстов UI -> buildTextsEditor
            ├── devUiLayout.js     # Подвкладки и сворачивание вьюпортов -> initDevSubTabs, switchToSubTab
            ├── devSchemaForm.js   # Автогенерация и синхронизация полей SETTINGS_SCHEMA -> buildSchemaSections, syncSchemaInputs
            ├── devStorageActions.js # Сохранение и двухшаговый сброс config.json/save.json -> bindDevStorageActions
            ├── devMenu.js         # Главный контроллер 5 вкладок Dev-меню -> initDevMenu, refreshDevMenu
            └── main.js            # Точка входа, ресайз #appShell, инициализация

## 5. Граф ключевых зависимостей
* `main.js` -> `state.js`, `storage.js`, `texts.js`, `fontLoader.js`, `shop.js`, `game.js`, `devMenu.js`
* `game.js` -> `state.js`, `schema.js`, `input.js`, `spawnerAndCollision.js`, `renderer3d.js`, `combat.js`, `gridSpawner.js`, `storage.js`, `texts.js`
* `spawnerAndCollision.js` -> `state.js`, `schema.js`
* `input.js` -> `state.js`, `schema.js`
* `combat.js` -> `state.js`, `schema.js`, `projectileMotion.js`
* `renderer3d.js` -> `three`, `state.js`, `schema.js`, `threeTextures.js`, `surfaceAtlas.js`, `rendererOverlays.js`
* `rendererOverlays.js` -> `three`
* `devMenu.js` -> `schema.js`, `state.js`, `devSchemaForm.js`, `devStorageActions.js`, `devAtlasManager.js`, `devAtlasCanvas.js`, `devPreviews.js`, `devPatternEditor.js`, `devProjectileEditor.js`, `devPlacementEditor.js`, `devColorPicker.js`, `devGlowViewport.js`, `devTextsEditor.js`, `devUiLayout.js`
* `devSchemaForm.js` -> `state.js`, `schema.js`, `devColorPicker.js`
* `devStorageActions.js` -> `state.js`, `schema.js`, `storage.js`

## 6. Серверные API эндпоинты (`server.js`)
* `GET /api/save`, `POST /api/save` — чтение/запись `data/save.json`.
* `GET /api/config`, `POST /api/config` — чтение/запись `data/config.json` с авто-дополнением полей из `schema.js`.
* `GET /api/texts`, `POST /api/texts` — чтение/запись `data/texts.json` с авто-дополнением ключей из `texts.js`.
* `GET /api/default-config`, `POST /api/set-default-config` — чтение/запись эталона `data/default_config.json`.
* `GET /api/atlases`, `POST /api/upload-atlas`, `POST /api/rename-atlas`, `POST /api/delete-atlas` — управление атласами в `atlases/`.
* `GET /api/fonts`, `POST /api/upload-font`, `POST /api/rename-font`, `POST /api/delete-font` — управление шрифтами в `fonts/`.
* `GET /vendor/*` — раздача файлов сборки Three.js из `node_modules/three/build/`.
