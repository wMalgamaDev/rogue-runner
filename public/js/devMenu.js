import { state, DEFAULT_WORLD, DEFAULT_PHYSICS, DEFAULT_SPAWN } from './state.js';
import { ProjectStorage } from './storage.js';
import { resizeFloorBuffer } from './renderer3d.js';
import { AtlasEditor } from './devAtlas.js';
import { DevLivePreviews } from './devPreviews.js';

const KIND_BADGES = {
    player: 'ИГРОК',
    obstacle: 'ПРЕПЯТСТВИЕ',
    floor: 'ТАЙЛ ПОЛА',
    wall: 'ТАЙЛ СТЕНЫ',
    ceiling: 'ТАЙЛ ПОТОЛКА',
    coin: 'БОНУС',
    decor: 'ДЕКОР'
};

const SURFACE_KINDS = ['floor', 'wall', 'ceiling'];

let selectedEntityKey = 'player_run';
let atlasEditor = null;
let livePreviews = null;

export function initDevMenu() {
    atlasEditor = new AtlasEditor(() => state.gameConfig?.entities[selectedEntityKey]);
    livePreviews = new DevLivePreviews();

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-pane').forEach(p => p.classList.add('hidden'));
            btn.classList.add('active');
            document.getElementById(btn.dataset.tab).classList.remove('hidden');

            if (btn.dataset.tab === 'tabEntities') {
                atlasEditor.drawAtlas();
                atlasEditor.drawPreview();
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
        resizeFloorBuffer();
    });

    bindEntityEvents();
    bindGlobalSettingsEvents();

    const saveBtn = document.getElementById('saveDevBtn');
    saveBtn.addEventListener('click', async () => {
        state.floorCacheDirty = true;
        await ProjectStorage.writeConfig(state.gameConfig);
        saveBtn.textContent = 'СОХРАНЕНО В CONFIG.JSON!';
        setTimeout(() => { saveBtn.textContent = 'СОХРАНИТЬ ВСЁ В CONFIG.JSON'; }, 1400);
    });
}

export function refreshDevMenu() {
    if (!state.gameConfig) return;
    atlasEditor.renderFileSelect();
    populateEntitySelect();
    fillGlobalForms();
}

function populateEntitySelect() {
    const sel = document.getElementById('entitySelect');
    sel.innerHTML = '';
    for (const [key, ent] of Object.entries(state.gameConfig.entities)) {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = `[${KIND_BADGES[ent.kind] || ent.kind}] ${ent.label || key}`;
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

    const isSurface = SURFACE_KINDS.includes(ent.kind);

    document.getElementById('currentEntityBadge').textContent = KIND_BADGES[ent.kind] || '';
    document.getElementById('deleteEntityBtn').classList.toggle('hidden', !ent.custom);

    document.getElementById('spawnWeightField').style.display = ent.kind === 'player' ? 'none' : 'flex';
    document.getElementById('hitboxSettingsBlock').style.display = isSurface ? 'none' : 'block';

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
    atlasEditor.renderFramesList();
    atlasEditor.drawAtlas();
    atlasEditor.drawPreview();
}

function bindEntityEvents() {
    const sel = document.getElementById('entitySelect');
    sel.addEventListener('change', () => {
        selectedEntityKey = sel.value;
        atlasEditor.selectedFrameIndex = 0;
        loadEntityIntoForm();
    });

    document.getElementById('createEntityBtn').addEventListener('click', () => {
        const nameInput = document.getElementById('newEntityName');
        const kind = document.getElementById('newEntityKind').value;
        const label = nameInput.value.trim() || `Новый (${KIND_BADGES[kind]})`;
        const newKey = `custom_${kind}_${Date.now()}`;
        const isSurface = SURFACE_KINDS.includes(kind);

        state.gameConfig.entities[newKey] = {
            label,
            kind,
            custom: true,
            spawnWeight: isSurface ? 50 : 30,
            scale: 1,
            drawW: isSurface ? 140 : 80,
            drawH: isSurface ? 140 : 80,
            drawX: 0,
            drawY: 0,
            hitW: isSurface ? 0 : 60,
            hitH: isSurface ? 0 : 60,
            hitX: 0,
            hitY: kind === 'coin' ? 25 : 0,
            frames: []
        };

        nameInput.value = '';
        selectedEntityKey = newKey;
        atlasEditor.selectedFrameIndex = 0;
        populateEntitySelect();
    });

    document.getElementById('deleteEntityBtn').addEventListener('click', () => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        if (!ent || !ent.custom) return;
        delete state.gameConfig.entities[selectedEntityKey];
        selectedEntityKey = Object.keys(state.gameConfig.entities)[0];
        atlasEditor.selectedFrameIndex = 0;
        state.floorCacheDirty = true;
        populateEntitySelect();
    });

    document.getElementById('syncSizeFromFrameBtn').addEventListener('click', () => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        const fr = ent.frames[atlasEditor.selectedFrameIndex];
        if (!fr) return;
        ent.drawW = fr.w;
        ent.drawH = fr.h;
        if (!SURFACE_KINDS.includes(ent.kind)) {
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
        ['entHitY', 'hitY', 'int']
    ];

    bindings.forEach(([id, prop, type]) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', e => {
            const ent = state.gameConfig.entities[selectedEntityKey];
            if (!ent) return;
            const v = e.target.value;
            if (type === 'str') {
                ent[prop] = v;
                const opt = sel.querySelector(`option[value="${selectedEntityKey}"]`);
                if (opt) opt.textContent = `[${KIND_BADGES[ent.kind]}] ${v}`;
            } else if (type === 'float') {
                ent[prop] = Math.max(0.1, parseFloat(v) || 1);
            } else {
                ent[prop] = parseInt(v, 10) || 0;
            }
            if (prop === 'spawnWeight') state.floorCacheDirty = true;
            updateFinalSizeHint(ent);
            atlasEditor.drawPreview();
        });
    });
}

function fillGlobalForms() {
    const { world, physics, spawn } = state.gameConfig;

    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
    };
    const setCheck = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.checked = !!val;
    };

    setVal('wCamPitch', world.camPitch ?? 0);
    setVal('wCamYaw', world.camYaw ?? 0);
    setVal('wCamRoll', world.camRoll ?? 0);
    setVal('wFov', world.fov);
    setVal('wCamHeight', world.camHeight);
    setVal('wHorizonRatio', world.horizonRatio);
    setVal('wMaxZ', world.maxZ);
    setVal('wLaneWidth', world.laneWidth);
    setVal('wTileDepth', world.tileDepth);
    setVal('wLaneCount', String(world.laneCount));
    setVal('wWallHeight', world.wallHeight ?? 280);
    setCheck('wShowWalls', world.showWalls !== false);
    setCheck('wShowCeiling', world.showCeiling !== false);
    setVal('wFloorQuality', world.floorQuality);
    setVal('wBgColor', world.bgColor);
    setVal('wFogColor', world.fogColor);

    setVal('pBaseSpeed', physics.baseSpeed);
    setVal('pMaxSpeed', physics.maxSpeed);
    setVal('pSpeedGrowth', physics.speedGrowth);
    setVal('pScoreMult', physics.scoreMult);
    setVal('pJumpForce', physics.jumpForce);
    setVal('pGravity', physics.gravity);
    setVal('pFastFall', physics.fastFall);
    setVal('pSlideDuration', physics.slideDuration);
    setVal('pLaneLerp', physics.laneLerp);
    setVal('pSwipeThreshold', physics.swipeThreshold);

    setVal('sSpawnDist', spawn.spawnDist);
    setVal('sDoubleObsChance', spawn.doubleObsChance);
    setVal('sBonusChance', spawn.bonusChance);
    setVal('sCollisionDepth', spawn.collisionDepth);
    setVal('cfgFps', state.gameConfig.fps);
    setVal('sShadowAlpha', spawn.shadowAlpha);
    setCheck('cfgShowHitboxes', state.gameConfig.showHitboxes);
    setCheck('sGodMode', spawn.godMode);
}

function bindGlobalSettingsEvents() {
    const bindGroup = (groupName, list) => {
        if (!Array.isArray(list)) return;
        list.forEach(([id, prop, parser]) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('input', e => {
                state.gameConfig[groupName][prop] = parser(e.target);
                if (groupName === 'world') {
                    resizeFloorBuffer();
                    livePreviews.renderWorldViewport();
                } else if (groupName === 'spawn') {
                    livePreviews.renderSpawnViewport();
                }
            });
        });
    };

    bindGroup('world', [
        ['wCamPitch', 'camPitch', el => Math.min(75, Math.max(-75, parseFloat(el.value) || 0))],
        ['wCamYaw', 'camYaw', el => Math.min(75, Math.max(-75, parseFloat(el.value) || 0))],
        ['wCamRoll', 'camRoll', el => Math.min(60, Math.max(-60, parseFloat(el.value) || 0))],
        ['wFov', 'fov', el => Math.max(50, parseFloat(el.value) || 320)],
        ['wCamHeight', 'camHeight', el => Math.max(0.1, parseFloat(el.value) || 0.42)],
        ['wHorizonRatio', 'horizonRatio', el => Math.min(0.85, Math.max(0.05, parseFloat(el.value) || 0.48))],
        ['wMaxZ', 'maxZ', el => Math.max(300, parseInt(el.value, 10) || 2100)],
        ['wLaneWidth', 'laneWidth', el => Math.max(40, parseInt(el.value, 10) || 140)],
        ['wTileDepth', 'tileDepth', el => Math.max(20, parseInt(el.value, 10) || 140)],
        ['wLaneCount', 'laneCount', el => parseInt(el.value, 10) || 3],
        ['wWallHeight', 'wallHeight', el => Math.max(80, parseInt(el.value, 10) || 280)],
        ['wShowWalls', 'showWalls', el => el.checked],
        ['wShowCeiling', 'showCeiling', el => el.checked],
        ['wFloorQuality', 'floorQuality', el => Math.min(1, Math.max(0.15, parseFloat(el.value) || 0.45))],
        ['wBgColor', 'bgColor', el => el.value],
        ['wFogColor', 'fogColor', el => el.value]
    ]);

    bindGroup('physics', [
        ['pBaseSpeed', 'baseSpeed', el => Math.max(1, parseFloat(el.value) || 15)],
        ['pMaxSpeed', 'maxSpeed', el => Math.max(1, parseFloat(el.value) || 34)],
        ['pSpeedGrowth', 'speedGrowth', el => Math.max(0, parseFloat(el.value) || 0)],
        ['pScoreMult', 'scoreMult', el => Math.max(0.001, parseFloat(el.value) || 0.05)],
        ['pJumpForce', 'jumpForce', el => Math.max(1, parseFloat(el.value) || 22)],
        ['pGravity', 'gravity', el => Math.max(0.05, parseFloat(el.value) || 1.3)],
        ['pFastFall', 'fastFall', el => Math.max(1, parseFloat(el.value) || 26)],
        ['pSlideDuration', 'slideDuration', el => Math.max(1, parseInt(el.value, 10) || 35)],
        ['pLaneLerp', 'laneLerp', el => Math.min(1, Math.max(0.02, parseFloat(el.value) || 0.25))],
        ['pSwipeThreshold', 'swipeThreshold', el => Math.max(5, parseInt(el.value, 10) || 25)]
    ]);

    bindGroup('spawn', [
        ['sSpawnDist', 'spawnDist', el => Math.max(100, parseInt(el.value, 10) || 650)],
        ['sDoubleObsChance', 'doubleObsChance', el => Math.min(1, Math.max(0, parseFloat(el.value) || 0))],
        ['sBonusChance', 'bonusChance', el => Math.min(1, Math.max(0, parseFloat(el.value) || 0))],
        ['sCollisionDepth', 'collisionDepth', el => Math.max(5, parseInt(el.value, 10) || 25)],
        ['sShadowAlpha', 'shadowAlpha', el => Math.min(1, Math.max(0, parseFloat(el.value) || 0))],
        ['sGodMode', 'godMode', el => el.checked]
    ]);

    const fpsEl = document.getElementById('cfgFps');
    if (fpsEl) {
        fpsEl.addEventListener('input', e => {
            state.gameConfig.fps = Math.max(1, parseInt(e.target.value, 10) || 10);
            state.floorCacheDirty = true;
        });
    }

    const hbEl = document.getElementById('cfgShowHitboxes');
    if (hbEl) {
        hbEl.addEventListener('change', e => {
            state.gameConfig.showHitboxes = e.target.checked;
        });
    }

    document.getElementById('resetProgressBtn')?.addEventListener('click', async () => {
        if (!confirm('Обнулить рекорды и монеты в data/save.json?')) return;
        state.saveData = { highScore: 0, coins: 0, runs: 0 };
        await ProjectStorage.writeSave(state.saveData);
        document.getElementById('highscore').textContent = 0;
        document.getElementById('coins').textContent = 0;
    });

    document.getElementById('resetConfigBtn')?.addEventListener('click', async () => {
        if (!confirm('Сбросить параметры мира, физики и спавна на стандартные?')) return;
        state.gameConfig.world = { ...DEFAULT_WORLD };
        state.gameConfig.physics = { ...DEFAULT_PHYSICS };
        state.gameConfig.spawn = { ...DEFAULT_SPAWN };
        resizeFloorBuffer();
        fillGlobalForms();
        livePreviews.renderWorldViewport();
        livePreviews.renderSpawnViewport();
        await ProjectStorage.writeConfig(state.gameConfig);
    });
}
