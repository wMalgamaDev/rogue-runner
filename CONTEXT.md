# Project Context: 2.5D Three.js Sprite Runner (`rogue-runner`)

## 1. Обзор проекта
Мобильный браузерный 2.5D бесконечный раннер с боевыми дуэлями (HD-2D стиль: аппаратный 3D-коридор на **Three.js** с полом, стенами, потолком и туманом + плоские анимированные 2D-спрайты/billboards в 3D-пространстве).
Рендерится строго в портретном мобильном формате (`9:16` через контейнер `#appShell`), разрабатывается в Termux (Android) с прицелом на упаковку в Android APK через **Capacitor** и оснащён **Data-Driven Dev-меню** в темно-серых тонах.
При работе с проектом обязательно соблюдать правила из `AI_RULES.md` (CLI-патчи одной командой через heredoc, запрос файлов через `head`, запрет на автокоммиты).

## 2. Ключевые архитектурные принципы
1. **Хранение данных на диске и изоляция сейва по порту**: на `devPort` прогресс (`data/save.json`), полная конфигурация (`data/config.json`) и атласы (`atlases/`) хранятся внутри проекта через REST API `server.js`; на остальных портах Dev-меню отключено, а прогресс игрока изолируется в локальном хранилище браузера (`localStorage`), не затрагивая `data/save.json`.
2. **Единый источник правды (`public/js/schema.js`)**:
   * Все категории сущностей (`ENTITY_KINDS`: `player`, `obstacle`, `floor`, `wall`, `ceiling`, `coin`, `decor`, `enemy`, `projectile`, `destructible` — разрушаемый объект, уничтожаемый коротким тапом на полосе игрока в пределах `tapTiles` тайлов) и группы настроек (`SETTINGS_SCHEMA`: `world`, `physics`, `combat`, `spawn`) описаны декларативно только в `schema.js`.
   * UI-вкладки в `devMenu.js`, миграции дефолтов в `server.js` и проверки типов в `game.js` / `combat.js` / `devAtlasCanvas.js` генерируются автоматически из `schema.js`; единый масштаб текселей вычисляется через `getWorldPpu()` (смещения `Draw X/Y` и `Hit X/Y` в целых пикселях тайла).
3. **Пиксель-арт, производительность и WebGL (Three.js)**:
   * `TunnelRenderer` использует непрозрачный буфер (`alpha: false`), масштаб разрешения (`renderScale`), сферическое освещение через `THREE.AmbientLight` (`ambientLight`, `lightColor`) + пул `THREE.PointLight` (с настраиваемым цветом `glowColor`, силой `glowIntensity`, смещением точки `glowX/Y/Z` и 3D-маркером при `showHitboxes`) на `MeshLambertMaterial`.
   * В `surfaceAtlas.js` тайлы поддерживают как случайный спавн по весам, так и фиксированное размещение по сетке (`tilePlacement: "fixed"`, массив правил `placementRules` с диапазоном `everyMin..everyMax`, `offset`, `positions`, `flipX`, `flipY`, `angle`), кэшируясь в Power-of-Two листы без аллокаций в цикле.
   * Библиотека `three` подключается через `<script type="importmap">` по пути `/vendor/three.module.js`, а `server.js` раздаёт папку `node_modules/three/build/` по префиксу `/vendor/`.
   * Дополнительные WebGL-рендереры (живые портретные `9:16` 3D-вьюпорты в `devPreviews.js`) создаются лениво только при реальной видимости конкретного вьюпорта (`offsetParent !== null` и ненулевой размер) и освобождаются через `dispose()` без `forceContextLoss()` при закрытии Dev-меню.
4. **Игровой цикл (`deltaTime`) и боевые дуэли (`combat.js`)**:
   * Вся физика, движение и спавн в `game.js` работают через `deltaTime` (нормированный шаг `dt * 60`).
   * Каждые `encounterMinSec..encounterMaxSec` секунд бега впереди появляется враг (`enemy`), плавно выходит на дистанцию `stopTilesBeforeEnemy` тайлов (`stopSmoothness`) и летит перед бегущим игроком; во время боя спавнятся только те объекты, у которых включён флаг `spawnDuringCombat`.
   * Враг выбирает подходящий паттерн из `attackPatterns` (с учётом привязки `patternKeys` у врага) и исполняет кейфреймы по абсолютной шкале времени (`time`, редактор `devPatternTimeline.js`), с опциональной скоростью пули (`speed`) и паузой `nextDelay` после пролёта всех снарядов за спину игрока; траектории рассчитываются через `trajRules` (`projectileMotion.js`): от снарядов `dodge` нужно уклоняться (полоса/прыжок/подкат), а снаряды `reflect` отражаются обратно во врага и снимают ему HP (3D-полоска над врагом).
5. **Система координат Three.js**:
   * Движение вглубь коридора — вдоль отрицательной оси **`-Z`**, вправо — **`+X`**, вверх — **`+Y`**. Камера находится позади игрока (`+Z`) и смотрит в `-Z` через `camera.lookAt()`.

## 3. Структура проекта

    rogue-runner/
    ├── package.json               # "type": "module", зависимость "three"
    ├── server.js                  # HTTP-сервер (порт через argv[2]/PORT, default 3000), раздача статики, /vendor/*, REST API для data/ и atlases/, проверка devPort
    ├── AI_RULES.md                # Универсальные правила CLI-патчей, запроса контекста и работы с Git
    ├── CONTEXT.md                 # Этот файл контекста проекта
    ├── data/
    │   ├── save.json              # Прогресс игрока: { highScore, coins, runs, hp }
    │   ├── config.json            # Активный конфиг (world, physics, combat, spawn, entities, attackPatterns)
│   ├── texts.json             # Все игровые тексты интерфейса (HUD, меню, Game Over, магазин)
    │   └── default_config.json    # Пользовательский эталон дефолтного конфига (задаётся из Dev-меню)
    ├── atlases/                   # Загруженные PNG/JPG/WEBP атласы текстур
├── fonts/                     # Загруженные шрифты интерфейса (TTF/OTF/WOFF/WOFF2)
    └── public/
        ├── index.html             # Портретный мобильный контейнер (9:16), загрузочный экран, HUD (+FPS, пауза II), окно паузы, 5-вкладочное Dev-меню + importmap
        └── js/
            ├── schema.js          # ЕДИНЫЙ ИСТОЧНИК ПРАВДЫ: ENTITY_KINDS, SETTINGS_SCHEMA, дефолты
            ├── texts.js           # Единый словарь дефолтных текстов игры, функция t() и автоподстановка data-i18n
            ├── fontLoader.js      # Загрузка, выбор, переименование, удаление и масштабирование шрифтов из fonts/
            ├── storage.js         # REST API клиент (/api/save, /api/config, /api/atlases...)
            ├── state.js           # Живое состояние игры и боя, загрузка атласа, ensureFullConfig()
            ├── threeTextures.js   # Нарезка пиксельных CanvasTexture (NearestFilter, 64x64 repeat) и фоллбэков
            ├── surfaceAtlas.js    # Кэшируемая генерация вариаций тайлов коридора (статичных, анимированных и фоллбэков)
            ├── renderer3d.js      # Класс TunnelRenderer: 3D-коридор, туман, камера, биллборды, 3D-хитбоксы, полоски HP
            ├── projectileMotion.js # Data-Driven расчёт траекторий снарядов (сдвиг по тайлам, зигзаг, волны X/Y, ускорение)
            ├── combat.js          # Боевая система: встречи с врагами, плавная остановка, исполнение паттернов атак
            ├── gridSpawner.js     # Фиксированный спавн декора, препятствий и бонусов по тайловой сетке (каждые N блоков, полосы X, высота в тайлах Y)
            ├── shop.js            # Магазин на главном экране (покупка доп. жизней HP за монеты) и нормализация сейва
            ├── game.js            # Игровой цикл (deltaTime), физика, свайпы/клавиатура, спавн по весам и сетке, AABB-коллизии
            ├── devAtlasManager.js # Загрузка, переименование и удаление файлов атласов на сервере
            ├── devAtlasCanvas.js  # 2D-редактор кадров на атласе (Zoom, Drag/Select) и 2D-превью хитбокса
            ├── devPreviews.js     # Живые портретные 3D-вьюпорты во вкладках МИР/3D, БОЙ и СПАВН/UI (с выгрузкой WebGL)
            ├── devPatternTimeline.js # Интерактивный визуальный таймлайн кейфреймов паттерна (drag по времени и полосам, живой курсор)
            ├── devPatternEditor.js # Конструктор паттернов атак на абсолютной шкале времени (кейфреймы, скорость пуль, пауза nextDelay) и переход к созданию проджектайлов
            ├── devProjectileEditor.js # Конструктор правил траекторий снарядов и 3D-вьюпорт их полёта во вкладке ОБЪЕКТЫ
            ├── devPlacementEditor.js # Редактор правил фиксированной генерации по сетке (интервал, позиции, высота, Flip X/Y, угол, свет X/Y/Z)
            ├── devColorPicker.js   # Кастомный HSV+HEX колор-пикер без системных пресетов
            ├── devGlowViewport.js  # Вращаемый на 360° 3D-вьюпорт точки света рядом с настройками свечения
            ├── devTextsEditor.js  # Редактор текстов интерфейса (data/texts.json) во вкладке СПАВН / UI
            ├── devUiLayout.js     # Управление подвкладками (сегментными переключателями) и сворачиванием 3D-вьюпортов в Dev-меню
            ├── devMenu.js         # Автогенерация 5 вкладок и аккордеонов из schema.js, редактор сущностей/врагов/снарядов, 2-шаговый сброс
            └── main.js            # Точка входа, ресайз по #appShell, загрузка save/config/atlases

## 4. Серверные API эндпоинты (`server.js`)
* `GET /api/save`, `POST /api/save` — чтение/запись `data/save.json`.
* `GET /api/config`, `POST /api/config` — чтение/запись `data/config.json` с авто-дополнением полей из `schema.js`.
* `GET /api/texts`, `POST /api/texts` — чтение/запись `data/texts.json` с авто-дополнением ключей из `texts.js`.
* `GET /api/default-config`, `POST /api/set-default-config` — чтение/запись пользовательского эталона `data/default_config.json`.
* `GET /api/atlases` — список изображений в `atlases/`.
* `POST /api/upload-atlas` — загрузка Base64 `{ filename, dataUrl }` в `atlases/`.
* `POST /api/rename-atlas` — переименование `{ oldName, newName }` в `atlases/`.
* `POST /api/delete-atlas` — удаление `{ filename }` из `atlases/`.
* `GET /api/fonts`, `POST /api/upload-font`, `POST /api/rename-font`, `POST /api/delete-font` — управление шрифтами в `fonts/`.
* `GET /vendor/*` — раздача файлов сборки Three.js из `node_modules/three/build/`.

## 5. Как расширять игру (Data-Driven)
* **Новый параметр настройки**: добавить 1 запись в `SETTINGS_SCHEMA` (`world`, `physics`, `combat` или `spawn`) в `public/js/schema.js`.
* **Новый тип объекта / врага / снаряда**: добавить описание в `ENTITY_KINDS` (или создать сущность через Dev-меню) в `public/js/schema.js` и при необходимости обработать в `public/js/game.js` или `public/js/combat.js`.
