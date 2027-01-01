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
    const vh = Math.floor(window.visualViewport?.height || window.innerHeight);
    if (vh > 0) {
        document.documentElement.style.setProperty('--app-h', `${vh}px`);
    }
    const rect = appShell ? appShell.getBoundingClientRect() : { width: window.innerWidth, height: vh };
    state.width = Math.max(1, Math.floor(rect.width));
    state.height = Math.max(1, Math.floor(rect.height));
    resizeGameCanvas();
}

function scheduleViewportSync() {
    handleResize();
    requestAnimationFrame(handleResize);
    setTimeout(handleResize, 120);
    setTimeout(handleResize, 320);
}

window.addEventListener('resize', scheduleViewportSync);
window.addEventListener('orientationchange', scheduleViewportSync);
document.addEventListener('fullscreenchange', scheduleViewportSync);
window.visualViewport?.addEventListener('resize', scheduleViewportSync);
scheduleViewportSync();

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


const loadingScreen = document.getElementById('loadingScreen');
const loaderBarFill = document.getElementById('loaderBarFill');
const loaderStatusText = document.getElementById('loaderStatusText');

function setLoaderProgress(pct, text) {
    if (loaderBarFill) loaderBarFill.style.width = `${pct}%`;
    if (loaderStatusText && text) loaderStatusText.textContent = text;
}

startBtn.disabled = true;
startBtn.textContent = t('menu_loading');
setLoaderProgress(25, 'Загрузка конфигурации...');

Promise.all([
    ProjectStorage.loadSave().catch(() => ({ highScore: 0, coins: 0, runs: 0, hp: 0 })),
    ProjectStorage.loadConfig().catch(() => ({})),
    ProjectStorage.loadTexts().catch(() => ({})),
    ProjectStorage.listAtlases().catch(() => ({ files: [] })),
    ProjectStorage.listFonts().catch(() => ({ files: [] }))
]).then(async ([sData, rawCfg, rawTexts, atlasesRes, fontsRes]) => {
    setLoaderProgress(60, 'Применение текстов и шрифтов...');
    state.saveData = normalizeSaveData(sData);
    state.gameConfig = ensureFullConfig(rawCfg || {});
    state.texts = ensureFullTexts(rawTexts || {});
    applyStaticTexts();
    state.atlasFilesList = atlasesRes?.files || [];
    state.fontFilesList = fontsRes?.files || [];

    if (!state.gameConfig.atlasFile && state.atlasFilesList.length > 0) {
        state.gameConfig.atlasFile = state.atlasFilesList[0];
    }

    const fontReady = applyGameFont(state.gameConfig.fontFile);
    const atlasReady = new Promise(resolve => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        loadAtlasImage(state.gameConfig.atlasFile, () => {
            refreshDevMenu();
            finish();
        });
        setTimeout(finish, 1500);
    });

    await Promise.all([fontReady, atlasReady]);
    setLoaderProgress(100, t('menu_loading'));

    highScoreEl.textContent = state.saveData.highScore;
    coinsEl.textContent = state.saveData.coins;
    if (hpEl) hpEl.textContent = state.saveData.hp;
    refreshShop();

    resizeGameCanvas();
    refreshDevMenu();

    startBtn.disabled = false;
    startBtn.textContent = t('menu_play');

    requestAnimationFrame(() => {
        if (loadingScreen) {
            loadingScreen.classList.add('fade-out');
            setTimeout(() => loadingScreen.classList.add('hidden'), 260);
        }
    });
});
