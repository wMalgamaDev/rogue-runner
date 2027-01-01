import { state, ensureFullConfig } from './state.js';
import { buildDefaultConfig } from './schema.js';
import { ProjectStorage } from './storage.js';

function bindTwoStepReset(btnId, defaultLabel, onConfirm) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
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
}

export function bindDevStorageActions({ onConfigReset }) {
    document.getElementById('cfgFps')?.addEventListener('input', e => {
        state.gameConfig.fps = Math.max(1, parseInt(e.target.value, 10) || 10);
    });

    document.getElementById('cfgShowHitboxes')?.addEventListener('change', e => {
        state.gameConfig.showHitboxes = e.target.checked;
    });

    const saveBtn = document.getElementById('saveDevBtn');
    saveBtn?.addEventListener('click', async () => {
        await ProjectStorage.writeConfig(state.gameConfig);
        if (state.texts) await ProjectStorage.writeTexts(state.texts);
        saveBtn.textContent = 'СОХРАНЕНО В CONFIG.JSON!';
        setTimeout(() => { saveBtn.textContent = 'СОХРАНИТЬ ВСЁ В CONFIG.JSON'; }, 1400);
    });

    bindTwoStepReset('resetProgressBtn', 'СБРОС SAVE.JSON', async () => {
        state.saveData = { highScore: 0, coins: 0, runs: 0, hp: 0 };
        await ProjectStorage.writeSave(state.saveData);
        document.getElementById('highscore').textContent = 0;
        document.getElementById('coins').textContent = 0;
        const hpEl = document.getElementById('hp');
        if (hpEl) hpEl.textContent = 0;
    });

    bindTwoStepReset('resetConfigBtn', 'СБРОС CONFIG.JSON', async () => {
        const keepAtlas = state.gameConfig?.atlasFile || '';
        const keepFont = state.gameConfig?.fontFile || '';
        const keepFontScale = state.gameConfig?.fontScale ?? 100;
        let customDef = null;
        try { customDef = await ProjectStorage.readDefaultConfig(); } catch (_) {}
        const fresh = ensureFullConfig(customDef || buildDefaultConfig());
        if (!fresh.atlasFile) fresh.atlasFile = keepAtlas;
        if (!fresh.fontFile) fresh.fontFile = keepFont;
        fresh.fontScale = keepFontScale;
        state.gameConfig = fresh;
        state.textureRevision++;
        await ProjectStorage.writeConfig(state.gameConfig);
        onConfigReset?.();
    });

    bindTwoStepReset('setDefaultConfigBtn', '★ ЗАДАТЬ ТЕКУЩИЙ КОНФИГ КАК ДЕФОЛТ', async () => {
        await ProjectStorage.writeConfig(state.gameConfig);
        await ProjectStorage.writeDefaultConfig(state.gameConfig);
    });
}
