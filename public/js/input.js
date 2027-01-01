import { state } from './state.js';
import { buildDefaultGroup } from './schema.js';

export function jump() {
    const phys = state.gameConfig?.physics || buildDefaultGroup('physics');
    if (!state.player.isJumping) {
        state.player.vy = phys.jumpForce;
        state.player.isJumping = true;
        state.player.slideTimer = 0;
    }
}

export function slide() {
    const phys = state.gameConfig?.physics || buildDefaultGroup('physics');
    if (state.player.isJumping) state.player.vy = -phys.fastFall;
    state.player.slideTimer = phys.slideDuration;
}

export function tryTapDestructible() {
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

export function setupControls({ onPause, onResume, getPauseModal }) {
    let touchStartX = 0, touchStartY = 0;
    let touchIgnored = false;
    let lastTouchTime = 0;

    window.addEventListener('touchstart', e => {
        lastTouchTime = Date.now();
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchIgnored = Boolean(e.target && e.target.closest('button, #devModal, #pauseModal, #shopModal, #overlay'));
    }, { passive: true });

    window.addEventListener('touchend', e => {
        lastTouchTime = Date.now();
        if (touchIgnored) {
            touchIgnored = false;
            return;
        }
        if (!state.isPlaying) return;
        const phys = state.gameConfig.physics;
        const maxLane = Math.floor((state.gameConfig.world.laneCount || 3) / 2);

        const endX = e.changedTouches[0].clientX;
        const endY = e.changedTouches[0].clientY;
        const dx = endX - touchStartX;
        const dy = endY - touchStartY;
        if (Math.abs(dx) < phys.swipeThreshold && Math.abs(dy) < phys.swipeThreshold) {
            tryTapDestructible();
            return;
        }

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
            const pModal = getPauseModal?.();
            if (state.isPlaying) onPause?.();
            else if (pModal && !pModal.classList.contains('hidden')) onResume?.();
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
