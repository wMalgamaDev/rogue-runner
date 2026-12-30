import { state, loadAtlasImage } from './state.js';
import { ProjectStorage } from './storage.js';
import { resizeFloorBuffer } from './renderer3d.js';
import { initGameEngine } from './game.js';
import { initDevMenu, refreshDevMenu, drawAtlasEditor, drawEntityPreview } from './devMenu.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const highScoreEl = document.getElementById('highscore');
const coinsEl = document.getElementById('coins');

function handleResize() {
    state.width = canvas.width = window.innerWidth;
    state.height = canvas.height = window.innerHeight;
    state.horizonY = Math.floor(state.height * 0.36);
    ctx.imageSmoothingEnabled = false;
    resizeFloorBuffer();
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
    startBtn: document.getElementById('startBtn')
});

initDevMenu();

Promise.all([
    ProjectStorage.loadSave(),
    ProjectStorage.loadConfig(),
    ProjectStorage.listAtlases()
]).then(([sData, cfg, atlasesRes]) => {
    state.saveData = sData;
    state.gameConfig = cfg;
    state.atlasFilesList = atlasesRes.files || [];

    if (!state.gameConfig.atlasFile && state.atlasFilesList.length > 0) {
        state.gameConfig.atlasFile = state.atlasFilesList[0];
    }

    highScoreEl.textContent = state.saveData.highScore;
    coinsEl.textContent = state.saveData.coins;

    refreshDevMenu();
    loadAtlasImage(state.gameConfig.atlasFile, () => {
        drawAtlasEditor();
        drawEntityPreview();
    });
});
