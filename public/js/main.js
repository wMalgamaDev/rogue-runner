import { applyGameFont } from './fontLoader.js';
import { state, ensureFullConfig, loadAtlasImage } from './state.js';
import { ProjectStorage } from './storage.js';
import { initGameEngine, resizeGameCanvas } from './game.js';
import { initDevMenu, refreshDevMenu } from './devMenu.js';
import { initShop, normalizeSaveData } from './shop.js';
import { ensureFullTexts, applyStaticTexts, t } from './texts.js';

const appShell = document.getElementById('appShell');
const canvas = document.getElementById('gameCanvas');
const highScoreEl = document.getElementById('highscore');
const coinsEl = document.getElementById('coins');
const hpEl = document.getElementById('hp');
const startBtn = document.getElementById('startBtn');

function handleResize() {
    const rect = appShell ? appShell.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    state.width = Math.max(1, Math.floor(rect.width));
    state.height = Math.max(1, Math.floor(rect.height));
    resizeGameCanvas();
}

window.addEventListener('resize', handleResize);
handleResize();

initGameEngine({
    canvas,
    scoreEl: document.getElementById('score'),
    highScoreEl,
    coinsEl,
    hpEl,
    overlay: document.getElementById('overlay'),
    titleEl: document.getElementById('title'),
    statsEl: document.getElementById('stats'),
    startBtn
});

const { refreshShop } = initShop({
    onSaveUpdated: () => {
        coinsEl.textContent = state.saveData.coins;
        if (hpEl) hpEl.textContent = state.saveData.hp;
    }
});
initDevMenu(() => refreshShop());


startBtn.disabled = true;
startBtn.textContent = t('menu_loading');

Promise.all([
    ProjectStorage.loadSave().catch(() => ({ highScore: 0, coins: 0, runs: 0, hp: 0 })),
    ProjectStorage.loadConfig().catch(() => ({})),
    ProjectStorage.loadTexts().catch(() => ({})),
    ProjectStorage.listAtlases().catch(() => ({ files: [] })),
    ProjectStorage.listFonts().catch(() => ({ files: [] }))
]).then(([sData, rawCfg, rawTexts, atlasesRes, fontsRes]) => {
    state.saveData = normalizeSaveData(sData);
    state.gameConfig = ensureFullConfig(rawCfg || {});
    state.texts = ensureFullTexts(rawTexts || {});
    applyStaticTexts();
    state.atlasFilesList = atlasesRes?.files || [];
    state.fontFilesList = fontsRes?.files || [];
    applyGameFont(state.gameConfig.fontFile);

    if (!state.gameConfig.atlasFile && state.atlasFilesList.length > 0) {
        state.gameConfig.atlasFile = state.atlasFilesList[0];
    }

    highScoreEl.textContent = state.saveData.highScore;
    coinsEl.textContent = state.saveData.coins;
    if (hpEl) hpEl.textContent = state.saveData.hp;
    refreshShop();

    resizeGameCanvas();
    refreshDevMenu();
    loadAtlasImage(state.gameConfig.atlasFile, () => refreshDevMenu());

    startBtn.disabled = false;
    startBtn.textContent = t('menu_play');
});
