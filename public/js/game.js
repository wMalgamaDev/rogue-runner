import { state, DEFAULT_WORLD, DEFAULT_PHYSICS, DEFAULT_SPAWN } from './state.js';
import { ProjectStorage } from './storage.js';
import { draw3DPerspectiveFloor, drawConfiguredBillboard, projectInViewport as project } from './renderer3d.js';


let canvas, ctx;
let scoreEl, highScoreEl, coinsEl, overlay, titleEl, statsEl, startBtn;
let lastTimestamp = 0;

export function initGameEngine(elements) {
    ({ canvas, scoreEl, highScoreEl, coinsEl, overlay, titleEl, statsEl, startBtn } = elements);
    ctx = canvas.getContext('2d');

    setupControls();
    startBtn.addEventListener('click', () => {
        lastTimestamp = 0;
        startGame();
    });
}

export function startGame() {
    const phys = state.gameConfig?.physics || DEFAULT_PHYSICS;

    state.isPlaying = true;
    state.score = 0;
    state.sessionCoins = 0;
    state.speed = phys.baseSpeed;
    state.worldDistance = 0;
    state.objects = [];

    state.player.lane = 0;
    state.player.x = 0;
    state.player.y = 0;
    state.player.vy = 0;
    state.player.isJumping = false;
    state.player.slideTimer = 0;

    overlay.classList.add('hidden');
    requestAnimationFrame(loop);
}

async function gameOver() {
    state.isPlaying = false;
    const finalScore = Math.floor(state.score);
    state.saveData.runs += 1;
    state.saveData.coins += state.sessionCoins;
    if (finalScore > state.saveData.highScore) {
        state.saveData.highScore = finalScore;
    }

    highScoreEl.textContent = state.saveData.highScore;
    coinsEl.textContent = state.saveData.coins;
    await ProjectStorage.writeSave(state.saveData);

    titleEl.textContent = 'ИГРА ОКОНЧЕНА';
    statsEl.textContent = `Счет: ${finalScore} | Монеты: ${state.sessionCoins} | Забегов: ${state.saveData.runs}`;
    startBtn.textContent = 'ЕЩЕ РАЗ';
    overlay.classList.remove('hidden');
}

function getAvailableLanes() {
    const count = (state.gameConfig?.world || DEFAULT_WORLD).laneCount || 3;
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

function spawnRow() {
    const wCfg = state.gameConfig?.world || DEFAULT_WORLD;
    const sCfg = state.gameConfig?.spawn || DEFAULT_SPAWN;

    const lanes = getAvailableLanes().sort(() => Math.random() - 0.5);
    const allEntities = Object.entries(state.gameConfig.entities);

    const obstacles = allEntities.filter(([, e]) => e.kind === 'obstacle');
    const bonusesAndDecor = allEntities.filter(([, e]) => e.kind === 'coin' || e.kind === 'decor');

    const maxObs = Math.min(lanes.length - 1, Math.random() < sCfg.doubleObsChance ? 2 : 1);
    for (let i = 0; i < maxObs; i++) {
        const picked = pickWeightedEntity(obstacles);
        if (picked) {
            state.objects.push({ kind: 'obstacle', entityKey: picked.key, lane: lanes[i], z: wCfg.maxZ });
        }
    }

    const freeLane = lanes[maxObs];
    if (freeLane !== undefined && bonusesAndDecor.length > 0) {
        const pickedBonus = pickWeightedEntity(bonusesAndDecor);
        if (pickedBonus && Math.random() < sCfg.bonusChance) {
            state.objects.push({
                kind: pickedBonus.ent.kind,
                entityKey: pickedBonus.key,
                lane: freeLane,
                z: wCfg.maxZ
            });
        }
    }
}

function setupControls() {
    let touchStartX = 0, touchStartY = 0;

    window.addEventListener('touchstart', e => {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
    }, { passive: true });

    window.addEventListener('touchend', e => {
        if (!state.isPlaying) return;
        const phys = state.gameConfig?.physics || DEFAULT_PHYSICS;
        const maxLane = Math.floor(((state.gameConfig?.world || DEFAULT_WORLD).laneCount || 3) / 2);

        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) < phys.swipeThreshold && Math.abs(dy) < phys.swipeThreshold) return;

        if (Math.abs(dx) > Math.abs(dy)) {
            if (dx > 0 && state.player.lane < maxLane) state.player.lane++;
            if (dx < 0 && state.player.lane > -maxLane) state.player.lane--;
        } else {
            if (dy < 0) jump();
            if (dy > 0) slide();
        }
    });

    window.addEventListener('keydown', e => {
        if (!state.isPlaying) return;
        const maxLane = Math.floor(((state.gameConfig?.world || DEFAULT_WORLD).laneCount || 3) / 2);
        if (e.key === 'ArrowLeft' && state.player.lane > -maxLane) state.player.lane--;
        if (e.key === 'ArrowRight' && state.player.lane < maxLane) state.player.lane++;
        if (e.key === 'ArrowUp' || e.key === ' ') jump();
        if (e.key === 'ArrowDown') slide();
    });
}

function jump() {
    const phys = state.gameConfig?.physics || DEFAULT_PHYSICS;
    if (!state.player.isJumping) {
        state.player.vy = phys.jumpForce;
        state.player.isJumping = true;
        state.player.slideTimer = 0;
    }
}

function slide() {
    const phys = state.gameConfig?.physics || DEFAULT_PHYSICS;
    if (state.player.isJumping) state.player.vy = -phys.fastFall;
    state.player.slideTimer = phys.slideDuration;
}

function getPlayerStateKey() {
    if (state.player.isJumping) return 'player_jump';
    if (state.player.slideTimer > 0) return 'player_slide';
    return 'player_run';
}

function checkCollision(pX, pY, pEnt, oX, oEnt) {
    if (!pEnt || !oEnt || oEnt.hitW <= 0 || oEnt.hitH <= 0) return false;
    const pScale = pEnt.scale || 1;
    const oScale = oEnt.scale || 1;

    const pCenterX = pX + (pEnt.hitX || 0) * pScale;
    const pLeft = pCenterX - (pEnt.hitW * pScale) / 2;
    const pRight = pCenterX + (pEnt.hitW * pScale) / 2;
    const pBottom = pY + (pEnt.hitY || 0) * pScale;
    const pTop = pBottom + pEnt.hitH * pScale;

    const oCenterX = oX + (oEnt.hitX || 0) * oScale;
    const oLeft = oCenterX - (oEnt.hitW * oScale) / 2;
    const oRight = oCenterX + (oEnt.hitW * oScale) / 2;
    const oBottom = (oEnt.hitY || 0) * oScale;
    const oTop = oBottom + oEnt.hitH * oScale;

    return pLeft < oRight && pRight > oLeft && pBottom < oTop && pTop > oBottom;
}

function loop(timestamp) {
    if (!state.isPlaying) return;
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    state.animTime += dt;

    const { player } = state;
    const wCfg = state.gameConfig?.world || DEFAULT_WORLD;
    const phys = state.gameConfig?.physics || DEFAULT_PHYSICS;
    const sCfg = state.gameConfig?.spawn || DEFAULT_SPAWN;

    state.score += state.speed * phys.scoreMult;
    state.worldDistance += state.speed;
    state.speed = Math.min(phys.maxSpeed, phys.baseSpeed + state.score * phys.speedGrowth);

    scoreEl.textContent = Math.floor(state.score);
    coinsEl.textContent = state.saveData.coins + state.sessionCoins;

    const targetX = player.lane * wCfg.laneWidth;
    player.x += (targetX - player.x) * phys.laneLerp;

    if (player.isJumping) {
        player.y += player.vy;
        player.vy -= phys.gravity;
        if (player.y <= 0) {
            player.y = 0;
            player.vy = 0;
            player.isJumping = false;
        }
    }
    if (player.slideTimer > 0) player.slideTimer--;

    state.spawnTimer -= state.speed;
    if (state.spawnTimer <= 0) {
        spawnRow();
        state.spawnTimer = sCfg.spawnDist;
    }

    const playerStateKey = getPlayerStateKey();
    const playerEnt = state.gameConfig.entities[playerStateKey];

    for (let i = state.objects.length - 1; i >= 0; i--) {
        const obj = state.objects[i];
        obj.z -= state.speed;

        if (obj.z < player.z + sCfg.collisionDepth && obj.z > player.z - sCfg.collisionDepth) {
            const objEnt = state.gameConfig.entities[obj.entityKey];
            const objX = obj.lane * wCfg.laneWidth;

            if (objEnt && obj.kind !== 'decor' && checkCollision(player.x, player.y, playerEnt, objX, objEnt)) {
                if (obj.kind === 'coin') {
                    state.sessionCoins++;
                    state.objects.splice(i, 1);
                    continue;
                } else if (obj.kind === 'obstacle' && !sCfg.godMode) {
                    return gameOver();
                }
            }
        }
        if (obj.z < -100) state.objects.splice(i, 1);
    }

    ctx.clearRect(0, 0, state.width, state.height);
    draw3DPerspectiveFloor(ctx);

    const renderList = [
        ...state.objects.map(o => ({ ...o, isPlayer: false })),
        { isPlayer: true, z: player.z }
    ].sort((a, b) => b.z - a.z);

    const kindColors = {
        obstacle: ['#a3a3a3', 'OBS'],
        coin: ['#e5e5e5', '$'],
        decor: ['#666666', 'DEC']
    };

    for (const item of renderList) {
        if (item.isPlayer) {
            if (sCfg.shadowAlpha > 0) {
                const shadow = project(player.x, 0, player.z);
                ctx.fillStyle = `rgba(0, 0, 0, ${sCfg.shadowAlpha})`;
                ctx.beginPath();
                ctx.ellipse(shadow.x, shadow.y, 36 * shadow.scale, 10 * shadow.scale, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            drawConfiguredBillboard(ctx, playerStateKey, player.x, player.y, player.z, '#d4d4d4', 'RUN');
        } else {
            const wx = item.lane * wCfg.laneWidth;
            const ent = state.gameConfig.entities[item.entityKey];
            if (item.kind === 'coin' && sCfg.shadowAlpha > 0) {
                const shadow = project(wx, 0, item.z);
                ctx.fillStyle = `rgba(0, 0, 0, ${sCfg.shadowAlpha * 0.7})`;
                ctx.beginPath();
                ctx.ellipse(shadow.x, shadow.y, 18 * shadow.scale, 6 * shadow.scale, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            const [col, lbl] = kindColors[item.kind] || ['#888888', '?'];
            drawConfiguredBillboard(ctx, item.entityKey, wx, 0, item.z, col, ent ? ent.label.slice(0, 5) : lbl);
        }
    }

    requestAnimationFrame(loop);
}
