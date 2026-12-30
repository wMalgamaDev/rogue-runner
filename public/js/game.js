import { CONSTANTS, state, project } from './state.js';
import { ProjectStorage } from './storage.js';
import { draw3DPerspectiveFloor, drawConfiguredBillboard } from './renderer3d.js';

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
    state.isPlaying = true;
    state.score = 0;
    state.sessionCoins = 0;
    state.speed = 15;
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
    const lanes = [-1, 0, 1].sort(() => Math.random() - 0.5);
    const allEntities = Object.entries(state.gameConfig.entities);

    const obstacles = allEntities.filter(([, e]) => e.kind === 'obstacle');
    const bonusesAndDecor = allEntities.filter(([, e]) => e.kind === 'coin' || e.kind === 'decor');

    const obstacleCount = Math.random() < 0.45 ? 2 : 1;
    for (let i = 0; i < obstacleCount; i++) {
        const picked = pickWeightedEntity(obstacles);
        if (picked) {
            state.objects.push({ kind: 'obstacle', entityKey: picked.key, lane: lanes[i], z: CONSTANTS.MAX_Z });
        }
    }

    const freeLane = lanes[obstacleCount];
    if (freeLane !== undefined && bonusesAndDecor.length > 0) {
        const pickedBonus = pickWeightedEntity(bonusesAndDecor);
        if (pickedBonus && Math.random() < 0.8) {
            state.objects.push({
                kind: pickedBonus.ent.kind,
                entityKey: pickedBonus.key,
                lane: freeLane,
                z: CONSTANTS.MAX_Z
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
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) < 25 && Math.abs(dy) < 25) return;

        if (Math.abs(dx) > Math.abs(dy)) {
            if (dx > 0 && state.player.lane < 1) state.player.lane++;
            if (dx < 0 && state.player.lane > -1) state.player.lane--;
        } else {
            if (dy < 0) jump();
            if (dy > 0) slide();
        }
    });

    window.addEventListener('keydown', e => {
        if (!state.isPlaying) return;
        if (e.key === 'ArrowLeft' && state.player.lane > -1) state.player.lane--;
        if (e.key === 'ArrowRight' && state.player.lane < 1) state.player.lane++;
        if (e.key === 'ArrowUp' || e.key === ' ') jump();
        if (e.key === 'ArrowDown') slide();
    });
}

function jump() {
    if (!state.player.isJumping) {
        state.player.vy = 22;
        state.player.isJumping = true;
        state.player.slideTimer = 0;
    }
}

function slide() {
    if (state.player.isJumping) state.player.vy = -26;
    state.player.slideTimer = 35;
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
    const { LANE_WIDTH } = CONSTANTS;

    state.score += state.speed * 0.05;
    state.worldDistance += state.speed;
    state.speed = Math.min(34, 15 + state.score * 0.004);
    scoreEl.textContent = Math.floor(state.score);
    coinsEl.textContent = state.saveData.coins + state.sessionCoins;

    const targetX = player.lane * LANE_WIDTH;
    player.x += (targetX - player.x) * 0.25;

    if (player.isJumping) {
        player.y += player.vy;
        player.vy -= 1.3;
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
        state.spawnTimer = 650;
    }

    const playerStateKey = getPlayerStateKey();
    const playerEnt = state.gameConfig.entities[playerStateKey];

    for (let i = state.objects.length - 1; i >= 0; i--) {
        const obj = state.objects[i];
        obj.z -= state.speed;

        if (obj.z < player.z + 25 && obj.z > player.z - 25) {
            const objEnt = state.gameConfig.entities[obj.entityKey];
            const objX = obj.lane * LANE_WIDTH;

            if (objEnt && obj.kind !== 'decor' && checkCollision(player.x, player.y, playerEnt, objX, objEnt)) {
                if (obj.kind === 'coin') {
                    state.sessionCoins++;
                    state.objects.splice(i, 1);
                    continue;
                } else if (obj.kind === 'obstacle') {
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
        obstacle: ['#ff2a55', 'OBS'],
        coin: ['#ffd700', '$'],
        decor: ['#4cc9f0', 'DEC']
    };

    for (const item of renderList) {
        if (item.isPlayer) {
            const shadow = project(player.x, 0, player.z);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
            ctx.beginPath();
            ctx.ellipse(shadow.x, shadow.y, 36 * shadow.scale, 10 * shadow.scale, 0, 0, Math.PI * 2);
            ctx.fill();

            drawConfiguredBillboard(ctx, playerStateKey, player.x, player.y, player.z, '#00ffcc', 'RUN');
        } else {
            const wx = item.lane * LANE_WIDTH;
            const ent = state.gameConfig.entities[item.entityKey];
            if (item.kind === 'coin') {
                const shadow = project(wx, 0, item.z);
                ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
                ctx.beginPath();
                ctx.ellipse(shadow.x, shadow.y, 18 * shadow.scale, 6 * shadow.scale, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            const [col, lbl] = kindColors[item.kind] || ['#ffffff', '?'];
            drawConfiguredBillboard(ctx, item.entityKey, wx, 0, item.z, col, ent ? ent.label.slice(0, 5) : lbl);
        }
    }

    requestAnimationFrame(loop);
}
