# Project Context: 2.5D Three.js Sprite Runner (`rogue-runner`)

## 1. Обзор проекта
Мобильный браузерный 2.5D бесконечный раннер (HD-2D стиль: аппаратный 3D-коридор на **Three.js** с полом, стенами, потолком и туманом + плоские анимированные 2D-спрайты/billboards в 3D-пространстве).
Проект разработан в среде Termux (Android) с прицелом на будущую упаковку в Android APK через **Capacitor** и оснащен всепокрывающим **Data-Driven Dev-меню** в строгих темно-серых тонах.

## 2. Правила вывода изменений (CLI-first workflow)
1. **Никакого ручного копирования в редактор**: все изменения кода выдавай в виде **одной готовой bash-команды** для терминала (Termux / Linux), которая сама модифицирует файлы, проверяет синтаксис (`node --check server.js public/js/*.js`) и при необходимости перезапускает сервер (`pkill -f "node server.js"; node server.js`).
2. **Безопасная передача кода в bash**: для модификации файлов используй конструкцию `node << 'EOF' ... EOF` (чтобы избежать проблем с экранированием одинарных кавычек в bash) или `cat << 'EOF' > path/to/file.js` при перезаписи компактного модуля.
3. **Никаких простыней кода**: не выводи без необходимости неизменённые файлы целиком.

## 3. Архитектурные требования и ограничения
1. **Хранение данных на диске (без `localStorage`)**: прогресс (`data/save.json`), полная конфигурация (`data/config.json`) и атласы (`atlases/`) хранятся внутри папки проекта через REST API `server.js` (с прицелом на замену `storage.js` на `@capacitor/filesystem`).
2. **Единый источник правды (`public/js/schema.js`)**:
   * Все категории сущностей (`ENTITY_KINDS`: `player`, `obstacle`, `floor`, `wall`, `ceiling`, `coin`, `decor`) и все настройки вкладок (`SETTINGS_SCHEMA`: `world`, `physics`, `spawn`) описаны декларативно только в `schema.js`.
   * Запрещено дублировать дефолты, списки настроек или проверки типов по разным файлам — UI в `devMenu.js`, миграции в `server.js` и логика в `game.js` / `devAtlasCanvas.js` строятся автоматически на основе `schema.js`.
3. **Компактная модульность**: каждый JS-файл должен оставаться в пределах **50–180 строк**. Если модуль разрастается — выноси новую логику в отдельный ES-модуль в `public/js/`.
4. **Пиксель-арт и WebGL**:
   * В `threeTextures.js` для всех текстур используется `THREE.NearestFilter`, `generateMipmaps = false` и размер кратный степени двойки (`64×64`) для повторяющихся поверхностей коридора (`RepeatWrapping`).
   * В `index.html` библиотека `three` подключается через `<script type="importmap">` по пути `/vendor/three.module.js`, а `server.js` раздаёт всю папку `node_modules/three/build/` по префиксу `/vendor/`.
   * Дополнительные WebGL-рендереры (живые 3D-вьюпорты в `devPreviews.js`) инициализируются лениво только при открытии Dev-меню.
5. **Система координат Three.js**:
   * Движение вглубь коридора — вдоль отрицательной оси **`-Z`**, вправо — **`+X`**, вверх — **`+Y`**. Камера находится позади игрока (`+Z`) и смотрит в `-Z` через `camera.lookAt()`.

## 4. Структура проекта

    rogue-runner/
    ├── package.json               # "type": "module", зависимость "three"
    ├── server.js                  # HTTP-сервер, раздача статики, /vendor/*, REST API для data/ и atlases/
    ├── CONTEXT.md                 # Этот файл контекста
    ├── data/
    │   ├── save.json              # { highScore, coins, runs }
    │   └── config.json            # Полный конфиг (world, physics, spawn, entities)
    ├── atlases/                   # PNG/JPG/WEBP атласы текстур
    └── public/
        ├── index.html             # Минималистичный каркас в серых тонах (#121212 - #e5e5e5) + importmap
        └── js/
            ├── schema.js          # ЕДИНЫЙ ИСТОЧНИК ПРАВДЫ: ENTITY_KINDS, SETTINGS_SCHEMA, дефолты
            ├── storage.js         # REST API клиент (/api/save, /api/config, /api/atlases...)
            ├── state.js           # Состояние игры, загрузка атласа, ensureFullConfig()
            ├── threeTextures.js   # Нарезка пиксельных CanvasTexture (NearestFilter) и фоллбэков
            ├── renderer3d.js      # Класс TunnelRenderer: 3D-коридор, туман, камера, биллборды, 3D-хитбоксы
            ├── game.js            # Игровой цикл, физика, свайпы, спавн по весам, AABB-коллизии
            ├── devAtlasManager.js # Загрузка, переименование и удаление атласов на сервере
            ├── devAtlasCanvas.js  # 2D-редактор кадров на атласе (Zoom, Drag/Select) и 2D-превью хитбокса
            ├── devPreviews.js     # Живые 3D-вьюпорты во вкладках МИР/3D и СПАВН/UI
            ├── devMenu.js         # Автогенерация вкладок из schema.js и редактор параметров сущностей
            └── main.js            # Точка входа и инициализация

## 5. Как добавлять новые фичи
* **Новый параметр настройки** (в мир, физику или спавн): добавить 1 объект в `SETTINGS_SCHEMA` в `public/js/schema.js` — поле автоматически появится в Dev-меню, сохранится в `config.json` и обновит вьюпорты.
* **Новый тип игрового объекта**: добавить описание в `ENTITY_KINDS` в `public/js/schema.js` и, при необходимости, обработчик поведения при коллизии в `public/js/game.js`.
