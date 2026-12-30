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
            scale: 1,
            drawW: 80, drawH: 105,
            hitW: 45, hitH: 90, hitY: 0,
            frames: []
        },
        player_jump: {
            label: 'Игрок: Прыжок (jump)',
            scale: 1,
            drawW: 80, drawH: 105,
            hitW: 45, hitH: 85, hitY: 0,
            frames: []
        },
        player_slide: {
            label: 'Игрок: Подкат (slide)',
            scale: 1,
            drawW: 90, drawH: 55,
            hitW: 50, hitH: 45, hitY: 0,
            frames: []
        },
        obstacle_block: {
            label: 'Препятствие: Блок (прыжок)',
            scale: 1,
            drawW: 105, drawH: 75,
            hitW: 85, hitH: 55, hitY: 0,
            frames: []
        },
        obstacle_tall: {
            label: 'Препятствие: Стена (обойти)',
            scale: 1,
            drawW: 110, drawH: 145,
            hitW: 85, hitH: 140, hitY: 0,
            frames: []
        },
        obstacle_high: {
            label: 'Препятствие: Балка (подкат)',
            scale: 1,
            drawW: 120, drawH: 75,
            hitW: 95, hitH: 70, hitY: 55,
            frames: []
        },
        coin: {
            label: 'Монетка',
            scale: 1,
            drawW: 50, drawH: 50,
            hitW: 55, hitH: 55, hitY: 25,
            frames: []
        },
        floor_tile: {
            label: 'Тайл пола (3D дорога)',
            scale: 1,
            drawW: 140, drawH: 140,
            hitW: 0, hitH: 0, hitY: 0,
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

const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const urlPath = req.url.split('?')[0];

    try {
        if (urlPath === '/api/save') {
            if (req.method === 'GET') {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(fs.readFileSync(SAVE_FILE, 'utf8'));
            }
            if (req.method === 'POST') {
                const body = await readBody(req);
                fs.writeFileSync(SAVE_FILE, JSON.stringify(JSON.parse(body), null, 2));
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify({ status: 'ok' }));
            }
        }

        if (urlPath === '/api/config') {
            if (req.method === 'GET') {
                let raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
                if (!raw.entities) {
                    const migrated = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
                    migrated.atlasFile = raw.atlasFile || '';
                    migrated.fps = raw.fps || 10;
                    raw = migrated;
                }
                // Добавляем поле scale если его еще нет у старых объектов
                for (const ent of Object.values(raw.entities)) {
                    if (typeof ent.scale !== 'number') ent.scale = 1;
                }
                fs.writeFileSync(CONFIG_FILE, JSON.stringify(raw, null, 2));
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify(raw));
            }
            if (req.method === 'POST') {
                const body = await readBody(req);
                fs.writeFileSync(CONFIG_FILE, JSON.stringify(JSON.parse(body), null, 2));
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify({ status: 'ok' }));
            }
        }

        if (urlPath === '/api/upload-atlas' && req.method === 'POST') {
            const body = await readBody(req);
            const { filename, dataUrl } = JSON.parse(body);
            const matches = dataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
            if (!matches) {
                res.writeHead(400);
                return res.end(JSON.stringify({ error: 'Invalid image data' }));
            }
            const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
            const safeName = path.basename(filename, path.extname(filename)).replace(/[^a-zA-Z0-9_-]/g, '_') + '.' + ext;
            fs.writeFileSync(path.join(ATLAS_DIR, safeName), Buffer.from(matches[2], 'base64'));

            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ status: 'ok', filename: safeName }));
        }

        if (urlPath.startsWith('/atlases/')) {
            const fileName = path.basename(urlPath);
            const filePath = path.join(ATLAS_DIR, fileName);
            if (fs.existsSync(filePath)) {
                const ext = path.extname(filePath).toLowerCase();
                res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
                return res.end(fs.readFileSync(filePath));
            }
        }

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
        res.writeHead(500);
        res.end(JSON.stringify({ error: err.message }));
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
