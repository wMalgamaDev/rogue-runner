import { state, ensureFullConfig, loadAtlasImage } from './state.js';
import { ProjectStorage } from './storage.js';
import { initGameEngine, resizeGameCanvas } from './game.js';
import { initDevMenu, refreshDevMenu } from './devMenu.js';

const appShell = document.getElementById('appShell');
const canvas = document.getElementById('gameCanvas');
const highScoreEl = document.getElementById('highscore');
const coinsEl = document.getElementById('coins');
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
    overlay: document.getElementById('overlay'),
    titleEl: document.getElementById('title'),
    statsEl: document.getElementById('stats'),
    startBtn
});

initDevMenu();

startBtn.disabled = true;
startBtn.textContent = 'ЗАГРУЗКА...';

Promise.all([
    ProjectStorage.loadSave().catch(() => ({ highScore: 0, coins: 0, runs: 0 })),
    ProjectStorage.loadConfig().catch(() => ({})),
    ProjectStorage.listAtlases().catch(() => ({ files: [] }))
]).then(([sData, rawCfg, atlasesRes]) => {
    state.saveData = sData || { highScore: 0, coins: 0, runs: 0 };
    state.gameConfig = ensureFullConfig(rawCfg || {});
    state.atlasFilesList = atlasesRes?.files || [];

    if (!state.gameConfig.atlasFile && state.atlasFilesList.length > 0) {
        state.gameConfig.atlasFile = state.atlasFilesList[0];
    }

    highScoreEl.textContent = state.saveData.highScore;
    coinsEl.textContent = state.saveData.coins;

    resizeGameCanvas();
    refreshDevMenu();
    loadAtlasImage(state.gameConfig.atlasFile, () => refreshDevMenu());

    startBtn.disabled = false;
    startBtn.textContent = 'ИГРАТЬ';
});
