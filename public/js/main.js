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

let lastFullViewportH = 0;

function isKeyboardLikelyOpen() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
        const t = (el.type || 'text').toLowerCase();
        return t !== 'checkbox' && t !== 'radio' && t !== 'button' && t !== 'range' && t !== 'file' && t !== 'color';
    }
    return false;
}

function handleResize() {
    const layoutH = Math.floor(window.innerHeight || 0);
    const visualH = Math.floor(window.visualViewport?.height || layoutH);
    const kbdOpen = isKeyboardLikelyOpen();

    if (!kbdOpen) {
        lastFullViewportH = Math.max(layoutH, visualH);
    } else if (lastFullViewportH <= 0) {
        lastFullViewportH = Math.max(layoutH, visualH);
    }

    const activeH = kbdOpen ? Math.max(200, visualH) : lastFullViewportH;
    if (lastFullViewportH > 0) {
        document.documentElement.style.setProperty('--app-full-h', `${lastFullViewportH}px`);
    }
    if (activeH > 0) {
        document.documentElement.style.setProperty('--app-h', `${activeH}px`);
    }

    const rect = appShell ? appShell.getBoundingClientRect() : { width: window.innerWidth, height: activeH };
    state.width = Math.max(1, Math.floor(rect.width));
    state.height = Math.max(1, Math.floor(rect.height));
    if (!kbdOpen) {
        resizeGameCanvas();
    }
}

function scheduleViewportSync() {
    handleResize();
    requestAnimationFrame(handleResize);
    setTimeout(handleResize, 120);
    setTimeout(handleResize, 320);
}

window.addEventListener('resize', scheduleViewportSync);
document.addEventListener('focusin', scheduleViewportSync);
document.addEventListener('focusout', scheduleViewportSync);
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
let devMenuEnabled = false;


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
    ProjectStorage.loadConfig().catch(() => ({})),
    ProjectStorage.loadTexts().catch(() => ({})),
    ProjectStorage.listAtlases().catch(() => ({ files: [] })),
    ProjectStorage.listFonts().catch(() => ({ files: [] }))
]).then(async ([rawCfg, rawTexts, atlasesRes, fontsRes]) => {
    setLoaderProgress(60, 'Применение текстов и шрифтов...');
    const serverDevFlag = rawCfg?._devMenuAllowed;
    if (rawCfg && '_devMenuAllowed' in rawCfg) delete rawCfg._devMenuAllowed;
    state.gameConfig = ensureFullConfig(rawCfg || {});

    const cfgDevPort = Number(state.gameConfig.spawn?.devPort ?? 3000);
    const currentPort = Number(window.location.port || (window.location.protocol === 'https:' ? 443 : 80));
    const portMatches = !Number.isFinite(cfgDevPort) || cfgDevPort <= 0 || currentPort === cfgDevPort;
    devMenuEnabled = serverDevFlag !== false && portMatches;

    ProjectStorage.setSaveMode(!devMenuEnabled);
    const sData = await ProjectStorage.loadSave().catch(() => ({ highScore: 0, coins: 0, runs: 0, hp: 0 }));
    state.saveData = normalizeSaveData(sData);

    if (devMenuEnabled) {
        initDevMenu(() => refreshShop());
    } else {
        document.getElementById('openDevBtn')?.remove();
        document.getElementById('devModal')?.remove();
    }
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
            if (devMenuEnabled) refreshDevMenu();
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
    if (devMenuEnabled) refreshDevMenu();

    startBtn.disabled = false;
    startBtn.textContent = t('menu_play');

    requestAnimationFrame(() => {
        if (loadingScreen) {
            loadingScreen.classList.add('fade-out');
            setTimeout(() => loadingScreen.classList.add('hidden'), 260);
        }
    });
});
