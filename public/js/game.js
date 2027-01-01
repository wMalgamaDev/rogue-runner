import { state } from './state.js';
import { buildDefaultGroup } from './schema.js';
import { ProjectStorage } from './storage.js';
import { t } from './texts.js';
import { TunnelRenderer } from './renderer3d.js';
import { resetCombatState, isSpawningBlockedByEnemy, updateCombat, appendCombatRenderItems } from './combat.js';
import { spawnFixedGridRows } from './gridSpawner.js';
import { setupControls } from './input.js';
import { spawnRow, getPlayerStateKey, checkCollision } from './spawnerAndCollision.js';

let mainRenderer = null;
let scoreEl, highScoreEl, coinsEl, hpEl, overlay, titleEl, statsEl, startBtn;
const pauseBtn = document.getElementById('pauseBtn');
const pauseModal = document.getElementById('pauseModal');
const resumeBtn = document.getElementById('resumeBtn');
const pauseMenuBtn = document.getElementById('pauseMenuBtn');
let invulnTimer = 0;
let lastHpText = '';
let lastTimestamp = 0;
let lastFixedGridRow = { value: -1 };
let lastScoreText = '';
let lastCoinsText = '';
let fpsFrames = 0;
let fpsLastTime = 0;
let fpsWorkMs = 0;
const fpsEl = document.getElementById('fpsCounter');

export function initGameEngine(elements) {
    ({ scoreEl, highScoreEl, coinsEl, hpEl, overlay, titleEl, statsEl, startBtn } = elements);
    mainRenderer = new TunnelRenderer(elements.canvas);
    resizeGameCanvas();

    setupControls({ onPause: pauseGame, onResume: resumeGame, getPauseModal: () => pauseModal });
    startBtn.addEventListener('click', () => {
        if (state.gameConfig?.spawn?.fullscreenOnStart !== false && !document.fullscreenElement) {
            const el = document.documentElement;
            const reqFs = el.requestFullscreen || el.webkitRequestFullscreen;
            if (reqFs) reqFs.call(el).catch(() => {});
        }
        lastTimestamp = 0;
        startGame();
    });

    pauseBtn?.addEventListener('click', () => {
        if (state.isPlaying) pauseGame();
    });
    resumeBtn?.addEventListener('click', () => resumeGame());
    pauseMenuBtn?.addEventListener('click', () => returnToMenu());
}

export function resizeGameCanvas() {
    if (!mainRenderer) return;
    const scale = Math.max(0.25, Math.min(2, Number(state.gameConfig?.world?.renderScale) || 0.75));
    mainRenderer.renderer.setPixelRatio(scale);
    mainRenderer.resize(state.width, state.height);
}

export function isRunActive() {
    return Boolean(overlay && overlay.classList.contains('hidden'));
}

export function pauseGame() {
    if (!state.gameConfig || !isRunActive()) return;
    state.isPlaying = false;
    if (pauseBtn) pauseBtn.classList.add('hidden');
    if (pauseModal) pauseModal.classList.remove('hidden');
}

export function resumeGame() {
    if (!state.gameConfig || state.isPlaying || !isRunActive()) return;
    if (pauseModal) pauseModal.classList.add('hidden');
    if (pauseBtn) pauseBtn.classList.remove('hidden');
    state.isPlaying = true;
    lastTimestamp = 0;
    resizeGameCanvas();
    requestAnimationFrame(loop);
}

export function returnToMenu() {
    state.isPlaying = false;
    state.objects = [];
    resetCombatState();
    if (pauseModal) pauseModal.classList.add('hidden');
    if (pauseBtn) pauseBtn.classList.add('hidden');
    if (titleEl) titleEl.textContent = t('menu_title');
    if (statsEl) statsEl.textContent = t('menu_controls_hint');
    if (startBtn) startBtn.textContent = t('menu_play');
    if (overlay) overlay.classList.remove('hidden');
}

export function startGame() {
    if (!state.gameConfig) return;
    const phys = state.gameConfig.physics || buildDefaultGroup('physics');

    state.isPlaying = true;
    state.score = 0;
    state.sessionCoins = 0;
    state.speed = phys.baseSpeed;
    state.worldDistance = 0;
    state.objects = [];
    lastFixedGridRow.value = -1;
    if (lastFixedGridRow.ruleNextRows) lastFixedGridRow.ruleNextRows.clear();
    resetCombatState();

    state.player.lane = 0;
    state.player.x = 0;
    state.player.y = 0;
    state.player.vy = 0;
    state.player.isJumping = false;
    state.player.slideTimer = 0;
    invulnTimer = 0;
    lastHpText = '';

    overlay.classList.add('hidden');
    if (pauseModal) pauseModal.classList.add('hidden');
    if (pauseBtn) pauseBtn.classList.remove('hidden');
    requestAnimationFrame(loop);
}

async function gameOver() {
    state.isPlaying = false;
    if (pauseModal) pauseModal.classList.add('hidden');
    if (pauseBtn) pauseBtn.classList.add('hidden');
    const finalScore = Math.floor(state.score);
    state.saveData.runs += 1;
    state.saveData.coins += state.sessionCoins;
    if (finalScore > state.saveData.highScore) {
        state.saveData.highScore = finalScore;
    }

    highScoreEl.textContent = state.saveData.highScore;
    coinsEl.textContent = state.saveData.coins;
    if (hpEl) hpEl.textContent = state.saveData.hp ?? 0;
    await ProjectStorage.writeSave(state.saveData);

    titleEl.textContent = t('gameover_title');
    statsEl.textContent = t('gameover_stats', { score: finalScore, coins: state.sessionCoins, runs: state.saveData.runs });
    startBtn.textContent = t('gameover_retry');
    overlay.classList.remove('hidden');
}


function handlePlayerHit() {
    const currentHp = Math.max(0, Math.floor(Number(state.saveData?.hp) || 0));
    if (currentHp > 0) {
        state.saveData.hp = currentHp - 1;
        if (hpEl) hpEl.textContent = state.saveData.hp;
        lastHpText = String(state.saveData.hp);
        const invSec = Number(state.gameConfig?.physics?.hitInvulnSec);
        invulnTimer = Number.isFinite(invSec) ? Math.max(0, invSec) : 0.6;
        ProjectStorage.writeSave(state.saveData).catch(() => {});
        return false;
    }
    gameOver();
    return true;
}

function loop(timestamp) {
    if (!state.isPlaying) return;
    if (!lastTimestamp) {
        lastTimestamp = timestamp;
        fpsLastTime = timestamp;
        fpsFrames = 0;
    }
    const rawDt = Math.max(0, (timestamp - lastTimestamp) / 1000);
    const dt = Math.min(0.25, rawDt);
    lastTimestamp = timestamp;
    const step = dt * 60;
    state.animTime += dt;

    const { player } = state;
    const wCfg = state.gameConfig.world;
    const phys = state.gameConfig.physics;
    const sCfg = state.gameConfig.spawn;

    if (fpsEl) {
        const showFps = sCfg.showFps !== false;
        fpsEl.classList.toggle('hidden', !showFps);
        if (showFps) {
            fpsFrames++;
            if (timestamp - fpsLastTime >= 400) {
                const currentFps = Math.round((fpsFrames * 1000) / (timestamp - fpsLastTime));
                const avgMs = (fpsWorkMs / Math.max(1, fpsFrames)).toFixed(1);
                fpsEl.textContent = `FPS: ${currentFps} (${avgMs}ms)`;
                fpsFrames = 0;
                fpsWorkMs = 0;
                fpsLastTime = timestamp;
            }
        }
    }

    const runSpeed = state.speed;
    state.score += runSpeed * phys.scoreMult * step;
    state.worldDistance += runSpeed * step;
    if (!state.combat?.active) {
        state.speed = Math.min(phys.maxSpeed, phys.baseSpeed + state.score * phys.speedGrowth);
    }

    const nextScoreStr = String(Math.floor(state.score));
    if (nextScoreStr !== lastScoreText) {
        scoreEl.textContent = nextScoreStr;
        lastScoreText = nextScoreStr;
    }
    const nextCoinsStr = String(state.saveData.coins + state.sessionCoins);
    if (nextCoinsStr !== lastCoinsText) {
        coinsEl.textContent = nextCoinsStr;
        lastCoinsText = nextCoinsStr;
    }
    const nextHpStr = String(Math.max(0, Math.floor(Number(state.saveData.hp) || 0)));
    if (hpEl && nextHpStr !== lastHpText) {
        hpEl.textContent = nextHpStr;
        lastHpText = nextHpStr;
    }
    if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);

    const targetX = player.lane * wCfg.laneWidth;
    const lerpFactor = 1 - Math.pow(1 - Math.min(1, Math.max(0, phys.laneLerp)), step);
    player.x += (targetX - player.x) * lerpFactor;

    if (player.isJumping) {
        player.y += player.vy * step;
        player.vy -= phys.gravity * step;
        if (player.y <= 0) {
            player.y = 0;
            player.vy = 0;
            player.isJumping = false;
        }
    }
    if (player.slideTimer > 0) player.slideTimer = Math.max(0, player.slideTimer - step);

    const blockedByEnemy = isSpawningBlockedByEnemy();
    spawnFixedGridRows(lastFixedGridRow, blockedByEnemy);
    state.spawnTimer -= runSpeed * step;
    if (state.spawnTimer <= 0) {
        spawnRow(blockedByEnemy);
        const baseSpd = Math.max(1, Number(phys.baseSpeed) || 15);
        const speedRatio = Math.max(1, state.speed / baseSpd);
        const distScale = Number.isFinite(Number(sCfg.spawnSpeedScale)) ? Math.max(0, Number(sCfg.spawnSpeedScale)) : 1;
        state.spawnTimer += sCfg.spawnDist * (1 + (speedRatio - 1) * distScale);
    }

    const playerStateKey = getPlayerStateKey();
    const playerEnt = state.gameConfig.entities[playerStateKey];

    for (let i = state.objects.length - 1; i >= 0; i--) {
        const obj = state.objects[i];
        obj.z -= runSpeed * step;

        if (obj.z < player.z + sCfg.collisionDepth && obj.z > player.z - sCfg.collisionDepth) {
            const objEnt = state.gameConfig.entities[obj.entityKey];
            const objX = obj.lane * wCfg.laneWidth;

            if (objEnt && checkCollision(player.x, player.y, playerEnt, objX, objEnt, obj.y || 0)) {
                if (obj.kind === 'coin') {
                    state.sessionCoins++;
                    state.objects.splice(i, 1);
                    continue;
                } else if (obj.kind === 'obstacle' && !sCfg.godMode && invulnTimer <= 0) {
                    state.objects.splice(i, 1);
                    if (handlePlayerHit()) return;
                    continue;
                } else if (obj.kind === 'destructible' && objEnt.damageOnHit !== false && !sCfg.godMode && invulnTimer <= 0) {
                    state.objects.splice(i, 1);
                    if (handlePlayerHit()) return;
                    continue;
                }
            }
        }
        const objEntForCull = state.gameConfig.entities[obj.entityKey];
        const camBackZ = -(Math.max(0, Number(wCfg.camZOffset) || 480) - player.z + 120);
        const glowMargin = objEntForCull?.glow ? (320 + Math.max(0.05, Number(objEntForCull.glowIntensity) || 1) * 480) : 0;
        if (obj.z < camBackZ - glowMargin) state.objects.splice(i, 1);
    }

    let battleEndedGame = false;
    updateCombat({
        dt,
        step,
        player,
        playerEnt,
        checkCollisionFn: checkCollision,
        onPlayerHit: () => { if (invulnTimer > 0) return false; if (handlePlayerHit()) { battleEndedGame = true; return true; } return false; },
        onScoreAdd: (pts) => { state.score += pts; }
    });
    if (battleEndedGame) return;

    const showPlayerBlink = invulnTimer <= 0 || Math.floor(invulnTimer * 18) % 2 === 0;
    const renderItems = [
        ...(showPlayerBlink ? [{
            entityKey: playerStateKey,
            x: player.x,
            y: player.y,
            z: player.z,
            hasShadow: true,
            shadowRadius: 34
        }] : []),
        ...state.objects.map(o => ({
            entityKey: o.entityKey,
            x: o.lane * wCfg.laneWidth,
            y: o.y || 0,
            z: o.z,
            flipX: Boolean(o.flipX),
            flipY: Boolean(o.flipY),
            angle: Number(o.angle) || 0,
            glowX: o.glowX,
            glowY: o.glowY,
            glowZ: o.glowZ,
            hasShadow: o.kind === 'coin',
            shadowRadius: 18
        }))
    ];

    const t0 = performance.now();
    appendCombatRenderItems(renderItems);

    mainRenderer.renderScene({
        items: renderItems,
        worldDistance: state.worldDistance,
        animTime: state.animTime,
        playerZ: player.z
    });
    fpsWorkMs += performance.now() - t0;

    requestAnimationFrame(loop);
}
