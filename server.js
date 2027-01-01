import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { buildDefaultConfig } from "./public/js/schema.js";
import { buildDefaultTexts, ensureFullTexts } from "./public/js/texts.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const ATLAS_DIR = path.join(__dirname, 'atlases');
const FONT_DIR = path.join(__dirname, 'fonts');
const PUBLIC_DIR = path.join(__dirname, 'public');
const THREE_DIR = path.join(__dirname, 'node_modules', 'three', 'build');

const SAVE_FILE = path.join(DATA_DIR, 'save.json');
const TEXTS_FILE = path.join(DATA_DIR, 'texts.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const DEFAULT_CONFIG_FILE = path.join(DATA_DIR, 'default_config.json');

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2'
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

function getRequestPort(req) {
    const host = String(req.headers.host || '');
    const m = host.match(/:(\d+)$/);
    if (m) return Number(m[1]);
    return 80;
}

function isDevPortAllowed(req, cfg) {
    const devPort = Number(cfg?.spawn?.devPort ?? 3000);
    if (!Number.isFinite(devPort) || devPort <= 0) return true;
    return getRequestPort(req) === devPort;
}

function listFonts() {
    if (!fs.existsSync(FONT_DIR)) return [];
    return fs.readdirSync(FONT_DIR).filter(f => /\.(ttf|otf|woff2?)$/i.test(f));
}

function listAtlases() {
    if (!fs.existsSync(ATLAS_DIR)) return [];
    return fs.readdirSync(ATLAS_DIR).filter(f => /\.(png|jpe?g|webp)$/i.test(f));
}

async function boot() {
    const DEFAULT_CONFIG = buildDefaultConfig();

    [DATA_DIR, ATLAS_DIR, FONT_DIR].forEach(dir => {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    });
    if (!fs.existsSync(TEXTS_FILE)) {
        fs.writeFileSync(TEXTS_FILE, JSON.stringify(buildDefaultTexts(), null, 2));
    }
    if (!fs.existsSync(SAVE_FILE)) {
        fs.writeFileSync(SAVE_FILE, JSON.stringify({ highScore: 0, coins: 0, runs: 0, hp: 0 }, null, 2));
    }
    if (!fs.existsSync(CONFIG_FILE)) {
        const initCfg = fs.existsSync(DEFAULT_CONFIG_FILE) ? JSON.parse(fs.readFileSync(DEFAULT_CONFIG_FILE, 'utf8')) : DEFAULT_CONFIG;
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(initCfg, null, 2));
    }

    const server = http.createServer(async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        const urlPath = req.url.split('?')[0];

        try {
            if (urlPath.startsWith("/vendor/")) {
                const filePath = path.join(__dirname, "node_modules", "three", "build", path.basename(urlPath));
                if (fs.existsSync(filePath)) {
                    res.writeHead(200, { "Content-Type": MIME_TYPES[".js"] });
                    return res.end(fs.readFileSync(filePath));
                }
            }

            
            if (urlPath === '/api/texts') {
                if (req.method === 'GET') {
                    const rawTexts = fs.existsSync(TEXTS_FILE) ? JSON.parse(fs.readFileSync(TEXTS_FILE, 'utf8')) : {};
                    const merged = ensureFullTexts(rawTexts);
                    fs.writeFileSync(TEXTS_FILE, JSON.stringify(merged, null, 2));
                    return sendJson(res, 200, merged);
                }
                if (req.method === 'POST') {
                    const merged = ensureFullTexts(JSON.parse(await readBody(req)));
                    fs.writeFileSync(TEXTS_FILE, JSON.stringify(merged, null, 2));
                    return sendJson(res, 200, { status: 'ok' });
                }
            }

            if (urlPath === '/api/save') {
                const currentCfg = fs.existsSync(CONFIG_FILE) ? JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) : DEFAULT_CONFIG;
                if (!isDevPortAllowed(req, currentCfg)) {
                    if (req.method === 'GET') return sendJson(res, 200, { highScore: 0, coins: 0, runs: 0, hp: 0 });
                    return sendJson(res, 403, { error: 'Серверный сейв доступен только на devPort' });
                }
                if (req.method === 'GET') {
                    const rawSave = JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8'));
                    return sendJson(res, 200, { highScore: 0, coins: 0, runs: 0, hp: 0, ...rawSave });
                }
                if (req.method === 'POST') {
                    fs.writeFileSync(SAVE_FILE, JSON.stringify(JSON.parse(await readBody(req)), null, 2));
                    return sendJson(res, 200, { status: 'ok' });
                }
            }

            
            if (urlPath === '/api/default-config' && req.method === 'GET') {
                const target = fs.existsSync(DEFAULT_CONFIG_FILE) ? DEFAULT_CONFIG_FILE : CONFIG_FILE;
                return sendJson(res, 200, JSON.parse(fs.readFileSync(target, 'utf8')));
            }

            if (urlPath === '/api/set-default-config' && req.method === 'POST') {
                fs.writeFileSync(DEFAULT_CONFIG_FILE, JSON.stringify(JSON.parse(await readBody(req)), null, 2));
                return sendJson(res, 200, { status: 'ok' });
            }

            if (urlPath === '/api/config') {
                if (req.method === 'GET') {
                    let raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
                    if (!raw.entities) raw = buildDefaultConfig();
                    raw.world = { ...DEFAULT_CONFIG.world, ...(raw.world || {}) };
                    raw.physics = { ...DEFAULT_CONFIG.physics, ...(raw.physics || {}) };
                    raw.spawn = { ...DEFAULT_CONFIG.spawn, ...(raw.spawn || {}) };
                    raw.combat = { ...DEFAULT_CONFIG.combat, ...(raw.combat || {}) };
                    if (!raw.attackPatterns || typeof raw.attackPatterns !== 'object') raw.attackPatterns = DEFAULT_CONFIG.attackPatterns;
                    for (const [k, defEnt] of Object.entries(DEFAULT_CONFIG.entities)) {
                        if (!raw.entities[k]) raw.entities[k] = defEnt;
                    }
                    fs.writeFileSync(CONFIG_FILE, JSON.stringify(raw, null, 2));
                    return sendJson(res, 200, { ...raw, _devMenuAllowed: isDevPortAllowed(req, raw) });
                }
                if (req.method === 'POST') {
                    const currentCfg = fs.existsSync(CONFIG_FILE) ? JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) : DEFAULT_CONFIG;
                    if (!isDevPortAllowed(req, currentCfg)) return sendJson(res, 403, { error: 'Dev-меню отключено на этом порту' });
                    const nextCfg = JSON.parse(await readBody(req));
                    delete nextCfg._devMenuAllowed;
                    fs.writeFileSync(CONFIG_FILE, JSON.stringify(nextCfg, null, 2));
                    return sendJson(res, 200, { status: 'ok' });
                }
            }

            
            if (urlPath === '/api/fonts' && req.method === 'GET') {
                return sendJson(res, 200, { files: listFonts() });
            }

            if (urlPath === '/api/upload-font' && req.method === 'POST') {
                const { filename, dataUrl } = JSON.parse(await readBody(req));
                const b64Idx = String(dataUrl || '').indexOf('base64,');
                if (b64Idx === -1) return sendJson(res, 400, { error: 'Некорректный файл шрифта' });
                const ext = path.extname(filename || '').toLowerCase();
                if (!/\.(ttf|otf|woff2?)$/.test(ext)) return sendJson(res, 400, { error: 'Поддерживаются только TTF, OTF, WOFF, WOFF2' });
                const safeName = path.basename(filename, ext).replace(/[^a-zA-Z0-9_-]/g, '_') + ext;
                fs.writeFileSync(path.join(FONT_DIR, safeName), Buffer.from(dataUrl.slice(b64Idx + 7), 'base64'));
                return sendJson(res, 200, { status: 'ok', filename: safeName, files: listFonts() });
            }

            if (urlPath === '/api/rename-font' && req.method === 'POST') {
                const { oldName, newName } = JSON.parse(await readBody(req));
                const safeOld = path.basename(oldName);
                const oldExt = path.extname(safeOld);
                const baseNew = path.basename(newName, path.extname(newName)).replace(/[^a-zA-Z0-9_-]/g, '_');
                if (!baseNew) return sendJson(res, 400, { error: 'Некорректное имя' });
                const safeNew = baseNew + oldExt;
                const oldPath = path.join(FONT_DIR, safeOld);
                const newPath = path.join(FONT_DIR, safeNew);
                if (!fs.existsSync(oldPath)) return sendJson(res, 404, { error: 'Файл не найден' });
                if (fs.existsSync(newPath) && safeOld !== safeNew) return sendJson(res, 400, { error: 'Имя занято' });
                fs.renameSync(oldPath, newPath);
                return sendJson(res, 200, { status: 'ok', filename: safeNew, files: listFonts() });
            }

            if (urlPath === '/api/delete-font' && req.method === 'POST') {
                const { filename } = JSON.parse(await readBody(req));
                const targetPath = path.join(FONT_DIR, path.basename(filename));
                if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
                return sendJson(res, 200, { status: 'ok', files: listFonts() });
            }

            if (urlPath.startsWith('/fonts/')) {
                const filePath = path.join(FONT_DIR, path.basename(urlPath));
                if (fs.existsSync(filePath)) {
                    const ext = path.extname(filePath).toLowerCase();
                    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
                    return res.end(fs.readFileSync(filePath));
                }
            }

            if (urlPath === '/api/atlases' && req.method === 'GET') {
                return sendJson(res, 200, { files: listAtlases() });
            }

            if (urlPath === '/api/upload-atlas' && req.method === 'POST') {
                const { filename, dataUrl } = JSON.parse(await readBody(req));
                const matches = dataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
                if (!matches) return sendJson(res, 400, { error: 'Invalid image data' });

                const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
                const safeName = path.basename(filename, path.extname(filename)).replace(/[^a-zA-Z0-9_-]/g, '_') + '.' + ext;
                fs.writeFileSync(path.join(ATLAS_DIR, safeName), Buffer.from(matches[2], 'base64'));
                return sendJson(res, 200, { status: 'ok', filename: safeName, files: listAtlases() });
            }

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
                if (fs.existsSync(newPath) && safeOld !== safeNew) return sendJson(res, 400, { error: 'Имя занято' });

                fs.renameSync(oldPath, newPath);
                return sendJson(res, 200, { status: 'ok', filename: safeNew, files: listAtlases() });
            }

            if (urlPath === '/api/delete-atlas' && req.method === 'POST') {
                const { filename } = JSON.parse(await readBody(req));
                const targetPath = path.join(ATLAS_DIR, path.basename(filename));
                if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
                return sendJson(res, 200, { status: 'ok', files: listAtlases() });
            }

            if (urlPath.startsWith('/atlases/')) {
                const filePath = path.join(ATLAS_DIR, path.basename(urlPath));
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
            sendJson(res, 500, { error: err.message });
        }
    });

    function startServer(port) {
        server.listen(port, '0.0.0.0', () => {
            console.log(`Сервер запущен: http://localhost:${port}`);
        }).on('error', err => {
            if (err.code === 'EADDRUSE') startServer(port + 1);
            else console.error(err);
        });
    }

    const cliPort = Number(process.argv[2] || process.env.PORT);
    startServer(Number.isFinite(cliPort) && cliPort > 0 ? cliPort : 3000);
}

boot();
