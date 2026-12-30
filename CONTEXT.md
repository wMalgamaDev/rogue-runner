# Project Context: 2.5D Sprite Runner (`runner25d`)

## 1. Обзор проекта
Мобильный браузерный 2.5D бесконечный раннер (HD-2D стиль: честный 3D-пол в перспективе Mode-7 + плоские анимированные 2D-спрайты/billboards в 3D-пространстве) на чистом JavaScript (ES Modules) и Node.js без внешних зависимостей.
Проект спроектирован с прицелом на будущую упаковку в Android APK через **Capacitor** и оснащен встроенным **всепокрывающим Dev-меню** для настройки всех параметров игры и ресурсов с сохранением на диск.

## 2. Ключевые архитектурные требования и ограничения
1. **Никакого `localStorage` / `sessionStorage`**: все данные игры (прогресс игрока, настройки, загруженные атласы) обязаны храниться в файловой системе внутри папки проекта (`data/` и `atlases/`).
2. **Без внешних npm-пакетов**: сервер использует только встроенные модули Node.js (`http`, `fs`, `path`). Клиент — чистый Vanilla JS (ES6 модули) + HTML5 Canvas 2D.
3. **Модульность (критично для генерации кода)**: клиентский код строго разбит на небольшие изолированные модули в `public/js/`, чтобы избегать монолитных файлов и упрощать редактирование.
4. **Пиксель-арт рендеринг**: везде используется `imageSmoothingEnabled = false` и CSS `image-rendering: pixelated`.
5. **UI / Dev-меню**: оформлено в строгих темно-серых монохромных тонах (`#121212` — `#e5e5e5`), адаптировано под мобильный тач-экран (`100dvh`, `touch-action`).

## 3. Структура директорий и назначение файлов
```text
runner25d/
├── server.js               # HTTP-сервер, раздача статики, REST API для data/ и atlases/
├── .gitignore              # Игнорирует data/save.json, node_modules, сборки Android
├── data/                   # Создается автоматически сервером
│   ├── save.json           # Прогресс игрока: { highScore, coins, runs }
│   └── config.json         # Полная конфигурация игры, мира, физики, спавна и объектов
├── atlases/                # Папка с загруженными PNG/JPG/WEBP атласами текстур
└── public/
    ├── index.html          # Разметка игры, HUD и 4-вкладочного Dev-меню (серый UI)
    └── js/
        ├── main.js         # Точка входа, инициализация ресайза, загрузка save/config/atlases
        ├── storage.js      # Слой абстракции над API (легко меняется на @capacitor/filesystem)
        ├── state.js        # Единый стейт приложения, дефолтные конфиги, 3D->2D проекция project()
        ├── renderer3d.js   # Построчный 3D Mode-7 рендер пола (ImageData) + отрисовка 2D-биллбордов и хитбоксов
        ├── game.js         # Игровой цикл, физика, управление свайпами/клавиатурой, спавн по весам, AABB-коллизии
        ├── devAtlas.js     # Класс AtlasEditor: менеджер атласов, режимы Drag/Select, зум, превью хитбокса
        └── devMenu.js      # Контроллер 4 вкладок Dev-меню (ОБЪЕКТЫ, МИР/3D, ФИЗИКА, СПАВН/UI)
Use code with caution.

4. Схема данных и API


Серверные эндпоинты (server.js)

• GET /api/save, POST /api/save — чтение/запись data/save.json.
• GET /api/config, POST /api/config — чтение/запись data/config.json (с авто-миграцией недостающих полей).
• GET /api/atlases — список файлов изображений в atlases/.
• POST /api/upload-atlas — загрузка изображения в Base64 { filename, dataUrl } -> сохранение в atlases/.
• POST /api/rename-atlas — переименование файла { oldName, newName } в atlases/.
• POST /api/delete-atlas — удаление файла { filename } из atlases/.

Структура data/config.json

• atlasFile (string): имя активного файла атласа из atlases/.
• fps (number): частота кадров покадровой анимации.
• showHitboxes (boolean): отображение красных рамок хитбоксов поверх спрайтов в игре.
• world: { fov, camHeight, horizonRatio, maxZ, laneWidth, tileDepth, laneCount (3|5), floorQuality, bgColor, fogColor }.
• physics: { baseSpeed, maxSpeed, speedGrowth, scoreMult, jumpForce, gravity, fastFall, slideDuration, laneLerp, swipeThreshold }.
• spawn: { spawnDist, doubleObsChance, bonusChance, collisionDepth, shadowAlpha, godMode }.
• entities (Record<string, EntityConfig>): словарь всех игровых сущностей (базовые: player_run, player_jump, player_slide, obstacle_block, obstacle_tall, obstacle_high, coin, floor_tile + кастомные custom_*):
	• kind: 'player' | 'obstacle' | 'floor' | 'coin' | 'decor'
	• custom: boolean (можно ли удалить из Dev-меню)
	• spawnWeight: number (вес вероятности появления на карте или в пуле тайлов пола)
	• scale: number (множитель масштаба для текстуры и хитбокса)
	• drawW, drawH, drawX, drawY: базовые размеры и смещения рендера спрайта в px
	• hitW, hitH, hitX, hitY: базовые размеры и смещения AABB-хитбокса в px
	• frames: Array<{ x, y, w, h }> — произвольные прямоугольные области в пикселях на атласе.

5. Правила для ИИ при внесении изменений

1. Сохраняй модульность: не объединяй JS-файлы обратно в один. Если новый функционал превышает ~150–200 строк, выноси его в отдельный ES-модуль в public/js/.
2. Обратная совместимость config.json: при добавлении новых параметров всегда прописывай дефолтные значения в state.js (ensureFullConfig) и server.js (DEFAULT_CONFIG), чтобы существующий data/config.json пользователя не ломался.
3. Единая перспектива: любые изменения проекции в state.js (project()) должны быть математически согласованы с обратной проекцией в renderer3d.js (draw3DPerspectiveFloor()).
4. Мобильный UX: все новые контролы в Dev-меню должны быть крупными, работать с touch-событиями и соответствовать темно-серой палитре.

