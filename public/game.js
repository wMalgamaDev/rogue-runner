const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI элементы
const scoreEl = document.getElementById('score');
const highScoreEl = document.getElementById('highscore');
const coinsEl = document.getElementById('coins');
const overlay = document.getElementById('overlay');
const titleEl = document.getElementById('title');
const statsEl = document.getElementById('stats');
const startBtn = document.getElementById('startBtn');

// Dev UI элементы
const devModal = document.getElementById('devModal');
const openDevBtn = document.getElementById('openDevBtn');
const closeDevBtn = document.getElementById('closeDevBtn');
const saveDevBtn = document.getElementById('saveDevBtn');
const entitySelect = document.getElementById('entitySelect');
const atlasInput = document.getElementById('atlasInput');
const atlasCanvas = document.getElementById('atlasCanvas');
const aCtx = atlasCanvas.getContext('2d');
const previewCanvas = document.getElementById('entityPreviewCanvas');
const prCtx = previewCanvas.getContext('2d');
const framesListEl = document.getElementById('framesList');
const finalSizeHint = document.getElementById('finalSizeHint');

const ProjectStorage = {
    async loadSave() {
        const res = await fetch('/api/save');
        return res.json();
    },
    async writeSave(data) {
        await fetch('/api/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
    },
    async loadConfig() {
        const res = await fetch('/api/config');
        return res.json();
    },
    async writeConfig(cfg) {
        await fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cfg)
        });
    },
    async uploadAtlas(filename, dataUrl) {
        const res = await fetch('/api/upload-atlas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename, dataUrl })
        });
        return res.json();
    }
};

let saveData = { highScore: 0, coins: 0, runs: 0 };
let gameConfig = null;
let atlasImage = null;
let atlasLoaded = false;

// Состояние Dev-редактора
let selectedEntityKey = 'player_run';
let selectedFrameIndex = 0;
let atlasZoom = 2;
let isSelectingRect = false;
let selStart = { x: 0, y: 0 };
let selCurrent = { x: 0, y: 0 };

// Буферы для честного 3D Mode-7 рендера пола в перспективе
const floorSrcCanvas = document.createElement('canvas');
const floorSrcCtx = floorSrcCanvas.getContext('2d', { willReadFrequently: true });
let cachedFloorFrameKey = '';
let cachedFloorPixels = null;
let cachedFloorW = 0;
let cachedFloorH = 0;

const floorRenderCanvas = document.createElement('canvas');
const floorRenderCtx = floorRenderCanvas.getContext('2d');
let floorRenderImgData = null;

function loadAtlasImage(filename) {
    if (!filename) {
        atlasLoaded = false;
        atlasImage = null;
        cachedFloorFrameKey = '';
        drawAtlasEditor();
        return;
    }
    const img = new Image();
    img.onload = () => {
        atlasImage = img;
        atlasLoaded = true;
        cachedFloorFrameKey = '';
        document.getElementById('atlasSizeLabel').textContent = `${img.width}x${img.height} px`;
        drawAtlasEditor();
        drawEntityPreview();
    };
    img.onerror = () => {
        atlasLoaded = false;
        atlasImage = null;
        cachedFloorFrameKey = '';
        drawAtlasEditor();
    };
    img.src = `/atlases/${filename}?t=${Date.now()}`;
}

Promise.all([ProjectStorage.loadSave(), ProjectStorage.loadConfig()]).then(([sData, cfg]) => {
    saveData = sData;
    gameConfig = cfg;
    highScoreEl.textContent = saveData.highScore;
    coinsEl.textContent = saveData.coins;
    populateEntitySelect();
    loadAtlasImage(gameConfig.atlasFile);
});

// --- РЕДАКТОР ОБЪЕКТОВ (DEV MENU) ---
function populateEntitySelect() {
    entitySelect.innerHTML = '';
    for (const [key, ent] of Object.entries(gameConfig.entities)) {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = ent.label || key;
        entitySelect.appendChild(opt);
    }
    entitySelect.value = selectedEntityKey;
    loadEntityIntoForm();
}

function updateFinalSizeHint(ent) {
    const sc = ent.scale || 1;
    const fw = Math.round(ent.drawW * sc);
    const fh = Math.round(ent.drawH * sc);
    const hw = Math.round(ent.hitW * sc);
    const hh = Math.round(ent.hitH * sc);
    finalSizeHint.textContent = `Итоговый размер: Спрайт ${fw}×${fh} px | Хитбокс ${hw}×${hh} px`;
}

function loadEntityIntoForm() {
    const ent = gameConfig.entities[selectedEntityKey];
    if (!ent) return;
    if (typeof ent.scale !== 'number') ent.scale = 1;

    document.getElementById('cfgShowHitboxes').checked = !!gameConfig.showHitboxes;
    document.getElementById('cfgFps').value = gameConfig.fps || 10;

    document.getElementById('entScale').value = ent.scale;
    document.getElementById('entDrawW').value = ent.drawW;
    document.getElementById('entDrawH').value = ent.drawH;
    document.getElementById('entHitW').value = ent.hitW;
    document.getElementById('entHitH').value = ent.hitH;
    document.getElementById('entHitY').value = ent.hitY;

    if (selectedFrameIndex >= ent.frames.length) {
        selectedFrameIndex = Math.max(0, ent.frames.length - 1);
    }

    updateFinalSizeHint(ent);
    renderFramesList();
    drawAtlasEditor();
    drawEntityPreview();
}

function renderFramesList() {
    const ent = gameConfig.entities[selectedEntityKey];
    framesListEl.innerHTML = '';

    if (ent.frames.length === 0) {
        framesListEl.innerHTML = '<p class="hint">Кадров нет (используется цветной фоллбэк). Нажми "+ Добавить кадр".</p>';
        return;
    }

    ent.frames.forEach((fr, idx) => {
        const div = document.createElement('div');
        div.className = 'frame-item' + (idx === selectedFrameIndex ? ' active-frame' : '');
        div.innerHTML = `
            <div class="frame-top">
                <strong style="font-size: 12px; color: ${idx === selectedFrameIndex ? '#00ffcc' : '#fff'};">
                    Кадр #${idx} ${idx === selectedFrameIndex ? '(Выбран для выделения)' : ''}
                </strong>
                <div style="display: flex; gap: 4px;">
                    <button class="small-btn select-fr-btn" data-idx="${idx}">Выбрать</button>
                    <button class="small-btn danger-btn del-fr-btn" data-idx="${idx}">✕</button>
                </div>
            </div>
            <div class="frame-coords">
                <div class="field"><span>X (px)</span><input type="number" data-idx="${idx}" data-prop="x" value="${fr.x}"></div>
                <div class="field"><span>Y (px)</span><input type="number" data-idx="${idx}" data-prop="y" value="${fr.y}"></div>
                <div class="field"><span>W (px)</span><input type="number" data-idx="${idx}" data-prop="w" value="${fr.w}"></div>
                <div class="field"><span>H (px)</span><input type="number" data-idx="${idx}" data-prop="h" value="${fr.h}"></div>
            </div>
        `;
        framesListEl.appendChild(div);
    });

    framesListEl.querySelectorAll('.select-fr-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedFrameIndex = parseInt(btn.dataset.idx, 10);
            renderFramesList();
            drawAtlasEditor();
            drawEntityPreview();
        });
    });

    framesListEl.querySelectorAll('.del-fr-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx, 10);
            ent.frames.splice(idx, 1);
            if (selectedFrameIndex >= ent.frames.length) {
                selectedFrameIndex = Math.max(0, ent.frames.length - 1);
            }
            cachedFloorFrameKey = '';
            renderFramesList();
            drawAtlasEditor();
            drawEntityPreview();
        });
    });

    framesListEl.querySelectorAll('input[type="number"]').forEach(inp => {
        inp.addEventListener('input', () => {
            const idx = parseInt(inp.dataset.idx, 10);
            const prop = inp.dataset.prop;
            ent.frames[idx][prop] = Math.max(0, parseInt(inp.value, 10) || 0);
            cachedFloorFrameKey = '';
            drawAtlasEditor();
            drawEntityPreview();
        });
    });
}

function getAtlasCoordsFromEvent(e) {
    const rect = atlasCanvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const rawX = (clientX - rect.left) / atlasZoom;
    const rawY = (clientY - rect.top) / atlasZoom;

    const maxW = atlasLoaded ? atlasImage.width : 256;
    const maxH = atlasLoaded ? atlasImage.height : 256;

    return {
        x: Math.max(0, Math.min(maxW, Math.round(rawX))),
        y: Math.max(0, Math.min(maxH, Math.round(rawY)))
    };
}

function startRectSelection(e) {
    e.preventDefault();
    const ent = gameConfig.entities[selectedEntityKey];
    if (ent.frames.length === 0) {
        ent.frames.push({ x: 0, y: 0, w: 16, h: 16 });
        selectedFrameIndex = 0;
    }
    isSelectingRect = true;
    selStart = getAtlasCoordsFromEvent(e);
    selCurrent = { ...selStart };
    drawAtlasEditor();
}

function moveRectSelection(e) {
    if (!isSelectingRect) return;
    e.preventDefault();
    selCurrent = getAtlasCoordsFromEvent(e);

    const x = Math.min(selStart.x, selCurrent.x);
    const y = Math.min(selStart.y, selCurrent.y);
    const w = Math.max(1, Math.abs(selCurrent.x - selStart.x));
    const h = Math.max(1, Math.abs(selCurrent.y - selStart.y));

    const ent = gameConfig.entities[selectedEntityKey];
    if (ent.frames[selectedFrameIndex]) {
        ent.frames[selectedFrameIndex] = { x, y, w, h };
    }
    drawAtlasEditor();
}

function endRectSelection() {
    if (!isSelectingRect) return;
    isSelectingRect = false;
    cachedFloorFrameKey = '';
    renderFramesList();
    drawAtlasEditor();
    drawEntityPreview();
}

atlasCanvas.addEventListener('mousedown', startRectSelection);
window.addEventListener('mousemove', moveRectSelection);
window.addEventListener('mouseup', endRectSelection);

atlasCanvas.addEventListener('touchstart', startRectSelection, { passive: false });
atlasCanvas.addEventListener('touchmove', moveRectSelection, { passive: false });
atlasCanvas.addEventListener('touchend', endRectSelection);

function drawAtlasEditor() {
    const w = atlasLoaded ? atlasImage.width : 256;
    const h = atlasLoaded ? atlasImage.height : 256;
    atlasCanvas.width = w * atlasZoom;
    atlasCanvas.height = h * atlasZoom;

    aCtx.imageSmoothingEnabled = false;
    aCtx.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height);

    aCtx.fillStyle = '#141824';
    aCtx.fillRect(0, 0, atlasCanvas.width, atlasCanvas.height);

    if (atlasLoaded && atlasImage) {
        aCtx.drawImage(atlasImage, 0, 0, atlasCanvas.width, atlasCanvas.height);
    } else {
        aCtx.fillStyle = '#556080';
        aCtx.font = '12px monospace';
        aCtx.fillText('Загрузите атлас выше', 20, 40);
    }

    const ent = gameConfig?.entities[selectedEntityKey];
    if (ent) {
        ent.frames.forEach((fr, idx) => {
            const isSelected = idx === selectedFrameIndex;
            aCtx.strokeStyle = isSelected ? '#00ffcc' : 'rgba(255, 200, 0, 0.75)';
            aCtx.lineWidth = isSelected ? 2 : 1;
            aCtx.strokeRect(fr.x * atlasZoom, fr.y * atlasZoom, fr.w * atlasZoom, fr.h * atlasZoom);

            aCtx.fillStyle = isSelected ? '#00ffcc' : '#ffc800';
            aCtx.font = 'bold 11px monospace';
            aCtx.fillText(`#${idx} (${fr.w}x${fr.h})`, fr.x * atlasZoom + 2, Math.max(11, fr.y * atlasZoom - 3));
        });
    }
}

function drawEntityPreview() {
    const ent = gameConfig?.entities[selectedEntityKey];
    if (!ent) return;

    const cw = previewCanvas.width;
    const ch = previewCanvas.height;
    prCtx.imageSmoothingEnabled = false;
    prCtx.clearRect(0, 0, cw, ch);

    const sc = ent.scale || 1;
    const scaledDrawW = ent.drawW * sc;
    const scaledDrawH = ent.drawH * sc;
    const scaledHitW = ent.hitW * sc;
    const scaledHitH = ent.hitH * sc;
    const scaledHitY = ent.hitY * sc;

    const viewScale = Math.min(0.85, (ch - 35) / Math.max(150, scaledDrawH + scaledHitY, scaledHitH + scaledHitY));
    const floorY = ch - 22;

    const lanePreviewW = 140 * viewScale;
    prCtx.fillStyle = '#181e30';
    prCtx.fillRect(cw / 2 - lanePreviewW / 2, floorY, lanePreviewW, 14);
    prCtx.strokeStyle = '#00ffcc';
    prCtx.lineWidth = 1;
    prCtx.strokeRect(cw / 2 - lanePreviewW / 2, floorY, lanePreviewW, 14);

    const dw = scaledDrawW * viewScale;
    const dh = scaledDrawH * viewScale;
    const dx = cw / 2 - dw / 2;
    const dy = floorY - scaledHitY * viewScale - dh;

    const fr = ent.frames[selectedFrameIndex];
    if (atlasLoaded && fr && fr.w > 0 && fr.h > 0) {
        prCtx.drawImage(atlasImage, fr.x, fr.y, fr.w, fr.h, dx, dy, dw, dh);
    } else {
        prCtx.fillStyle = 'rgba(0, 255, 204, 0.25)';
        prCtx.fillRect(dx, dy, dw, dh);
    }
    prCtx.strokeStyle = '#00ffcc';
    prCtx.lineWidth = 1.5;
    prCtx.strokeRect(dx, dy, dw, dh);

    if (scaledHitW > 0 && scaledHitH > 0) {
        const hw = scaledHitW * viewScale;
        const hh = scaledHitH * viewScale;
        const hx = cw / 2 - hw / 2;
        const hy = floorY - scaledHitY * viewScale - hh;

        prCtx.fillStyle = 'rgba(255, 42, 85, 0.3)';
        prCtx.fillRect(hx, hy, hw, hh);
        prCtx.strokeStyle = '#ff2a55';
        prCtx.lineWidth = 2;
        prCtx.strokeRect(hx, hy, hw, hh);
    }
}

openDevBtn.addEventListener('click', () => {
    isPlaying = false;
    loadEntityIntoForm();
    devModal.classList.remove('hidden');
});

closeDevBtn.addEventListener('click', () => {
    devModal.classList.add('hidden');
});

entitySelect.addEventListener('change', () => {
    selectedEntityKey = entitySelect.value;
    selectedFrameIndex = 0;
    loadEntityIntoForm();
});

document.getElementById('syncSizeFromFrameBtn').addEventListener('click', () => {
    const ent = gameConfig.entities[selectedEntityKey];
    const fr = ent.frames[selectedFrameIndex];
    if (!fr) return;
    ent.drawW = fr.w;
    ent.drawH = fr.h;
    ent.hitW = Math.round(fr.w * 0.75);
    ent.hitH = Math.round(fr.h * 0.85);
    loadEntityIntoForm();
});

['entScale', 'entDrawW', 'entDrawH', 'entHitW', 'entHitH', 'entHitY'].forEach(id => {
    document.getElementById(id).addEventListener('input', () => {
        const ent = gameConfig.entities[selectedEntityKey];
        ent.scale = Math.max(0.1, parseFloat(document.getElementById('entScale').value) || 1);
        ent.drawW = Math.max(1, parseInt(document.getElementById('entDrawW').value, 10) || 1);
        ent.drawH = Math.max(1, parseInt(document.getElementById('entDrawH').value, 10) || 1);
        ent.hitW = Math.max(0, parseInt(document.getElementById('entHitW').value, 10) || 0);
        ent.hitH = Math.max(0, parseInt(document.getElementById('entHitH').value, 10) || 0);
        ent.hitY = parseInt(document.getElementById('entHitY').value, 10) || 0;
        updateFinalSizeHint(ent);
        drawEntityPreview();
    });
});

document.getElementById('addFrameBtn').addEventListener('click', () => {
    const ent = gameConfig.entities[selectedEntityKey];
    const last = ent.frames[ent.frames.length - 1];
    ent.frames.push(last ? { ...last, x: last.x + last.w } : { x: 0, y: 0, w: 16, h: 16 });
    selectedFrameIndex = ent.frames.length - 1;
    cachedFloorFrameKey = '';
    renderFramesList();
    drawAtlasEditor();
    drawEntityPreview();
});

document.getElementById('zoomInBtn').addEventListener('click', () => {
    atlasZoom = Math.min(8, atlasZoom + 1);
    document.getElementById('zoomLabel').textContent = atlasZoom + 'x';
    drawAtlasEditor();
});

document.getElementById('zoomOutBtn').addEventListener('click', () => {
    atlasZoom = Math.max(1, atlasZoom - 1);
    document.getElementById('zoomLabel').textContent = atlasZoom + 'x';
    drawAtlasEditor();
});

atlasInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
        const res = await ProjectStorage.uploadAtlas(file.name, reader.result);
        if (res.filename) {
            gameConfig.atlasFile = res.filename;
            loadAtlasImage(res.filename);
        }
    };
    reader.readAsDataURL(file);
});

saveDevBtn.addEventListener('click', async () => {
    gameConfig.fps = Math.max(1, parseInt(document.getElementById('cfgFps').value, 10) || 10);
    gameConfig.showHitboxes = document.getElementById('cfgShowHitboxes').checked;
    cachedFloorFrameKey = '';

    await ProjectStorage.writeConfig(gameConfig);
    saveDevBtn.textContent = '✅ Сохранено в data/config.json!';
    setTimeout(() => { saveDevBtn.textContent = '💾 Сохранить в config.json'; }, 1500);
});

// --- ИГРОВОЙ ДВИЖОК 2.5D ---
let width, height, horizonY;
const FOV = 320;
const LANE_WIDTH = 140;
const TILE_DEPTH = 140;
const MAX_Z = 2100;

let isPlaying = false;
let score = 0;
let sessionCoins = 0;
let speed = 15;
let objects = [];
let spawnTimer = 0;
let worldDistance = 0;
let animTime = 0;

const player = {
    lane: 0,
    x: 0,
    y: 0,
    vy: 0,
    z: 180,
    isJumping: false,
    slideTimer: 0
};

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    horizonY = Math.floor(height * 0.36);
    ctx.imageSmoothingEnabled = false;

    // Буфер рендера пола в оптимальном пиксельном разрешении (быстро на мобильных и четкие пиксели)
    const bufW = Math.min(360, Math.max(200, Math.floor(width * 0.45)));
    const bufH = Math.max(100, Math.floor((height - horizonY) * (bufW / width)));
    floorRenderCanvas.width = bufW;
    floorRenderCanvas.height = bufH;
    floorRenderImgData = floorRenderCtx.createImageData(bufW, bufH);
}
window.addEventListener('resize', resize);
resize();

// Единая функция проекции для 3D-пола и 2D-спрайтов (идеальное совпадение перспективы)
function project(x, y, z) {
    const scale = FOV / (FOV + z);
    const screenX = width / 2 + x * scale;
    const screenY = horizonY + (height * 0.56 - y) * scale;
    return { x: screenX, y: screenY, scale };
}

function startGame() {
    isPlaying = true;
    score = 0;
    sessionCoins = 0;
    speed = 15;
    worldDistance = 0;
    objects = [];
    player.lane = 0;
    player.x = 0;
    player.y = 0;
    player.vy = 0;
    player.isJumping = false;
    player.slideTimer = 0;
    overlay.classList.add('hidden');
    requestAnimationFrame(loop);
}

async function gameOver() {
    isPlaying = false;
    const finalScore = Math.floor(score);
    saveData.runs += 1;
    saveData.coins += sessionCoins;
    if (finalScore > saveData.highScore) saveData.highScore = finalScore;

    highScoreEl.textContent = saveData.highScore;
    coinsEl.textContent = saveData.coins;
    await ProjectStorage.writeSave(saveData);

    titleEl.textContent = 'ИГРА ОКОНЧЕНА';
    statsEl.textContent = `Счет: ${finalScore} | Монеты: ${sessionCoins} | Забегов: ${saveData.runs}`;
    startBtn.textContent = 'ЕЩЕ РАЗ';
    overlay.classList.remove('hidden');
}

function spawnRow() {
    const lanes = [-1, 0, 1].sort(() => Math.random() - 0.5);
    const obstacleCount = Math.random() < 0.45 ? 2 : 1;

    for (let i = 0; i < obstacleCount; i++) {
        const r = Math.random();
        let entityKey = 'obstacle_block';
        if (r < 0.3) entityKey = 'obstacle_high';
        else if (r < 0.55) entityKey = 'obstacle_tall';

        objects.push({ kind: 'obstacle', entityKey, lane: lanes[i], z: MAX_Z });
    }

    if (Math.random() < 0.75) {
        objects.push({ kind: 'coin', entityKey: 'coin', lane: lanes[obstacleCount], z: MAX_Z });
    }
}

// Управление свайпами и клавиатурой
let touchStartX = 0, touchStartY = 0;
window.addEventListener('touchstart', e => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
}, { passive: true });

window.addEventListener('touchend', e => {
    if (!isPlaying) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) < 25 && Math.abs(dy) < 25) return;

    if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0 && player.lane < 1) player.lane++;
        if (dx < 0 && player.lane > -1) player.lane--;
    } else {
        if (dy < 0) jump();
        if (dy > 0) slide();
    }
});

window.addEventListener('keydown', e => {
    if (!isPlaying) return;
    if (e.key === 'ArrowLeft' && player.lane > -1) player.lane--;
    if (e.key === 'ArrowRight' && player.lane < 1) player.lane++;
    if (e.key === 'ArrowUp' || e.key === ' ') jump();
    if (e.key === 'ArrowDown') slide();
});

function jump() {
    if (!player.isJumping) {
        player.vy = 22;
        player.isJumping = true;
        player.slideTimer = 0;
    }
}

function slide() {
    if (player.isJumping) player.vy = -26;
    player.slideTimer = 35;
}

function getPlayerStateKey() {
    if (player.isJumping) return 'player_jump';
    if (player.slideTimer > 0) return 'player_slide';
    return 'player_run';
}

function checkCollision(pX, pY, pEnt, oX, oEnt) {
    const pScale = pEnt.scale || 1;
    const oScale = oEnt.scale || 1;

    const pLeft = pX - (pEnt.hitW * pScale) / 2;
    const pRight = pX + (pEnt.hitW * pScale) / 2;
    const pBottom = pY + pEnt.hitY * pScale;
    const pTop = pBottom + pEnt.hitH * pScale;

    const oLeft = oX - (oEnt.hitW * oScale) / 2;
    const oRight = oX + (oEnt.hitW * oScale) / 2;
    const oBottom = oEnt.hitY * oScale;
    const oTop = oBottom + oEnt.hitH * oScale;

    const overlapX = pLeft < oRight && pRight > oLeft;
    const overlapY = pBottom < oTop && pTop > oBottom;
    return overlapX && overlapY;
}

function drawConfiguredBillboard(entityKey, worldX, baseWorldY, worldZ, fallbackColor, label) {
    const ent = gameConfig.entities[entityKey];
    if (!ent) return;

    const entScale = ent.scale || 1;
    const totalY = baseWorldY + ent.hitY * entScale;
    const pos = project(worldX, totalY, worldZ);

    const drawW = ent.drawW * entScale * pos.scale;
    const drawH = ent.drawH * entScale * pos.scale;
    const drawX = pos.x - drawW / 2;
    const drawY = pos.y - drawH;

    let drewSprite = false;
    if (atlasLoaded && ent.frames && ent.frames.length > 0) {
        const fr = ent.frames[Math.floor(animTime * gameConfig.fps) % ent.frames.length];
        if (fr && fr.w > 0 && fr.h > 0) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(atlasImage, fr.x, fr.y, fr.w, fr.h, drawX, drawY, drawW, drawH);
            drewSprite = true;
        }
    }

    if (!drewSprite) {
        ctx.fillStyle = fallbackColor;
        ctx.fillRect(drawX, drawY, drawW, drawH);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, 2 * pos.scale);
        ctx.strokeRect(drawX, drawY, drawW, drawH);
        if (label && drawW > 18) {
            ctx.fillStyle = '#000';
            ctx.font = `bold ${Math.max(8, Math.floor(11 * pos.scale))}px monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(label, pos.x, drawY + drawH / 2 + 4 * pos.scale);
        }
    }

    if (gameConfig.showHitboxes && ent.hitW > 0 && ent.hitH > 0) {
        const hw = ent.hitW * entScale * pos.scale;
        const hh = ent.hitH * entScale * pos.scale;
        const hx = pos.x - hw / 2;
        const hy = pos.y - hh;
        ctx.strokeStyle = '#ff2a55';
        ctx.lineWidth = 2;
        ctx.strokeRect(hx, hy, hw, hh);
        ctx.fillStyle = 'rgba(255, 42, 85, 0.25)';
        ctx.fillRect(hx, hy, hw, hh);
    }
}

// Кэширование пикселей текущего кадра текстуры пола для мгновенного доступа
function updateFloorTextureCache() {
    const floorEnt = gameConfig.entities.floor_tile;
    if (!atlasLoaded || !floorEnt || !floorEnt.frames || floorEnt.frames.length === 0) {
        cachedFloorPixels = null;
        return;
    }
    const frameIdx = Math.floor(animTime * gameConfig.fps) % floorEnt.frames.length;
    const fr = floorEnt.frames[frameIdx];
    if (!fr || fr.w <= 0 || fr.h <= 0) {
        cachedFloorPixels = null;
        return;
    }

    const key = `${gameConfig.atlasFile}_${frameIdx}_${fr.x}_${fr.y}_${fr.w}_${fr.h}`;
    if (key !== cachedFloorFrameKey) {
        floorSrcCanvas.width = fr.w;
        floorSrcCanvas.height = fr.h;
        floorSrcCtx.imageSmoothingEnabled = false;
        floorSrcCtx.clearRect(0, 0, fr.w, fr.h);
        floorSrcCtx.drawImage(atlasImage, fr.x, fr.y, fr.w, fr.h, 0, 0, fr.w, fr.h);
        cachedFloorPixels = floorSrcCtx.getImageData(0, 0, fr.w, fr.h).data;
        cachedFloorW = fr.w;
        cachedFloorH = fr.h;
        cachedFloorFrameKey = key;
    }
}

// Честный 3D-рендер пола в перспективе (построчная развертка Mode 7 без обводки)
function draw3DPerspectiveFloor() {
    // Небо
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, '#090a12');
    skyGrad.addColorStop(1, '#1c1536');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY);

    updateFloorTextureCache();

    const bufW = floorRenderCanvas.width;
    const bufH = floorRenderCanvas.height;
    if (!floorRenderImgData) return;

    const dst = floorRenderImgData.data;
    const camHeight = height * 0.56;
    const roadHalfWidth = LANE_WIDTH * 1.5; // 3 полосы по 140px = 420px (от -210 до +210)
    const invScreenScaleX = width / bufW;
    const halfBufW = bufW * 0.5;

    // Фон земли (туман вдали)
    const bgR = 14, bgG = 17, bgB = 26;

    for (let by = 0; by < bufH; by++) {
        // Экранная Y координата относительно линии горизонта
        const dy = ((by + 0.5) / bufH) * (height - horizonY);
        const rowOffset = by * bufW * 4;

        if (dy <= 0.5) {
            for (let bx = 0; bx < bufW; bx++) {
                const idx = rowOffset + bx * 4;
                dst[idx] = bgR;
                dst[idx + 1] = bgG;
                dst[idx + 2] = bgB;
                dst[idx + 3] = 255;
            }
            continue;
        }

        // Обратная перспективная проекция: находим точную глубину Z для текущей строки экрана
        // Из формулы: screenY = horizonY + camHeight * (FOV / (FOV + z))
        const scale = dy / camHeight;
        const z = FOV / scale - FOV;

        if (z < 0 || z > MAX_Z) {
            for (let bx = 0; bx < bufW; bx++) {
                const idx = rowOffset + bx * 4;
                dst[idx] = bgR;
                dst[idx + 1] = bgG;
                dst[idx + 2] = bgB;
                dst[idx + 3] = 255;
            }
            continue;
        }

        // Коэффициент затухания в туман у горизонта
        const fog = Math.min(1, Math.max(0, z / MAX_Z));
        const invFog = 1 - fog;

        // Мировая координата Z с учетом пройденной дистанции
        const worldZ = z + worldDistance;
        const vNorm = (((worldZ % TILE_DEPTH) + TILE_DEPTH) % TILE_DEPTH) / TILE_DEPTH;
        // Переворачиваем V, чтобы верх текстуры смотрел вперед по ходу бега
        const texY = Math.min(cachedFloorH - 1, Math.floor((1 - vNorm) * cachedFloorH));

        // Шаг мировой координаты X на один пиксель буфера
        const worldXStep = invScreenScaleX / scale;
        let worldX = (-halfBufW + 0.5) * worldXStep;

        for (let bx = 0; bx < bufW; bx++) {
            const idx = rowOffset + bx * 4;

            if (worldX >= -roadHalfWidth && worldX <= roadHalfWidth) {
                // Позиция внутри полосы (0..1)
                const lanePos = (worldX + roadHalfWidth) / LANE_WIDTH;
                const uNorm = lanePos - Math.floor(lanePos);

                let r, g, b;

                if (cachedFloorPixels) {
                    const texX = Math.min(cachedFloorW - 1, Math.floor(uNorm * cachedFloorW));
                    const tIdx = (texY * cachedFloorW + texX) * 4;
                    const alpha = cachedFloorPixels[tIdx + 3] / 255;

                    // Если в текстуре есть прозрачные пиксели, под ними виден темный асфальт
                    r = cachedFloorPixels[tIdx] * alpha + 20 * (1 - alpha);
                    g = cachedFloorPixels[tIdx + 1] * alpha + 24 * (1 - alpha);
                    b = cachedFloorPixels[tIdx + 2] * alpha + 38 * (1 - alpha);
                } else {
                    // Фоллбэк без текстуры: чистая шахматка без неоновых рамок
                    const tileX = Math.floor(lanePos);
                    const tileZ = Math.floor(worldZ / TILE_DEPTH);
                    const isEven = ((tileX + tileZ) & 1) === 0;
                    r = isEven ? 34 : 23;
                    g = isEven ? 40 : 28;
                    b = isEven ? 62 : 44;
                }

                // Смешивание с цветом тумана на горизонте
                dst[idx] = r * invFog + bgR * fog;
                dst[idx + 1] = g * invFog + bgG * fog;
                dst[idx + 2] = b * invFog + bgB * fog;
                dst[idx + 3] = 255;
            } else {
                // Пространство за пределами дороги
                dst[idx] = bgR;
                dst[idx + 1] = bgG;
                dst[idx + 2] = bgB;
                dst[idx + 3] = 255;
            }

            worldX += worldXStep;
        }
    }

    floorRenderCtx.putImageData(floorRenderImgData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(floorRenderCanvas, 0, horizonY, width, height - horizonY);
}

let lastTimestamp = 0;

function loop(timestamp) {
    if (!isPlaying) return;
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    animTime += dt;

    score += speed * 0.05;
    worldDistance += speed;
    speed = Math.min(34, 15 + score * 0.004);
    scoreEl.textContent = Math.floor(score);
    coinsEl.textContent = saveData.coins + sessionCoins;

    const targetX = player.lane * LANE_WIDTH;
    player.x += (targetX - player.x) * 0.25;

    if (player.isJumping) {
        player.y += player.vy;
        player.vy -= 1.3;
        if (player.y <= 0) {
            player.y = 0;
            player.vy = 0;
            player.isJumping = false;
        }
    }
    if (player.slideTimer > 0) player.slideTimer--;

    spawnTimer -= speed;
    if (spawnTimer <= 0) {
        spawnRow();
        spawnTimer = 650;
    }

    const playerStateKey = getPlayerStateKey();
    const playerEnt = gameConfig.entities[playerStateKey];

    for (let i = objects.length - 1; i >= 0; i--) {
        const obj = objects[i];
        obj.z -= speed;

        if (obj.z < player.z + 25 && obj.z > player.z - 25) {
            const objEnt = gameConfig.entities[obj.entityKey];
            const objX = obj.lane * LANE_WIDTH;

            if (objEnt && checkCollision(player.x, player.y, playerEnt, objX, objEnt)) {
                if (obj.kind === 'coin') {
                    sessionCoins++;
                    objects.splice(i, 1);
                    continue;
                } else if (obj.kind === 'obstacle') {
                    return gameOver();
                }
            }
        }
        if (obj.z < -100) objects.splice(i, 1);
    }

    ctx.clearRect(0, 0, width, height);
    draw3DPerspectiveFloor();

    const renderList = [
        ...objects.map(o => ({ ...o, isPlayer: false })),
        { isPlayer: true, z: player.z }
    ].sort((a, b) => b.z - a.z);

    const fallbackStyles = {
        player_run: ['#00ffcc', 'RUN'],
        player_jump: ['#00ffcc', 'JUMP'],
        player_slide: ['#00ffcc', 'SLIDE'],
        obstacle_block: ['#ff2a55', 'BLOCK'],
        obstacle_tall: ['#9d00ff', 'WALL'],
        obstacle_high: ['#ff8800', 'HIGH'],
        coin: ['#ffd700', '$']
    };

    for (const item of renderList) {
        if (item.isPlayer) {
            const shadow = project(player.x, 0, player.z);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
            ctx.beginPath();
            ctx.ellipse(shadow.x, shadow.y, 36 * shadow.scale, 10 * shadow.scale, 0, 0, Math.PI * 2);
            ctx.fill();

            const [col, lbl] = fallbackStyles[playerStateKey];
            drawConfiguredBillboard(playerStateKey, player.x, player.y, player.z, col, lbl);
        } else {
            const wx = item.lane * LANE_WIDTH;
            if (item.kind === 'coin') {
                const shadow = project(wx, 0, item.z);
                ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
                ctx.beginPath();
                ctx.ellipse(shadow.x, shadow.y, 18 * shadow.scale, 6 * shadow.scale, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            const [col, lbl] = fallbackStyles[item.entityKey] || ['#ffffff', '?'];
            drawConfiguredBillboard(item.entityKey, wx, 0, item.z, col, lbl);
        }
    }

    requestAnimationFrame(loop);
}

startBtn.addEventListener('click', () => {
    lastTimestamp = 0;
    startGame();
});
