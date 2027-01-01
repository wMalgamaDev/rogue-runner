import { state } from './state.js';
import { ENTITY_KINDS, buildDefaultGroup, getWorldPpu } from './schema.js';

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

export function spawnRow(combatMode = false) {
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

export function getPlayerStateKey() {
    if (state.player.isJumping) return 'player_jump';
    if (state.player.slideTimer > 0) return 'player_slide';
    return 'player_run';
}

export function checkCollision(pX, pY, pEnt, oX, oEnt, oY = 0) {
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
