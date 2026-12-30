import { state, loadAtlasImage } from './state.js';
import { ProjectStorage } from './storage.js';

const KIND_BADGES = {
    player: 'ИГРОК',
    obstacle: 'ПРЕПЯТСТВИЕ',
    floor: 'ТАЙЛ ПОЛА',
    coin: 'БОНУС',
    decor: 'ДЕКОР'
};

let selectedEntityKey = 'player_run';
let selectedFrameIndex = 0;
let atlasZoom = 2;
let atlasToolMode = 'select'; // 'select' | 'drag'

let isInteractingAtlas = false;
let selStart = { x: 0, y: 0 };
let dragStart = { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 };

let dom = {};

export function initDevMenu() {
    dom = {
        devModal: document.getElementById('devModal'),
        openDevBtn: document.getElementById('openDevBtn'),
        closeDevBtn: document.getElementById('closeDevBtn'),
        saveDevBtn: document.getElementById('saveDevBtn'),
        entitySelect: document.getElementById('entitySelect'),
        deleteEntityBtn: document.getElementById('deleteEntityBtn'),
        atlasFileSelect: document.getElementById('atlasFileSelect'),
        atlasInput: document.getElementById('atlasInput'),
        atlasViewport: document.getElementById('atlasViewport'),
        atlasCanvas: document.getElementById('atlasCanvas'),
        aCtx: document.getElementById('atlasCanvas').getContext('2d'),
        previewCanvas: document.getElementById('entityPreviewCanvas'),
        prCtx: document.getElementById('entityPreviewCanvas').getContext('2d'),
        framesListEl: document.getElementById('framesList'),
        finalSizeHint: document.getElementById('finalSizeHint'),
        modeSelectBtn: document.getElementById('modeSelectBtn'),
        modeDragBtn: document.getElementById('modeDragBtn'),
        zoomSlider: document.getElementById('zoomSlider'),
        zoomLabel: document.getElementById('zoomLabel')
    };

    bindEvents();
}

export function refreshDevMenu() {
    renderAtlasFileSelect();
    populateEntitySelect();
}

function renderAtlasFileSelect() {
    dom.atlasFileSelect.innerHTML = '';
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = state.atlasFilesList.length ? '-- Выберите атлас --' : '-- Нет загруженных атласов --';
    dom.atlasFileSelect.appendChild(emptyOpt);

    state.atlasFilesList.forEach(f => {
        const opt = document.createElement('option');
        opt.value = f;
        opt.textContent = f;
        dom.atlasFileSelect.appendChild(opt);
    });
    dom.atlasFileSelect.value = state.gameConfig?.atlasFile || '';
}

function populateEntitySelect() {
    dom.entitySelect.innerHTML = '';
    for (const [key, ent] of Object.entries(state.gameConfig.entities)) {
        const opt = document.createElement('option');
        opt.value = key;
        const badge = KIND_BADGES[ent.kind] || ent.kind;
        opt.textContent = `[${badge}] ${ent.label || key}`;
        dom.entitySelect.appendChild(opt);
    }
    if (!state.gameConfig.entities[selectedEntityKey]) {
        selectedEntityKey = Object.keys(state.gameConfig.entities)[0];
    }
    dom.entitySelect.value = selectedEntityKey;
    loadEntityIntoForm();
}

function updateFinalSizeHint(ent) {
    const sc = ent.scale || 1;
    const fw = Math.round(ent.drawW * sc);
    const fh = Math.round(ent.drawH * sc);
    const hw = Math.round(ent.hitW * sc);
    const hh = Math.round(ent.hitH * sc);
    dom.finalSizeHint.textContent = `Итого: Спрайт ${fw}×${fh} px | Хитбокс ${hw}×${hh} px`;
}

function loadEntityIntoForm() {
    const ent = state.gameConfig.entities[selectedEntityKey];
    if (!ent) return;

    document.getElementById('cfgShowHitboxes').checked = !!state.gameConfig.showHitboxes;
    document.getElementById('cfgFps').value = state.gameConfig.fps || 10;

    document.getElementById('currentEntityBadge').textContent = KIND_BADGES[ent.kind] || '';
    dom.deleteEntityBtn.classList.toggle('hidden', !ent.custom);

    document.getElementById('spawnWeightField').style.display = ent.kind === 'player' ? 'none' : 'flex';
    document.getElementById('hitboxSettingsBlock').style.display = ent.kind === 'floor' ? 'none' : 'block';

    document.getElementById('entLabel').value = ent.label || selectedEntityKey;
    document.getElementById('entSpawnWeight').value = ent.spawnWeight ?? 30;
    document.getElementById('entScale').value = ent.scale ?? 1;

    document.getElementById('entDrawW').value = ent.drawW ?? 64;
    document.getElementById('entDrawH').value = ent.drawH ?? 64;
    document.getElementById('entDrawX').value = ent.drawX ?? 0;
    document.getElementById('entDrawY').value = ent.drawY ?? 0;

    document.getElementById('entHitW').value = ent.hitW ?? 0;
    document.getElementById('entHitH').value = ent.hitH ?? 0;
    document.getElementById('entHitX').value = ent.hitX ?? 0;
    document.getElementById('entHitY').value = ent.hitY ?? 0;

    if (selectedFrameIndex >= ent.frames.length) {
        selectedFrameIndex = Math.max(0, ent.frames.length - 1);
    }

    updateFinalSizeHint(ent);
    renderFramesList();
    drawAtlasEditor();
    drawEntityPreview();
}

function renderFramesList() {
    const ent = state.gameConfig.entities[selectedEntityKey];
    dom.framesListEl.innerHTML = '';

    if (ent.frames.length === 0) {
        dom.framesListEl.innerHTML = '<p class="hint">Кадров нет. Нажми "+ Добавить кадр" или выдели область на атласе.</p>';
        return;
    }

    ent.frames.forEach((fr, idx) => {
        const div = document.createElement('div');
        div.className = 'frame-item' + (idx === selectedFrameIndex ? ' active-frame' : '');
        div.innerHTML = `
            <div class="frame-top">
                <strong style="font-size: 12px; color: ${idx === selectedFrameIndex ? '#00ffcc' : '#fff'};">
                    Кадр #${idx} ${idx === selectedFrameIndex ? '(Активный)' : ''}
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
        dom.framesListEl.appendChild(div);
    });

    dom.framesListEl.querySelectorAll('.select-fr-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedFrameIndex = parseInt(btn.dataset.idx, 10);
            renderFramesList();
            drawAtlasEditor();
            drawEntityPreview();
        });
    });

    dom.framesListEl.querySelectorAll('.del-fr-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx, 10);
            ent.frames.splice(idx, 1);
            if (selectedFrameIndex >= ent.frames.length) {
                selectedFrameIndex = Math.max(0, ent.frames.length - 1);
            }
            state.floorCacheDirty = true;
            renderFramesList();
            drawAtlasEditor();
            drawEntityPreview();
        });
    });

    dom.framesListEl.querySelectorAll('input[type="number"]').forEach(inp => {
        inp.addEventListener('input', () => {
            const idx = parseInt(inp.dataset.idx, 10);
            const prop = inp.dataset.prop;
            ent.frames[idx][prop] = Math.max(0, parseInt(inp.value, 10) || 0);
            state.floorCacheDirty = true;
            drawAtlasEditor();
            drawEntityPreview();
        });
    });
}

export function drawAtlasEditor() {
    const w = state.atlasLoaded ? state.atlasImage.width : 256;
    const h = state.atlasLoaded ? state.atlasImage.height : 256;
    document.getElementById('atlasSizeLabel').textContent = state.atlasLoaded ? `${w}x${h}` : '0x0';

    dom.atlasCanvas.width = Math.round(w * atlasZoom);
    dom.atlasCanvas.height = Math.round(h * atlasZoom);

    const { aCtx, atlasCanvas } = dom;
    aCtx.imageSmoothingEnabled = false;
    aCtx.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height);

    aCtx.fillStyle = '#141824';
    aCtx.fillRect(0, 0, atlasCanvas.width, atlasCanvas.height);

    if (state.atlasLoaded && state.atlasImage) {
        aCtx.drawImage(state.atlasImage, 0, 0, atlasCanvas.width, atlasCanvas.height);
    } else {
        aCtx.fillStyle = '#556080';
        aCtx.font = '12px monospace';
        aCtx.fillText('Загрузите атлас ниже', 20, 40);
    }

    const ent = state.gameConfig?.entities[selectedEntityKey];
    if (ent) {
        ent.frames.forEach((fr, idx) => {
            const isSelected = idx === selectedFrameIndex;
            aCtx.strokeStyle = isSelected ? '#00ffcc' : 'rgba(255, 200, 0, 0.8)';
            aCtx.lineWidth = isSelected ? 2 : 1;
            aCtx.strokeRect(fr.x * atlasZoom, fr.y * atlasZoom, fr.w * atlasZoom, fr.h * atlasZoom);

            aCtx.fillStyle = isSelected ? '#00ffcc' : '#ffc800';
            aCtx.font = 'bold 11px monospace';
            aCtx.fillText(`#${idx} (${fr.w}x${fr.h})`, fr.x * atlasZoom + 2, Math.max(11, fr.y * atlasZoom - 3));
        });
    }
}

export function drawEntityPreview() {
    const ent = state.gameConfig?.entities[selectedEntityKey];
    if (!ent) return;

    const { previewCanvas, prCtx } = dom;
    const cw = previewCanvas.width;
    const ch = previewCanvas.height;
    prCtx.imageSmoothingEnabled = false;
    prCtx.clearRect(0, 0, cw, ch);

    const sc = ent.scale || 1;
    const sDrawW = ent.drawW * sc;
    const sDrawH = ent.drawH * sc;
    const sDrawX = (ent.drawX || 0) * sc;
    const sDrawY = (ent.drawY || 0) * sc;

    const sHitW = ent.hitW * sc;
    const sHitH = ent.hitH * sc;
    const sHitX = (ent.hitX || 0) * sc;
    const sHitY = (ent.hitY || 0) * sc;

    const maxExtent = Math.max(150, sDrawH + Math.abs(sDrawY), sHitH + Math.abs(sHitY), sDrawW, sHitW);
    const viewScale = Math.min(0.85, (ch - 40) / maxExtent);
    const floorY = ch - 25;
    const centerX = cw / 2;

    const lanePreviewW = 140 * viewScale;
    prCtx.fillStyle = '#181e30';
    prCtx.fillRect(centerX - lanePreviewW / 2, floorY, lanePreviewW, 14);
    prCtx.strokeStyle = '#00ffcc';
    prCtx.lineWidth = 1;
    prCtx.strokeRect(centerX - lanePreviewW / 2, floorY, lanePreviewW, 14);

    prCtx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    prCtx.beginPath();
    prCtx.moveTo(centerX, 0);
    prCtx.lineTo(centerX, floorY);
    prCtx.stroke();

    const dw = sDrawW * viewScale;
    const dh = sDrawH * viewScale;
    const dx = centerX + sDrawX * viewScale - dw / 2;
    const dy = floorY - sDrawY * viewScale - dh;

    const fr = ent.frames[selectedFrameIndex];
    if (state.atlasLoaded && fr && fr.w > 0 && fr.h > 0) {
        prCtx.drawImage(state.atlasImage, fr.x, fr.y, fr.w, fr.h, dx, dy, dw, dh);
    } else {
        prCtx.fillStyle = 'rgba(0, 255, 204, 0.25)';
        prCtx.fillRect(dx, dy, dw, dh);
    }
    prCtx.strokeStyle = '#00ffcc';
    prCtx.lineWidth = 1.5;
    prCtx.strokeRect(dx, dy, dw, dh);

    if (ent.kind !== 'floor' && sHitW > 0 && sHitH > 0) {
        const hw = sHitW * viewScale;
        const hh = sHitH * viewScale;
        const hx = centerX + sHitX * viewScale - hw / 2;
        const hy = floorY - sHitY * viewScale - hh;

        prCtx.fillStyle = 'rgba(255, 42, 85, 0.3)';
        prCtx.fillRect(hx, hy, hw, hh);
        prCtx.strokeStyle = '#ff2a55';
        prCtx.lineWidth = 2;
        prCtx.strokeRect(hx, hy, hw, hh);
    }

    prCtx.fillStyle = '#ffd700';
    prCtx.beginPath();
    prCtx.arc(centerX, floorY, 3, 0, Math.PI * 2);
    prCtx.fill();
}

function bindEvents() {
    dom.openDevBtn.addEventListener('click', () => {
        state.isPlaying = false;
        loadEntityIntoForm();
        dom.devModal.classList.remove('hidden');
    });

    dom.closeDevBtn.addEventListener('click', () => {
        dom.devModal.classList.add('hidden');
    });

    dom.entitySelect.addEventListener('change', () => {
        selectedEntityKey = dom.entitySelect.value;
        selectedFrameIndex = 0;
        loadEntityIntoForm();
    });

    document.getElementById('createEntityBtn').addEventListener('click', () => {
        const nameInput = document.getElementById('newEntityName');
        const kind = document.getElementById('newEntityKind').value;
        const rawName = nameInput.value.trim();

        const label = rawName || `Новый (${KIND_BADGES[kind]})`;
        const newKey = `custom_${kind}_${Date.now()}`;
        const isFloor = kind === 'floor';

        state.gameConfig.entities[newKey] = {
            label,
            kind,
            custom: true,
            spawnWeight: isFloor ? 50 : 30,
            scale: 1,
            drawW: isFloor ? 140 : 80,
            drawH: isFloor ? 140 : 80,
            drawX: 0,
            drawY: 0,
            hitW: isFloor ? 0 : 60,
            hitH: isFloor ? 0 : 60,
            hitX: 0,
            hitY: kind === 'coin' ? 25 : 0,
            frames: []
        };

        nameInput.value = '';
        selectedEntityKey = newKey;
        selectedFrameIndex = 0;
        populateEntitySelect();
    });

    dom.deleteEntityBtn.addEventListener('click', () => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        if (!ent || !ent.custom) return;
        delete state.gameConfig.entities[selectedEntityKey];
        selectedEntityKey = Object.keys(state.gameConfig.entities)[0];
        selectedFrameIndex = 0;
        state.floorCacheDirty = true;
        populateEntitySelect();
    });

    document.getElementById('syncSizeFromFrameBtn').addEventListener('click', () => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        const fr = ent.frames[selectedFrameIndex];
        if (!fr) return;
        ent.drawW = fr.w;
        ent.drawH = fr.h;
        if (ent.kind !== 'floor') {
            ent.hitW = Math.round(fr.w * 0.75);
            ent.hitH = Math.round(fr.h * 0.85);
        }
        loadEntityIntoForm();
    });

    const fieldBindings = [
        ['entLabel', 'label', 'str'],
        ['entSpawnWeight', 'spawnWeight', 'int'],
        ['entScale', 'scale', 'float'],
        ['entDrawW', 'drawW', 'int'],
        ['entDrawH', 'drawH', 'int'],
        ['entDrawX', 'drawX', 'int'],
        ['entDrawY', 'drawY', 'int'],
        ['entHitW', 'hitW', 'int'],
        ['entHitH', 'hitH', 'int'],
        ['entHitX', 'hitX', 'int'],
        ['entHitY', 'hitY', 'int']
    ];

    fieldBindings.forEach(([elId, prop, type]) => {
        document.getElementById(elId).addEventListener('input', (e) => {
            const ent = state.gameConfig.entities[selectedEntityKey];
            if (!ent) return;
            const val = e.target.value;
            if (type === 'str') {
                ent[prop] = val;
                const opt = dom.entitySelect.querySelector(`option[value="${selectedEntityKey}"]`);
                if (opt) opt.textContent = `[${KIND_BADGES[ent.kind]}] ${val}`;
            } else if (type === 'float') {
                ent[prop] = Math.max(0.1, parseFloat(val) || 1);
            } else {
                ent[prop] = parseInt(val, 10) || 0;
            }
            if (prop === 'spawnWeight') state.floorCacheDirty = true;
            updateFinalSizeHint(ent);
            drawEntityPreview();
        });
    });

    document.getElementById('addFrameBtn').addEventListener('click', () => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        const last = ent.frames[ent.frames.length - 1];
        ent.frames.push(last ? { ...last, x: last.x + last.w } : { x: 0, y: 0, w: 16, h: 16 });
        selectedFrameIndex = ent.frames.length - 1;
        state.floorCacheDirty = true;
        renderFramesList();
        drawAtlasEditor();
        drawEntityPreview();
    });

    // Режимы Drag / Select и зум
    dom.modeSelectBtn.addEventListener('click', () => {
        atlasToolMode = 'select';
        dom.modeSelectBtn.classList.add('active-mode');
        dom.modeDragBtn.classList.remove('active-mode');
        dom.atlasCanvas.style.cursor = 'crosshair';
    });

    dom.modeDragBtn.addEventListener('click', () => {
        atlasToolMode = 'drag';
        dom.modeDragBtn.classList.add('active-mode');
        dom.modeSelectBtn.classList.remove('active-mode');
        dom.atlasCanvas.style.cursor = 'grab';
    });

    dom.zoomSlider.addEventListener('input', () => {
        atlasZoom = parseFloat(dom.zoomSlider.value) || 1;
        dom.zoomLabel.textContent = atlasZoom.toFixed(1) + 'x';
        drawAtlasEditor();
    });

    // Взаимодействие с вьюпортом атласа
    const getClientXY = e => (e.touches && e.touches.length > 0)
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
        : { x: e.clientX, y: e.clientY };

    const getAtlasPixelCoords = (clientX, clientY) => {
        const rect = dom.atlasCanvas.getBoundingClientRect();
        const maxW = state.atlasLoaded ? state.atlasImage.width : 256;
        const maxH = state.atlasLoaded ? state.atlasImage.height : 256;
        return {
            x: Math.max(0, Math.min(maxW, Math.round((clientX - rect.left) / atlasZoom))),
            y: Math.max(0, Math.min(maxH, Math.round((clientY - rect.top) / atlasZoom)))
        };
    };

    const onPointerDown = e => {
        e.preventDefault();
        const pt = getClientXY(e);
        isInteractingAtlas = true;

        if (atlasToolMode === 'drag') {
            dom.atlasCanvas.style.cursor = 'grabbing';
            dragStart = {
                x: pt.x,
                y: pt.y,
                scrollLeft: dom.atlasViewport.scrollLeft,
                scrollTop: dom.atlasViewport.scrollTop
            };
        } else {
            const ent = state.gameConfig.entities[selectedEntityKey];
            if (ent.frames.length === 0) {
                ent.frames.push({ x: 0, y: 0, w: 16, h: 16 });
                selectedFrameIndex = 0;
            }
            selStart = getAtlasPixelCoords(pt.x, pt.y);
            drawAtlasEditor();
        }
    };

    const onPointerMove = e => {
        if (!isInteractingAtlas) return;
        e.preventDefault();
        const pt = getClientXY(e);

        if (atlasToolMode === 'drag') {
            dom.atlasViewport.scrollLeft = dragStart.scrollLeft - (pt.x - dragStart.x);
            dom.atlasViewport.scrollTop = dragStart.scrollTop - (pt.y - dragStart.y);
        } else {
            const cur = getAtlasPixelCoords(pt.x, pt.y);
            const ent = state.gameConfig.entities[selectedEntityKey];
            if (ent.frames[selectedFrameIndex]) {
                ent.frames[selectedFrameIndex] = {
                    x: Math.min(selStart.x, cur.x),
                    y: Math.min(selStart.y, cur.y),
                    w: Math.max(1, Math.abs(cur.x - selStart.x)),
                    h: Math.max(1, Math.abs(cur.y - selStart.y))
                };
            }
            drawAtlasEditor();
        }
    };

    const onPointerUp = () => {
        if (!isInteractingAtlas) return;
        isInteractingAtlas = false;
        if (atlasToolMode === 'drag') {
            dom.atlasCanvas.style.cursor = 'grab';
        } else {
            state.floorCacheDirty = true;
            renderFramesList();
            drawAtlasEditor();
            drawEntityPreview();
        }
    };

    dom.atlasViewport.addEventListener('mousedown', onPointerDown);
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
    dom.atlasViewport.addEventListener('touchstart', onPointerDown, { passive: false });
    dom.atlasViewport.addEventListener('touchmove', onPointerMove, { passive: false });
    dom.atlasViewport.addEventListener('touchend', onPointerUp);

    // Менеджер файлов атласов
    dom.atlasFileSelect.addEventListener('change', () => {
        state.gameConfig.atlasFile = dom.atlasFileSelect.value;
        loadAtlasImage(state.gameConfig.atlasFile, () => {
            drawAtlasEditor();
            drawEntityPreview();
        });
    });

    dom.atlasInput.addEventListener('change', e => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
            const res = await ProjectStorage.uploadAtlas(file.name, reader.result);
            if (res.filename) {
                state.atlasFilesList = res.files || state.atlasFilesList;
                state.gameConfig.atlasFile = res.filename;
                renderAtlasFileSelect();
                loadAtlasImage(res.filename, () => {
                    drawAtlasEditor();
                    drawEntityPreview();
                });
            }
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    });

    document.getElementById('renameAtlasBtn').addEventListener('click', async () => {
        const oldName = state.gameConfig.atlasFile;
        if (!oldName) return alert('Сначала выберите атлас из списка.');
        const currentBase = oldName.replace(/\.[^/.]+\$/, '');
        const newName = prompt('Новое имя атласа (без расширения):', currentBase);
        if (!newName || newName.trim() === currentBase) return;

        const res = await ProjectStorage.renameAtlas(oldName, newName.trim());
        if (res.error) return alert(res.error);

        state.atlasFilesList = res.files || [];
        state.gameConfig.atlasFile = res.filename;
        await ProjectStorage.writeConfig(state.gameConfig);
        renderAtlasFileSelect();
        loadAtlasImage(res.filename, () => {
            drawAtlasEditor();
            drawEntityPreview();
        });
    });

    document.getElementById('deleteAtlasBtn').addEventListener('click', async () => {
        const target = state.gameConfig.atlasFile;
        if (!target) return;
        if (!confirm(`Удалить файл атласа "${target}" из папки проекта?`)) return;

        const res = await ProjectStorage.deleteAtlas(target);
        state.atlasFilesList = res.files || [];
        state.gameConfig.atlasFile = state.atlasFilesList[0] || '';
        await ProjectStorage.writeConfig(state.gameConfig);
        renderAtlasFileSelect();
        loadAtlasImage(state.gameConfig.atlasFile, () => {
            drawAtlasEditor();
            drawEntityPreview();
        });
    });

    dom.saveDevBtn.addEventListener('click', async () => {
        state.gameConfig.fps = Math.max(1, parseInt(document.getElementById('cfgFps').value, 10) || 10);
        state.gameConfig.showHitboxes = document.getElementById('cfgShowHitboxes').checked;
        state.floorCacheDirty = true;

        await ProjectStorage.writeConfig(state.gameConfig);
        dom.saveDevBtn.textContent = '✅ Сохранено в data/config.json!';
        setTimeout(() => { dom.saveDevBtn.textContent = '💾 Сохранить все в config.json'; }, 1500);
    });
}
