import { FontFileManager } from './fontLoader.js';
import { state } from './state.js';
import { pauseGame, isRunActive } from './game.js';
import { ENTITY_KINDS, createEntityTemplate } from './schema.js';
import { buildSchemaSections, syncSchemaInputs } from './devSchemaForm.js';
import { bindDevStorageActions } from './devStorageActions.js';
import { AtlasFileManager } from './devAtlasManager.js';
import { AtlasCanvasEditor } from './devAtlasCanvas.js';
import { DevLivePreviews } from './devPreviews.js';
import { AttackPatternEditor } from './devPatternEditor.js';
import { ProjectileTrajectoryEditor } from './devProjectileEditor.js';
import { PlacementRulesEditor } from './devPlacementEditor.js';
import { mountCustomColorPicker } from './devColorPicker.js';
import { GlowOrbitViewport } from './devGlowViewport.js';
import { initDevSubTabs, switchToSubTab } from './devUiLayout.js';
import { buildTextsEditor } from './devTextsEditor.js';

let selectedEntityKey = 'player_run';
let atlasManager = null;
let fontManager = null;
let atlasCanvas = null;
let livePreviews = null;
let patternEditor = null;
let projTrajEditor = null;
let placementEditor = null;
let glowViewport = null;
let entGlowPicker = null;
let textsEditor = null;

export function initDevMenu(onClose = null) {
    atlasCanvas = new AtlasCanvasEditor(() => state.gameConfig?.entities[selectedEntityKey]);
    fontManager = new FontFileManager();
    atlasManager = new AtlasFileManager(() => {
        atlasCanvas.drawAtlas();
        atlasCanvas.drawPreview();
    });
    livePreviews = new DevLivePreviews();
    patternEditor = new AttackPatternEditor({
        onPreviewChange: (patKey, enemyKey) => {
            livePreviews.setCombatPreviewTarget(patKey, enemyKey);
            livePreviews.renderCombatViewport(0);
        },
        onJumpToProjectile: () => {
            const newKey = `custom_projectile_${Date.now()}`;
            state.gameConfig.entities[newKey] = createEntityTemplate('projectile', 'Новый проджектайл', true);
            selectedEntityKey = newKey;
            atlasCanvas.selectedFrameIndex = 0;
            document.querySelector('.tab-btn[data-tab="tabEntities"]')?.click();
            switchToSubTab('subEntParams');
            populateEntitySelect();
        }
    });
    patternEditor.init();
    livePreviews.onSimClockTick = (t, active) => {
        if (patternEditor?.timeline) patternEditor.timeline.setCursor(t, active);
    };
    projTrajEditor = new ProjectileTrajectoryEditor({
        getEntity: () => state.gameConfig?.entities?.[selectedEntityKey],
        onChange: () => {
            livePreviews.restartProjectileSim();
            livePreviews.renderProjectileViewport(0);
        },
        onRestartPreview: () => {
            livePreviews.restartProjectileSim();
            livePreviews.renderProjectileViewport(0);
        }
    });
    projTrajEditor.init();
    placementEditor = new PlacementRulesEditor({
        getEntity: () => state.gameConfig?.entities?.[selectedEntityKey],
        onChange: () => {
            state.textureRevision++;
            const cur = state.gameConfig?.entities?.[selectedEntityKey];
            syncGlowRuleSelect(cur);
            if (cur?.glow && glowViewport) glowViewport.render();
        }
    });
    placementEditor.init();
    glowViewport = new GlowOrbitViewport(
        document.getElementById('glowPreviewCanvas'),
        () => state.gameConfig?.entities?.[selectedEntityKey]
    );
    const glowCpHost = document.getElementById('entGlowColorPicker');
    if (glowCpHost) {
        entGlowPicker = mountCustomColorPicker(glowCpHost, '#ffe4a0', (hex) => {
            const ent = state.gameConfig?.entities?.[selectedEntityKey];
            if (!ent) return;
            ent.glowColor = hex;
            atlasCanvas.drawPreview();
            glowViewport?.render();
        });
    }

    buildKindSelect();
    buildSchemaSections('world', 'worldSettingsContainer', () => livePreviews.renderWorldViewport());
    buildSchemaSections('physics', 'physicsSettingsContainer');
    buildSchemaSections('combat', 'combatSettingsContainer');
    buildSchemaSections('spawn', 'spawnSettingsContainer', () => livePreviews.renderSpawnViewport());
    textsEditor = buildTextsEditor('textsEditorContainer', onClose);

    setupTabs(onClose);
    initDevSubTabs((subId) => {
        if (subId === 'subEntAtlas') {
            atlasCanvas.drawAtlas();
            atlasCanvas.drawPreview();
        } else if (subId === 'subEntParams') {
            atlasCanvas.drawPreview();
            livePreviews.renderProjectileViewport(0);
        } else if (subId === 'subCombatPatterns' || subId === 'combatViewportBox') {
            livePreviews.renderCombatViewport(0);
        } else if (subId === 'worldViewportBox') {
            livePreviews.renderWorldViewport();
        } else if (subId === 'spawnViewportBox') {
            livePreviews.renderSpawnViewport();
        }
    });
    bindEntityEvents();
    attachPixelSteppers();
    bindDevStorageActions({
        onConfigReset: () => {
            refreshDevMenu();
            livePreviews.renderWorldViewport();
            livePreviews.renderSpawnViewport();
        }
    });
}

export function refreshDevMenu() {
    if (!state.gameConfig) return;
    atlasManager.renderSelect();
    if (fontManager) fontManager.renderSelect();
    populateEntitySelect();
    syncSchemaInputs();
    if (textsEditor) textsEditor.refresh();
    if (patternEditor) patternEditor.refresh();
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

function setupTabs(onClose = null) {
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
            } else if (btn.dataset.tab === 'tabCombat') {
                if (patternEditor) patternEditor.refresh();
                livePreviews.renderCombatViewport(0);
            } else if (btn.dataset.tab === 'tabSpawn') {
                livePreviews.renderSpawnViewport();
            }
        });
    });

    const devModal = document.getElementById('devModal');
    let wasRunActiveBeforeDev = false;
    document.getElementById('openDevBtn').addEventListener('click', () => {
        wasRunActiveBeforeDev = isRunActive();
        state.isPlaying = false;
        refreshDevMenu();
        devModal.classList.remove('hidden');
        livePreviews.start();
    });

    document.getElementById('closeDevBtn').addEventListener('click', () => {
        livePreviews.stop();
        if (glowViewport) glowViewport.dispose();
        devModal.classList.add('hidden');
        if (onClose) onClose();
        if (wasRunActiveBeforeDev) {
            wasRunActiveBeforeDev = false;
            pauseGame();
        }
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
    const destrBlock = document.getElementById('destructibleSettingsBlock');
    if (destrBlock) {
        destrBlock.style.display = ent.kind === 'destructible' ? 'block' : 'none';
        if (ent.kind === 'destructible') {
            document.getElementById('entDestrCoins').value = ent.rewardCoins ?? 2;
            document.getElementById('entDestrScore').value = ent.rewardScore ?? 25;
            document.getElementById('entDestrTapTiles').value = ent.tapTiles ?? 5;
            document.getElementById('entDestrDamage').checked = ent.damageOnHit !== false;
        }
    }
    document.getElementById('enemySettingsBlock').style.display = ent.kind === 'enemy' ? 'block' : 'none';
    document.getElementById('projectileSettingsBlock').style.display = ent.kind === 'projectile' ? 'block' : 'none';
    if (ent.kind === 'enemy') {
        document.getElementById('entMaxHp').value = ent.maxHp ?? 3;
        document.getElementById('entAttackInterval').value = ent.attackInterval ?? 1.4;
        document.getElementById('entProjectileSpeed').value = ent.projectileSpeed ?? 22;
        document.getElementById('entRewardCoins').value = ent.rewardCoins ?? 10;
        renderEnemyPatternsCheckboxes(selectedEntityKey, ent);
    }
    if (ent.kind === 'projectile') {
        document.getElementById('entProjBehavior').value = ent.projBehavior || 'dodge';
        document.getElementById('entProjSpeedMult').value = ent.speedMult ?? 1;
        if (projTrajEditor) projTrajEditor.render();
        if (livePreviews) {
            livePreviews.setProjectilePreviewTarget(selectedEntityKey);
            livePreviews.renderProjectileViewport(0);
        }
    }
    const surfaceHint = document.getElementById('surfaceVariationHint');
    if (surfaceHint) surfaceHint.style.display = meta.isSurface ? 'block' : 'none';

    const glowBlock = document.getElementById('glowSettingsBlock');
    if (glowBlock) glowBlock.style.display = meta.isSurface ? 'none' : 'block';
    const previewSec = document.getElementById('entityPreviewSection');
    if (previewSec) previewSec.style.display = meta.isSurface ? 'none' : 'block';

    document.getElementById('entGlow').checked = !!ent.glow;
    document.getElementById('glowPointFields').style.display = ent.glow ? 'block' : 'none';
    if (entGlowPicker) entGlowPicker.setValue(ent.glowColor || '#ffe4a0');
    document.getElementById('entGlowIntensity').value = ent.glowIntensity ?? 1;
    document.getElementById('entGlowX').value = ent.glowX ?? 0;
    document.getElementById('entGlowY').value = ent.glowY ?? 40;
    document.getElementById('entGlowZ').value = ent.glowZ ?? 0;
    syncGlowRuleSelect(ent);
    if (ent.glow && glowViewport) glowViewport.render();

    const combatSpawnRow = document.getElementById('spawnDuringCombatRow');
    const canFixGrid = meta.hasSpawnWeight && ent.kind !== 'enemy' && ent.kind !== 'projectile';
    if (combatSpawnRow) {
        combatSpawnRow.style.display = canFixGrid ? 'flex' : 'none';
        const cb = document.getElementById('entSpawnDuringCombat');
        if (cb) cb.checked = typeof ent.spawnDuringCombat === 'boolean' ? ent.spawnDuringCombat : (ent.kind === 'decor');
    }
    const fixedBlock = document.getElementById('surfaceFixedBlock');
    if (fixedBlock) {
        fixedBlock.style.display = canFixGrid ? 'block' : 'none';
        if (canFixGrid) {
            const mode = ent.tilePlacement || 'random';
            document.getElementById('entTilePlacement').value = mode;
            document.getElementById('surfaceFixedFields').style.display = mode === 'fixed' ? 'block' : 'none';
            const pxHint = document.getElementById('fixedPixelHint');
            if (pxHint) pxHint.style.display = meta.isSurface ? 'none' : 'block';
            if (placementEditor) placementEditor.render();
        }
    }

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

    document.getElementById('syncPixelScaleBtn')?.addEventListener('click', () => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        const fr = ent?.frames?.[atlasCanvas.selectedFrameIndex];
        if (!fr) return;
        const wCfg = state.gameConfig.world || {};
        const tileW = Number(wCfg.laneWidth) || 140;
        const floorEnt = Object.values(state.gameConfig.entities).find(e => e.kind === 'floor' && e.frames?.length > 0);
        const tileFrW = floorEnt?.frames?.[0]?.w || 16;
        const ppu = tileW / Math.max(1, tileFrW);

        ent.scale = 1;
        ent.drawW = Math.round(fr.w * ppu);
        ent.drawH = Math.round(fr.h * ppu);
        if (ENTITY_KINDS[ent.kind]?.hasHitbox) {
            ent.hitW = Math.round(ent.drawW * 0.75);
            ent.hitH = Math.round(ent.drawH * 0.85);
        }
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
        ['entRewardCoins', 'rewardCoins', 'int'],
        ['entDestrCoins', 'rewardCoins', 'int'],
        ['entDestrScore', 'rewardScore', 'int'],
        ['entDestrTapTiles', 'tapTiles', 'float'],
        ['entProjSpeedMult', 'speedMult', 'float'],
        ['entGlowIntensity', 'glowIntensity', 'float'],
        ['entGlowX', 'glowX', 'int'],
        ['entGlowY', 'glowY', 'int'],
        ['entGlowZ', 'glowZ', 'int']
    ];
    document.getElementById('jumpToPatternsBtn')?.addEventListener('click', () => {
        document.querySelector('.tab-btn[data-tab="tabCombat"]')?.click();
        switchToSubTab('subCombatPatterns');
    });
    document.getElementById('entGlow').addEventListener('change', e => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        if (!ent) return;
        ent.glow = e.target.checked;
        document.getElementById('glowPointFields').style.display = ent.glow ? 'block' : 'none';
        if (placementEditor) placementEditor.render();
        atlasCanvas.drawPreview();
        if (ent.glow && glowViewport) glowViewport.render();
    });
    document.getElementById('glowPreviewRuleSelect')?.addEventListener('change', (e) => {
        if (!glowViewport) return;
        glowViewport.ruleIndex = parseInt(e.target.value, 10);
        glowViewport.render();
    });
    document.getElementById('entTilePlacement').addEventListener('change', e => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        if (!ent) return;
        ent.tilePlacement = e.target.value;
        document.getElementById('surfaceFixedFields').style.display = ent.tilePlacement === 'fixed' ? 'block' : 'none';
        state.textureRevision++;
        syncGlowRuleSelect(ent);
        if (ent.glow && glowViewport) glowViewport.render();
    });
    document.getElementById('entSpawnDuringCombat')?.addEventListener('change', e => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        if (!ent) return;
        ent.spawnDuringCombat = e.target.checked;
        state.textureRevision++;
    });
    document.getElementById('entDestrDamage')?.addEventListener('change', e => {
        const ent = state.gameConfig.entities[selectedEntityKey];
        if (ent) ent.damageOnHit = e.target.checked;
    });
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
            if (ent.glow && glowViewport && (prop === 'glowIntensity' || prop === 'glowX' || prop === 'glowY' || prop === 'glowZ' || prop === 'scale' || prop === 'drawW' || prop === 'drawH')) {
                glowViewport.render();
            }
        });
    });
}

function renderEnemyPatternsCheckboxes(enemyKey, ent) {
    const box = document.getElementById('enemyPatternsList');
    if (!box) return;
    const patterns = state.gameConfig?.attackPatterns || {};
    const keys = Object.keys(patterns);
    if (keys.length === 0) {
        box.innerHTML = '<span class="hint" style="margin:0;">Паттерны ещё не созданы (вкладка БОЙ)</span>';
        return;
    }
    if (!Array.isArray(ent.patternKeys)) {
        ent.patternKeys = keys.filter(k => !patterns[k].enemyKey || patterns[k].enemyKey === enemyKey);
    }
    box.innerHTML = '';
    for (const pKey of keys) {
        const pat = patterns[pKey];
        const row = document.createElement('label');
        row.style.cssText = 'display:flex; align-items:center; gap:6px; font-size:11px; color:#e5e5e5; background:#131313; padding:5px 7px; border-radius:4px; border:1px solid #2b2b2b; cursor:pointer;';
        const checked = ent.patternKeys.includes(pKey);
        row.innerHTML = `<input type="checkbox" ${checked ? 'checked' : ''}> <span>${pat.label || pKey}</span>`;
        row.querySelector('input').addEventListener('change', (e) => {
            const set = new Set(ent.patternKeys || []);
            if (e.target.checked) set.add(pKey);
            else set.delete(pKey);
            ent.patternKeys = Array.from(set);
        });
        box.appendChild(row);
    }
}

function syncGlowRuleSelect(ent) {
    const sel = document.getElementById('glowPreviewRuleSelect');
    if (!sel || !glowViewport) return;
    const rules = (ent?.tilePlacement === 'fixed' && Array.isArray(ent.placementRules)) ? ent.placementRules : [];
    let opts = '<option value="-1">Базовая точка объекта</option>';
    rules.forEach((r, i) => {
        opts += `<option value="${i}">Правило #${i + 1} (X:${r.glowX ?? ent.glowX ?? 0}, Y:${r.glowY ?? ent.glowY ?? 40}, Z:${r.glowZ ?? ent.glowZ ?? 0})</option>`;
    });
    sel.innerHTML = opts;
    if (glowViewport.ruleIndex >= rules.length) glowViewport.ruleIndex = -1;
    sel.value = String(glowViewport.ruleIndex);
}

function attachPixelSteppers() {
    const ids = ['entDrawX', 'entDrawY', 'entHitX', 'entHitY'];
    for (const id of ids) {
        const inp = document.getElementById(id);
        if (!inp || inp.parentElement.querySelector('.px-step-bar')) continue;
        const bar = document.createElement('div');
        bar.className = 'px-step-bar';
        bar.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:2px; margin-top:2px;';
        bar.innerHTML = '<button type="button" class="small-btn" style="padding:2px 0; font-size:10px;">-1</button><button type="button" class="small-btn" style="padding:2px 0; font-size:10px;">+1</button>';
        const [btnDec, btnInc] = bar.querySelectorAll('button');
        btnDec.addEventListener('click', () => {
            inp.value = (parseInt(inp.value, 10) || 0) - 1;
            inp.dispatchEvent(new Event('input'));
        });
        btnInc.addEventListener('click', () => {
            inp.value = (parseInt(inp.value, 10) || 0) + 1;
            inp.dispatchEvent(new Event('input'));
        });
        inp.parentElement.appendChild(bar);
    }
}
