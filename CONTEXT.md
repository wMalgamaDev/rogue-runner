# Project Context: 2.5D Three.js Sprite Runner (`rogue-runner`)

## 1. Обзор проекта
Мобильный браузерный 2.5D бесконечный раннер (HD-2D стиль: аппаратный 3D-коридор на **Three.js** с полом, стенами, потолком и туманом + плоские анимированные 2D-спрайты/billboards в 3D-пространстве).
Разрабатывается в Termux (Android) с прицелом на упаковку в Android APK через **Capacitor** и оснащён всепокрывающим **Data-Driven Dev-меню** в строгих темно-серых тонах.
При работе с этим проектом обязательно соблюдать правила из `AI_RULES.md` (CLI-патчи одной командой через heredoc, запрос файлов через `head`, запрет на автокоммиты).

## 2. Ключевые архитектурные принципы
1. **Хранение данных на диске (без `localStorage`)**: прогресс (`data/save.json`), полная конфигурация (`data/config.json`) и атласы (`atlases/`) хранятся внутри проекта через REST API `server.js` (с прицелом на замену `storage.js` на `@capacitor/filesystem`).
2. **Единый источник правды (`public/js/schema.js`)**:
   * Все категории сущностей (`ENTITY_KINDS`: `player`, `obstacle`, `floor`, `wall`, `ceiling`, `coin`, `decor`) и настройки вкладок (`SETTINGS_SCHEMA`: `world`, `physics`, `spawn`) описаны декларативно только в `schema.js`.
   * UI-вкладки в `devMenu.js`, миграции дефолтов в `server.js` и проверки типов в `game.js` / `devAtlasCanvas.js` генерируются автоматически из `schema.js`.
3. **Пиксель-арт и WebGL (Three.js)**:
   * В `threeTextures.js` используется `THREE.NearestFilter`, `generateMipmaps = false` и размер кратный степени двойки (`64×64`) для повторяющихся текстур поверхностей коридора (`RepeatWrapping`).
   * В `renderer3d.js` текстуры пола, потолка, левой и правой стен клонируются (`.clone()`), чтобы не перебивать `offset` друг друга.
   * Библиотека `three` подключается через `<script type="importmap">` по пути `/vendor/three.module.js`, а `server.js` раздаёт всю папку `node_modules/three/build/` по префиксу `/vendor/`.
   * Дополнительные WebGL-рендереры (живые 3D-вьюпорты в `devPreviews.js`) инициализируются лениво только при открытии Dev-меню.
4. **Система координат Three.js**:
   * Движение вглубь коридора — вдоль отрицательной оси **`-Z`**, вправо — **`+X`**, вверх — **`+Y`**. Камера находится позади игрока (`+Z`) и смотрит в `-Z` через `camera.lookAt()`.

## 3. Структура проекта

    rogue-runner/
    ├── package.json               # "type": "module", зависимость "three"
    ├── server.js                  # HTTP-сервер, раздача статики, /vendor/*, REST API для data/ и atlases/
    ├── AI_RULES.md                # Универсальные правила CLI-патчей, запроса контекста и работы с Git
    ├── CONTEXT.md                 # Этот файл контекста проекта
    ├── data/
    │   ├── save.json              # Прогресс игрока: { highScore, coins, runs }
    │   └── config.json            # Полный конфиг (world, physics, spawn, entities)
    ├── atlases/                   # Загруженные PNG/JPG/WEBP атласы текстур
    └── public/
        ├── index.html             # Портретный мобильный контейнер (9:16), HUD, 4-вкладочное Dev-меню + importmap + window.onerror
        └── js/
            ├── schema.js          # ЕДИНЫЙ ИСТОЧНИК ПРАВДЫ: ENTITY_KINDS, SETTINGS_SCHEMA, дефолты
            ├── storage.js         # REST API клиент (/api/save, /api/config, /api/atlases...)
            ├── state.js           # Живое состояние игры, загрузка атласа, ensureFullConfig()
            ├── threeTextures.js   # Нарезка пиксельных CanvasTexture (NearestFilter, 64x64 repeat) и фоллбэков
            ├── surfaceAtlas.js    # Детерминированная генерация вариаций тайлов коридора (статичных, анимированных и фоллбэков с индексом)
            ├── renderer3d.js      # Класс TunnelRenderer: 3D-коридор, туман, камера, биллборды, 3D-хитбоксы
            ├── game.js            # Игровой цикл, физика, свайпы/клавиатура, спавн по весам, AABB-коллизии
            ├── devAtlasManager.js # Загрузка, переименование и удаление файлов атласов на сервере
            ├── devAtlasCanvas.js  # 2D-редактор кадров на атласе (Zoom, Drag/Select) и 2D-превью хитбокса
            ├── devPreviews.js     # Живые 3D-вьюпорты во вкладках МИР/3D и СПАВН/UI (ленивый WebGL)
            ├── devMenu.js         # Автогенерация вкладок из schema.js и редактор параметров сущностей
            └── main.js            # Точка входа, ресайз, загрузка save/config/atlases

## 4. Серверные API эндпоинты (`server.js`)
* `GET /api/save`, `POST /api/save` — чтение/запись `data/save.json`.
* `GET /api/config`, `POST /api/config` — чтение/запись `data/config.json` с авто-дополнением полей из `schema.js`.
* `GET /api/atlases` — список изображений в `atlases/`.
* `POST /api/upload-atlas` — загрузка Base64 `{ filename, dataUrl }` в `atlases/`.
* `POST /api/rename-atlas` — переименование `{ oldName, newName }` в `atlases/`.
* `POST /api/delete-atlas` — удаление `{ filename }` из `atlases/`.
* `GET /vendor/*` — раздача файлов сборки Three.js из `node_modules/three/build/`.

## 5. Как расширять игру (Data-Driven)
* **Новый параметр настройки**: добавить 1 запись в `SETTINGS_SCHEMA` (`world`, `physics` или `spawn`) в `public/js/schema.js`.
* **Новый тип объекта**: добавить описание в `ENTITY_KINDS` в `public/js/schema.js` и при необходимости обработать столкновение в `public/js/game.js`.
