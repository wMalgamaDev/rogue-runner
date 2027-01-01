import { state } from './state.js';
import { ENTITY_KINDS, buildDefaultGroup, getWorldPpu } from './schema.js';
import { ProjectStorage } from './storage.js';
import { t } from './texts.js';
import { TunnelRenderer } from './renderer3d.js';
import { resetCombatState, isSpawningBlockedByEnemy, updateCombat, appendCombatRenderItems } from './combat.js';
import { spawnFixedGridRows } from './gridSpawner.js';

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

    setupControls();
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

function getAvailableLanes() {
    const count = (state.gameConfig?.world || buildDefaultGroup('world')).laneCount || 3;
    return count === 5 ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
}

function pickWeightedEntity(entries) {
    const valid = entries.filter(([, ent]) => (ent.spawnWeight || 0) > 0);
    if (valid.length === 0) return null;
    const total = valid.reduce((sum, [, ent]) => sum + ent.spawnWeight, 0);
    let roll = Math.random() * total;
    for (const [key, ent] of valid) {
        roll -= ent.spawnWeight;
        if (roll <= 0) return { key, ent };
    }
    const [lastKey, lastEnt] = valid[valid.length - 1];
    return { key: lastKey, ent: lastEnt };
}

function isEntityAllowedInCombat(e) {
    return typeof e.spawnDuringCombat === 'boolean' ? e.spawnDuringCombat : (e.kind === 'decor');
}

function spawnRow(combatMode = false) {
    const wCfg = state.gameConfig.world;
    const sCfg = state.gameConfig.spawn;

    const lanes = getAvailableLanes().sort(() => Math.random() - 0.5);
    const allEntities = Object.entries(state.gameConfig.entities);

    const obstacles = allEntities.filter(([, e]) =>
        e.kind === 'obstacle' && e.tilePlacement !== 'fixed' && (!combatMode || isEntityAllowedInCombat(e))
    );
    const laneExtras = allEntities.filter(([, e]) => {
        const meta = ENTITY_KINDS[e.kind];
        return meta && !meta.isSurface && e.tilePlacement !== 'fixed'
            && e.kind !== 'player' && e.kind !== 'obstacle' && e.kind !== 'enemy' && e.kind !== 'projectile'
            && (!combatMode || isEntityAllowedInCombat(e));
    });

    const maxObs = obstacles.length === 0 ? 0 : Math.min(lanes.length - 1, Math.random() < sCfg.doubleObsChance ? 2 : 1);
    for (let i = 0; i < maxObs; i++) {
        const picked = pickWeightedEntity(obstacles);
        if (picked) {
            state.objects.push({ kind: picked.ent.kind, entityKey: picked.key, lane: lanes[i], z: (wCfg.maxZ || 2200) + 120 });
        }
    }

    const freeLane = lanes[maxObs];
    if (freeLane !== undefined && laneExtras.length > 0) {
        const pickedExtra = pickWeightedEntity(laneExtras);
        if (pickedExtra && Math.random() < sCfg.bonusChance) {
            state.objects.push({
                kind: pickedExtra.ent.kind,
                entityKey: pickedExtra.key,
                lane: freeLane,
                z: (wCfg.maxZ || 2200) + 120
            });
        }
    }
}

function tryTapDestructible() {
    if (!state.isPlaying || !state.gameConfig) return false;
    const wCfg = state.gameConfig.world || buildDefaultGroup('world');
    const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
    const playerLane = state.player.lane;
    const playerZ = state.player.z;

    let bestIndex = -1;
    let bestZ = Infinity;

    for (let i = 0; i < state.objects.length; i++) {
        const o = state.objects[i];
        if (o.kind !== 'destructible' || o.lane !== playerLane) continue;
        const ent = state.gameConfig.entities[o.entityKey];
        const maxDist = Math.max(0.5, Number(ent?.tapTiles) || 5) * tileD;
        if (o.z >= playerZ - 20 && o.z <= playerZ + maxDist && o.z < bestZ) {
            bestZ = o.z;
            bestIndex = i;
        }
    }

    if (bestIndex === -1) return false;

    const target = state.objects[bestIndex];
    const ent = state.gameConfig.entities[target.entityKey];
    state.objects.splice(bestIndex, 1);

    const coinsGain = Math.max(0, Math.round(Number(ent?.rewardCoins) || 0));
    const scoreGain = Math.max(0, Number(ent?.rewardScore) || 0);
    if (coinsGain > 0) state.sessionCoins += coinsGain;
    if (scoreGain > 0) state.score += scoreGain;
    return true;
}

function setupControls() {
    let touchStartX = 0, touchStartY = 0;
    let lastTouchTime = 0;
    let tapConsumed = false;

    window.addEventListener('touchstart', e => {
        lastTouchTime = Date.now();
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        tapConsumed = false;
        if (!state.isPlaying) return;
        if (e.target && e.target.closest('button, #devModal, #pauseModal, #shopModal, #overlay')) return;
        if (tryTapDestructible()) {
            tapConsumed = true;
        }
    }, { passive: true });

    window.addEventListener('touchend', e => {
        lastTouchTime = Date.now();
        if (tapConsumed) {
            tapConsumed = false;
            return;
        }
        if (!state.isPlaying) return;
        const phys = state.gameConfig.physics;
        const maxLane = Math.floor((state.gameConfig.world.laneCount || 3) / 2);

        const endX = e.changedTouches[0].clientX;
        const endY = e.changedTouches[0].clientY;
        const dx = endX - touchStartX;
        const dy = endY - touchStartY;
        if (Math.abs(dx) < phys.swipeThreshold && Math.abs(dy) < phys.swipeThreshold) return;

        if (Math.abs(dx) > Math.abs(dy)) {
            if (dx > 0 && state.player.lane < maxLane) state.player.lane++;
            if (dx < 0 && state.player.lane > -maxLane) state.player.lane--;
        } else {
            if (dy < 0) jump();
            if (dy > 0) slide();
        }
    });

    window.addEventListener('mousedown', e => {
        if (Date.now() - lastTouchTime < 500) return;
        if (!state.isPlaying || e.button !== 0) return;
        if (e.target && e.target.closest('button, #devModal, #pauseModal, #shopModal, #overlay')) return;
        tryTapDestructible();
    });

    window.addEventListener('keydown', e => {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P' || e.key === 'з' || e.key === 'З') {
            const devModal = document.getElementById('devModal');
            if (devModal && !devModal.classList.contains('hidden')) return;
            if (state.isPlaying) pauseGame();
            else if (pauseModal && !pauseModal.classList.contains('hidden')) resumeGame();
            return;
        }
        if (!state.isPlaying) return;
        const maxLane = Math.floor((state.gameConfig.world.laneCount || 3) / 2);
        if (e.key === 'ArrowLeft' && state.player.lane > -maxLane) state.player.lane--;
        if (e.key === 'ArrowRight' && state.player.lane < maxLane) state.player.lane++;
        if (e.key === 'ArrowUp' || e.key === ' ') jump();
        if (e.key === 'ArrowDown') slide();
    });
}

function jump() {
    const phys = state.gameConfig.physics;
    if (!state.player.isJumping) {
        state.player.vy = phys.jumpForce;
        state.player.isJumping = true;
        state.player.slideTimer = 0;
    }
}

function slide() {
    const phys = state.gameConfig.physics;
    if (state.player.isJumping) state.player.vy = -phys.fastFall;
    state.player.slideTimer = phys.slideDuration;
}

function getPlayerStateKey() {
    if (state.player.isJumping) return 'player_jump';
    if (state.player.slideTimer > 0) return 'player_slide';
    return 'player_run';
}

function checkCollision(pX, pY, pEnt, oX, oEnt, oY = 0) {
    const meta = ENTITY_KINDS[oEnt?.kind];
    if (!pEnt || !oEnt || !meta?.hasHitbox || oEnt.hitW <= 0 || oEnt.hitH <= 0) return false;

    const ppu = getWorldPpu(state.gameConfig);
    const pScale = pEnt.scale || 1;
    const oScale = oEnt.scale || 1;

    const pCenterX = pX + (pEnt.hitX || 0) * ppu * pScale;
    const pLeft = pCenterX - (pEnt.hitW * pScale) / 2;
    const pRight = pCenterX + (pEnt.hitW * pScale) / 2;
    const pBottom = pY + (pEnt.hitY || 0) * ppu * pScale;
    const pTop = pBottom + pEnt.hitH * pScale;

    const oCenterX = oX + (oEnt.hitX || 0) * ppu * oScale;
    const oLeft = oCenterX - (oEnt.hitW * oScale) / 2;
    const oRight = oCenterX + (oEnt.hitW * oScale) / 2;
    const oBottom = oY + (oEnt.hitY || 0) * ppu * oScale;
    const oTop = oBottom + oEnt.hitH * oScale;

    return pLeft < oRight && pRight > oLeft && pBottom < oTop && pTop > oBottom;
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
