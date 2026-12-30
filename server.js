const http = require('http');
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const ATLAS_DIR = path.join(__dirname, 'atlases');
const PUBLIC_DIR = path.join(__dirname, 'public');

const SAVE_FILE = path.join(DATA_DIR, 'save.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

const DEFAULT_CONFIG = {
    atlasFile: '',
    fps: 10,
    showHitboxes: false,
    entities: {
        player_run: {
            label: 'Игрок: Бег (run)',
            kind: 'player',
            custom: false,
            spawnWeight: 0,
            scale: 1,
            drawW: 80, drawH: 105, drawX: 0, drawY: 0,
            hitW: 45, hitH: 90, hitX: 0, hitY: 0,
            frames: []
        },
        player_jump: {
            label: 'Игрок: Прыжок (jump)',
            kind: 'player',
            custom: false,
            spawnWeight: 0,
            scale: 1,
            drawW: 80, drawH: 105, drawX: 0, drawY: 0,
            hitW: 45, hitH: 85, hitX: 0, hitY: 0,
            frames: []
        },
        player_slide: {
            label: 'Игрок: Подкат (slide)',
            kind: 'player',
            custom: false,
            spawnWeight: 0,
            scale: 1,
            drawW: 90, drawH: 55, drawX: 0, drawY: 0,
            hitW: 50, hitH: 45, hitX: 0, hitY: 0,
            frames: []
        },
        obstacle_block: {
            label: 'Препятствие: Блок',
            kind: 'obstacle',
            custom: false,
            spawnWeight: 40,
            scale: 1,
            drawW: 105, drawH: 75, drawX: 0, drawY: 0,
            hitW: 85, hitH: 55, hitX: 0, hitY: 0,
            frames: []
        },
        obstacle_tall: {
            label: 'Препятствие: Стена',
            kind: 'obstacle',
            custom: false,
            spawnWeight: 30,
            scale: 1,
            drawW: 110, drawH: 145, drawX: 0, drawY: 0,
            hitW: 85, hitH: 140, hitX: 0, hitY: 0,
            frames: []
        },
        obstacle_high: {
            label: 'Препятствие: Балка',
            kind: 'obstacle',
            custom: false,
            spawnWeight: 30,
            scale: 1,
            drawW: 120, drawH: 75, drawX: 0, drawY: 0,
            hitW: 95, hitH: 70, hitX: 0, hitY: 55,
            frames: []
        },
        coin: {
            label: 'Монетка',
            kind: 'coin',
            custom: false,
            spawnWeight: 75,
            scale: 1,
            drawW: 50, drawH: 50, drawX: 0, drawY: 0,
            hitW: 55, hitH: 55, hitX: 0, hitY: 25,
            frames: []
        },
        floor_tile: {
            label: 'Тайл пола (Базовый)',
            kind: 'floor',
            custom: false,
            spawnWeight: 100,
            scale: 1,
            drawW: 140, drawH: 140, drawX: 0, drawY: 0,
            hitW: 0, hitH: 0, hitX: 0, hitY: 0,
            frames: []
        }
    }
};

[DATA_DIR, ATLAS_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});
if (!fs.existsSync(SAVE_FILE)) {
    fs.writeFileSync(SAVE_FILE, JSON.stringify({ highScore: 0, coins: 0, runs: 0 }, null, 2));
}
if (!fs.existsSync(CONFIG_FILE)) {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULT_CONFIG, null, 2));
}

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp'
};

function readBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => resolve(body));
        req.on('error', reject);
    });
}

function sendJson(res, code, obj) {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(obj));
}

function listAtlases() {
    if (!fs.existsSync(ATLAS_DIR)) return [];
    return fs.readdirSync(ATLAS_DIR).filter(f => /\.(png|jpe?g|webp)$/i.test(f));
}

const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const urlPath = req.url.split('?')[0];

    try {
        // Прогресс игрока
        if (urlPath === '/api/save') {
            if (req.method === 'GET') {
                return sendJson(res, 200, JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8')));
            }
            if (req.method === 'POST') {
                const body = await readBody(req);
                fs.writeFileSync(SAVE_FILE, JSON.stringify(JSON.parse(body), null, 2));
                return sendJson(res, 200, { status: 'ok' });
            }
        }

        // Конфигурация объектов
        if (urlPath === '/api/config') {
            if (req.method === 'GET') {
                let raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
                if (!raw.entities) raw = JSON.parse(JSON.stringify(DEFAULT_CONFIG));

                for (const [key, ent] of Object.entries(raw.entities)) {
                    if (typeof ent.scale !== 'number') ent.scale = 1;
                    if (typeof ent.drawX !== 'number') ent.drawX = 0;
                    if (typeof ent.drawY !== 'number') ent.drawY = 0;
                    if (typeof ent.hitX !== 'number') ent.hitX = 0;
                    if (typeof ent.hitY !== 'number') ent.hitY = 0;
                    if (typeof ent.spawnWeight !== 'number') ent.spawnWeight = key === 'floor_tile' ? 100 : 30;
                    if (!ent.kind) {
                        if (key.startsWith('player_')) ent.kind = 'player';
                        else if (key === 'coin') ent.kind = 'coin';
                        else if (key.startsWith('floor')) ent.kind = 'floor';
                        else ent.kind = 'obstacle';
                    }
                    if (typeof ent.custom !== 'boolean') ent.custom = !DEFAULT_CONFIG.entities[key];
                }
                fs.writeFileSync(CONFIG_FILE, JSON.stringify(raw, null, 2));
                return sendJson(res, 200, raw);
            }
            if (req.method === 'POST') {
                const body = await readBody(req);
                fs.writeFileSync(CONFIG_FILE, JSON.stringify(JSON.parse(body), null, 2));
                return sendJson(res, 200, { status: 'ok' });
            }
        }

        // Список загруженных атласов
        if (urlPath === '/api/atlases' && req.method === 'GET') {
            return sendJson(res, 200, { files: listAtlases() });
        }

        // Загрузка атласа
        if (urlPath === '/api/upload-atlas' && req.method === 'POST') {
            const body = await readBody(req);
            const { filename, dataUrl } = JSON.parse(body);
            const matches = dataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
            if (!matches) return sendJson(res, 400, { error: 'Invalid image data' });

            const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
            const safeName = path.basename(filename, path.extname(filename)).replace(/[^a-zA-Z0-9_-]/g, '_') + '.' + ext;
            fs.writeFileSync(path.join(ATLAS_DIR, safeName), Buffer.from(matches[2], 'base64'));
            return sendJson(res, 200, { status: 'ok', filename: safeName, files: listAtlases() });
        }

        // Переименование атласа
        if (urlPath === '/api/rename-atlas' && req.method === 'POST') {
            const { oldName, newName } = JSON.parse(await readBody(req));
            const safeOld = path.basename(oldName);
            const oldExt = path.extname(safeOld);
            const baseNew = path.basename(newName, path.extname(newName)).replace(/[^a-zA-Z0-9_-]/g, '_');
            if (!baseNew) return sendJson(res, 400, { error: 'Некорректное имя' });

            const safeNew = baseNew + oldExt;
            const oldPath = path.join(ATLAS_DIR, safeOld);
            const newPath = path.join(ATLAS_DIR, safeNew);

            if (!fs.existsSync(oldPath)) return sendJson(res, 404, { error: 'Файл не найден' });
            if (fs.existsSync(newPath) && safeOld !== safeNew) {
                return sendJson(res, 400, { error: 'Файл с таким именем уже существует' });
            }

            fs.renameSync(oldPath, newPath);
            return sendJson(res, 200, { status: 'ok', filename: safeNew, files: listAtlases() });
        }

        // Удаление атласа
        if (urlPath === '/api/delete-atlas' && req.method === 'POST') {
            const { filename } = JSON.parse(await readBody(req));
            const safeName = path.basename(filename);
            const targetPath = path.join(ATLAS_DIR, safeName);
            if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
            return sendJson(res, 200, { status: 'ok', files: listAtlases() });
        }

        // Раздача файлов из atlases/
        if (urlPath.startsWith('/atlases/')) {
            const fileName = path.basename(urlPath);
            const filePath = path.join(ATLAS_DIR, fileName);
            if (fs.existsSync(filePath)) {
                const ext = path.extname(filePath).toLowerCase();
                res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
                return res.end(fs.readFileSync(filePath));
            }
        }

        // Раздача статики из public/
        const filePath = path.join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            const ext = path.extname(filePath).toLowerCase();
            res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
            return res.end(fs.readFileSync(filePath));
        }

        res.writeHead(404);
        res.end('Not Found');
    } catch (err) {
        console.error(err);
        sendJson(res, 500, { error: err.message });
    }
});

function startServer(port) {
    server.listen(port, '0.0.0.0', () => {
        console.log(`Сервер запущен: http://localhost:${port}`);
    }).on('error', err => {
        if (err.code === 'EADDRINUSE') startServer(port + 1);
        else console.error(err);
    });
}

startServer(3000);
