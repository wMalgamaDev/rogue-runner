import { state } from './state.js';
import { ENTITY_KINDS, SETTINGS_SCHEMA, createEntityTemplate, buildDefaultConfig } from './schema.js';
import { ProjectStorage } from './storage.js';
import { AtlasFileManager } from './devAtlasManager.js';
import { AtlasCanvasEditor } from './devAtlasCanvas.js';
import { DevLivePreviews } from './devPreviews.js';

let selectedEntityKey = 'player_run';
let atlasManager = null;
let atlasCanvas = null;
let livePreviews = null;

export function initDevMenu() {
    atlasCanvas = new AtlasCanvasEditor(() => state.gameConfig?.entities[selectedEntityKey]);
    atlasManager = new AtlasFileManager(() => {
        atlasCanvas.drawAtlas();
        atlasCanvas.drawPreview();
    });
    livePreviews = new DevLivePreviews();

    buildKindSelect();
    buildSchemaSections('world', 'worldSettingsContainer', () => livePreviews.renderWorldViewport());
    buildSchemaSections('physics', 'physicsSettingsContainer');
    buildSchemaSections('combat', 'combatSettingsContainer');
    buildSchemaSections('spawn', 'spawnSettingsContainer', () => livePreviews.renderSpawnViewport());

    setupTabs();
    bindEntityEvents();
    bindMiscEvents();
}

export function refreshDevMenu() {
    if (!state.gameConfig) return;
    atlasManager.renderSelect();
    populateEntitySelect();
    syncSchemaInputs();
}

function buildKindSelect() {
    const sel = document.getElementById('newEntityKind');
    if (!sel) return;
    sel.innerHTML = '';
    for (const [kind, meta] of Object.entries(ENTITY_KINDS)) {
        if (!meta.optionLabel) continue;
        const opt = document.createElement('option');
        opt.value = kind;
        opt.textContent = meta.optionLabel;
        sel.appendChild(opt);
    }
}

function buildSchemaSections(groupName, containerId, onChange = null) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';

    const sections = new Map();
    for (const item of SETTINGS_SCHEMA[groupName]) {
        if (!sections.has(item.section)) sections.set(item.section, []);
        sections.get(item.section).push(item);
    }

    for (const [secTitle, items] of sections.entries()) {
        const secEl = document.createElement('div');
        secEl.className = 'dev-section';
        secEl.innerHTML = `<h3>${secTitle}</h3><div class="grid-2"></div>`;
        const grid = secEl.querySelector('.grid-2');

        for (const item of items) {
            const field = document.createElement('div');
            field.className = 'field';
            const inputId = `cfg_${groupName}_${item.key}`;

            if (item.type === 'checkbox') {
                field.style.justifyContent = 'center';
                field.innerHTML = `<label style="font-size:12px;display:flex;align-items:center;gap:6px;margin-top:12px;">
                    <input type="checkbox" id="${inputId}"> ${item.label}
                </label>`;
            } else if (item.type === 'select') {
                const opts = item.options.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
                field.innerHTML = `<span>${item.label}:</span><select id="${inputId}">${opts}</select>`;
            } else if (item.type === 'color') {
                field.innerHTML = `<span>${item.label}:</span><input type="color" id="${inputId}">`;
            } else {
                field.innerHTML = `<span>${item.label}:</span><input type="text" inputmode="decimal" id="${inputId}">`;
            }

            grid.appendChild(field);

            const el = field.querySelector('input, select');
            const applyValue = (finalize = false) => {
                let val;
                if (item.type === 'checkbox') val = el.checked;
                else if (item.type === 'color') val = el.value;
                else if (item.type === 'select') val = isNaN(Number(el.value)) ? el.value : Number(el.value);
                else {
                    const raw = String(el.value).trim().replace(',', '.');
                    if (!finalize && (raw === '' || raw === '-' || raw === '.' || raw === '-.')) return;
                    const parsed = parseFloat(raw);
                    val = Number.isNaN(parsed) ? (item.default ?? 0) : parsed;
                    if (finalize) el.value = val;
                }

                state.gameConfig[groupName][item.key] = val;
                if (onChange) onChange();
            };

            el.addEventListener(item.type === 'checkbox' ? 'change' : 'input', () => applyValue(false));
            if (item.type === 'number') {
                el.addEventListener('change', () => applyValue(true));
                el.addEventListener('blur', () => applyValue(true));
            }
        }
        container.appendChild(secEl);
    }
}

function syncSchemaInputs() {
    for (const [groupName, items] of Object.entries(SETTINGS_SCHEMA)) {
        for (const item of items) {
            const el = document.getElementById(`cfg_${groupName}_${item.key}`);
            if (!el) continue;
            const val = state.gameConfig[groupName][item.key];
            if (item.type === 'checkbox') el.checked = !!val;
            else el.value = val;
        }
    }
    const fpsEl = document.getElementById('cfgFps');
    if (fpsEl) fpsEl.value = state.gameConfig.fps;
    const hbEl = document.getElementById('cfgShowHitboxes');
    if (hbEl) hbEl.checked = !!state.gameConfig.showHitboxes;
}

function setupTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-pane').forEach(p => p.classList.add('hidden'));
            btn.classList.add('active');
            document.getElementById(btn.dataset.tab).classList.remove('hidden');

            if (btn.dataset.tab === 'tabEntities') {
                atlasCanvas.drawAtlas();
                atlasCanvas.drawPreview();
            } else if (btn.dataset.tab === 'tabWorld') {
                livePreviews.renderWorldViewport();
            } else if (btn.dataset.tab === 'tabSpawn') {
                livePreviews.renderSpawnViewport();
            }
        });
    });

    const devModal = document.getElementById('devModal');
    document.getElementById('openDevBtn').addEventListener('click', () => {
        state.isPlaying = false;
        refreshDevMenu();
        devModal.classList.remove('hidden');
        livePreviews.start();
    });

    document.getElementById('closeDevBtn').addEventListener('click', () => {
        livePreviews.stop();
        devModal.classList.add('hidden');
    });
}

function populateEntitySelect() {
    const sel = document.getElementById('entitySelect');
    if (!sel) return;
    sel.innerHTML = '';
    for (const [key, ent] of Object.entries(state.gameConfig.entities)) {
        const opt = document.createElement('option');
        opt.value = key;
        const badge = ENTITY_KINDS[ent.kind]?.badge || ent.kind;
        opt.textContent = `[${badge}] ${ent.label || key}`;
        sel.appendChild(opt);
    }
    if (!state.gameConfig.entities[selectedEntityKey]) {
        selectedEntityKey = Object.keys(state.gameConfig.entities)[0];
    }
    sel.value = selectedEntityKey;
    loadEntityIntoForm();
}

function updateFinalSizeHint(ent) {
    const sc = ent.scale || 1;
    const fw = Math.round(ent.drawW * sc);
    const fh = Math.round(ent.drawH * sc);
    const hw = Math.round(ent.hitW * sc);
    const hh = Math.round(ent.hitH * sc);
    document.getElementById('finalSizeHint').textContent = `Итого: Спрайт ${fw}×${fh} px | Хитбокс ${hw}×${hh} px`;
}

function loadEntityIntoForm() {
    const ent = state.gameConfig.entities[selectedEntityKey];
    if (!ent) return;

    const meta = ENTITY_KINDS[ent.kind] || ENTITY_KINDS.obstacle;

    document.getElementById('currentEntityBadge').textContent = meta.badge;
    document.getElementById('deleteEntityBtn').classList.toggle('hidden', !ent.custom);
    document.getElementById('spawnWeightField').style.display = meta.hasSpawnWeight ? 'flex' : 'none';
    document.getElementById('hitboxSettingsBlock').style.display = meta.hasHitbox ? 'block' : 'none';
    document.getElementById('enemySettingsBlock').style.display = ent.kind === 'enemy' ? 'block' : 'none';
    document.getElementById('projectileSettingsBlock').style.display = ent.kind === 'projectile' ? 'block' : 'none';
    if (ent.kind === 'enemy') {
        document.getElementById('entMaxHp').value = ent.maxHp ?? 3;
        document.getElementById('entAttackInterval').value = ent.attackInterval ?? 1.4;
        document.getElementById('entProjectileSpeed').value = ent.projectileSpeed ?? 22;
        document.getElementById('entRewardCoins').value = ent.rewardCoins ?? 10;
    }
    if (ent.kind === 'projectile') {
        document.getElementById('entProjBehavior').value = ent.projBehavior || 'dodge';
    }
    const surfaceHint = document.getElementById('surfaceVariationHint');
    if (surfaceHint) surfaceHint.style.display = meta.isSurface ? 'block' : 'none';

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

    updateFinalSizeHint(ent);
    atlasCanvas.renderFramesList();
    atlasCanvas.drawAtlas();
    atlasCanvas.drawPreview();
}

function bindEntityEvents() {
    const sel = document.getElementById('entitySelect');
    sel.addEventListener('change', () => {
        selectedEntityKey = sel.value;
        atlasCanvas.selectedFrameIndex = 0;
        loadEntityIntoForm();
    });

    document.getElementById('createEntityBtn').addEventListener('click', () => {
        const nameInput = document.getElementById('newEntityName');
        const kind = document.getElementById('newEntityKind').value;
        const badge = ENTITY_KINDS[kind]?.badge || kind;
        const label = nameInput.value.trim() || `Новый (${badge})`;
        const newKey = `custom_${kind}_${Date.now()}`;

        state.gameConfig.entities[newKey] = createEntityTemplate(kind, label, true);
        nameInput.value = '';
        selectedEntityKey = newKey;
        atlasCanvas.selectedFrameIndex = 0;
        populateEntitySelect();
    });

    document.getElementById('deleteEntityBtn').addEventListener('click', () => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        if (!ent || !ent.custom) return;
        delete state.gameConfig.entities[selectedEntityKey];
        selectedEntityKey = Object.keys(state.gameConfig.entities)[0];
        atlasCanvas.selectedFrameIndex = 0;
        state.textureRevision++;
        populateEntitySelect();
    });

    document.getElementById('syncSizeFromFrameBtn').addEventListener('click', () => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        const fr = ent.frames[atlasCanvas.selectedFrameIndex];
        if (!fr) return;
        ent.drawW = fr.w;
        ent.drawH = fr.h;
        if (ENTITY_KINDS[ent.kind]?.hasHitbox) {
            ent.hitW = Math.round(fr.w * 0.75);
            ent.hitH = Math.round(fr.h * 0.85);
        }
        loadEntityIntoForm();
    });

    const bindings = [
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
        ['entHitY', 'hitY', 'int'],
        ['entMaxHp', 'maxHp', 'int'],
        ['entAttackInterval', 'attackInterval', 'float'],
        ['entProjectileSpeed', 'projectileSpeed', 'float'],
        ['entRewardCoins', 'rewardCoins', 'int']
    ];
    document.getElementById('entProjBehavior').addEventListener('change', e => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        if (ent) ent.projBehavior = e.target.value;
    });

    bindings.forEach(([id, prop, type]) => {
        document.getElementById(id).addEventListener('input', e => {
            const ent = state.gameConfig.entities[selectedEntityKey];
            if (!ent) return;
            const v = e.target.value;
            if (type === 'str') {
                ent[prop] = v;
                const opt = sel.querySelector(`option[value="${selectedEntityKey}"]`);
                if (opt) opt.textContent = `[${ENTITY_KINDS[ent.kind]?.badge}] ${v}`;
            } else if (type === 'float') {
                const parsed = parseFloat(String(v).replace(',', '.'));
                ent[prop] = Number.isNaN(parsed) ? 1 : parsed;
            } else {
                ent[prop] = parseInt(v, 10) || 0;
            }
            if (prop === 'spawnWeight') state.textureRevision++;
            updateFinalSizeHint(ent);
            atlasCanvas.drawPreview();
        });
    });
}

function bindMiscEvents() {
    document.getElementById('cfgFps').addEventListener('input', e => {
        state.gameConfig.fps = Math.max(1, parseInt(e.target.value, 10) || 10);
    });

    document.getElementById('cfgShowHitboxes').addEventListener('change', e => {
        state.gameConfig.showHitboxes = e.target.checked;
    });

    const saveBtn = document.getElementById('saveDevBtn');
    saveBtn.addEventListener('click', async () => {
        await ProjectStorage.writeConfig(state.gameConfig);
        saveBtn.textContent = 'СОХРАНЕНО В CONFIG.JSON!';
        setTimeout(() => { saveBtn.textContent = 'СОХРАНИТЬ ВСЁ В CONFIG.JSON'; }, 1400);
    });

    const bindTwoStepReset = (btnId, defaultLabel, onConfirm) => {
        const btn = document.getElementById(btnId);
        let armed = false;
        let timer = null;
        btn.addEventListener('click', async () => {
            if (!armed) {
                armed = true;
                btn.textContent = 'ПОДТВЕРДИТЬ СБРОС?';
                timer = setTimeout(() => {
                    armed = false;
                    btn.textContent = defaultLabel;
                }, 3000);
                return;
            }
            clearTimeout(timer);
            armed = false;
            btn.textContent = 'СБРАСЫВАЕМ...';
            try {
                await onConfirm();
                btn.textContent = 'ГОТОВО!';
            } catch (err) {
                console.error(err);
                btn.textContent = 'ОШИБКА!';
            } finally {
                setTimeout(() => { btn.textContent = defaultLabel; }, 1200);
            }
        });
    };

    bindTwoStepReset('resetProgressBtn', 'СБРОС SAVE.JSON', async () => {
        state.saveData = { highScore: 0, coins: 0, runs: 0 };
        await ProjectStorage.writeSave(state.saveData);
        document.getElementById('highscore').textContent = 0;
        document.getElementById('coins').textContent = 0;
    });

    bindTwoStepReset('resetConfigBtn', 'СБРОС CONFIG.JSON', async () => {
        const keepAtlas = state.gameConfig?.atlasFile || '';
        const fresh = buildDefaultConfig();
        fresh.atlasFile = keepAtlas;
        state.gameConfig = fresh;
        state.textureRevision++;
        await ProjectStorage.writeConfig(state.gameConfig);
        refreshDevMenu();
        livePreviews.renderWorldViewport();
        livePreviews.renderSpawnViewport();
    });
}
