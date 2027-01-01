import { state } from './state.js';
import { buildDefaultGroup, normalizePatternSteps } from './schema.js';
import { initProjectileMotion, stepProjectileMotion } from './projectileMotion.js';

function rollNextEncounterDelay() {
    const cCfg = state.gameConfig?.combat || buildDefaultGroup('combat');
    const fallback = Number.isFinite(Number(cCfg.encounterInterval)) ? Number(cCfg.encounterInterval) : 20;
    const rawMin = Number.isFinite(Number(cCfg.encounterMinSec)) ? Number(cCfg.encounterMinSec) : fallback;
    const rawMax = Number.isFinite(Number(cCfg.encounterMaxSec)) ? Number(cCfg.encounterMaxSec) : rawMin;
    const minSec = Math.max(0, Math.min(rawMin, rawMax));
    const maxSec = Math.max(minSec, rawMax);
    return minSec + Math.random() * (maxSec - minSec);
}

export function resetCombatState() {
    state.combat = {
        active: false,
        stopped: false,
        currentRunSpeed: state.speed,
        timer: 0,
        nextDelay: rollNextEncounterDelay(),
        enemyKey: null,
        enemyZ: 0,
        enemyHp: 0,
        enemyMaxHp: 1,
        attackTimer: 0,
        activePattern: null,
        patternClock: 0,
        patternFired: [],
        projectiles: []
    };
}

function pickWeighted(entries, weightKey = 'spawnWeight') {
    const valid = entries.filter(([, item]) => (item[weightKey] || 0) > 0);
    if (valid.length === 0) return null;
    const total = valid.reduce((sum, [, item]) => sum + item[weightKey], 0);
    let roll = Math.random() * total;
    for (const [key, item] of valid) {
        roll -= item[weightKey];
        if (roll <= 0) return { key, item };
    }
    const [lastKey, lastItem] = valid[valid.length - 1];
    return { key: lastKey, item: lastItem };
}

function getLanes() {
    const count = (state.gameConfig?.world || buildDefaultGroup('world')).laneCount || 3;
    return count === 5 ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
}

function resolveLane(rawLane) {
    const lanes = getLanes();
    const maxLane = Math.floor(lanes.length / 2);
    if (rawLane === 'random' || rawLane === undefined || rawLane === null) {
        return lanes[Math.floor(Math.random() * lanes.length)];
    }
    const num = Number(rawLane);
    if (!Number.isFinite(num)) return 0;
    return Math.max(-maxLane, Math.min(maxLane, Math.round(num)));
}

export function isSpawningBlockedByEnemy() {
    const cfg = state.gameConfig;
    const cCfg = cfg?.combat || buildDefaultGroup('combat');
    const wCfg = cfg?.world || buildDefaultGroup('world');
    const combat = state.combat;
    if (!combat) return false;
    if (combat.active) return true;

    const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
    const safeDist = Math.max(0, Number(cCfg.safeTilesBeforeEnemy ?? 6)) * tileD;
    const pxPerSec = Math.max(1, (state.speed || 15) * 60);
    const targetDelay = typeof combat.nextDelay === 'number' ? combat.nextDelay : rollNextEncounterDelay();
    if (combat.timer >= targetDelay) return true;
    const remainingDist = Math.max(0, targetDelay - combat.timer) * pxPerSec;

    return remainingDist <= safeDist;
}

export function startEnemyEncounter() {
    const cfg = state.gameConfig;
    const cCfg = cfg.combat || buildDefaultGroup('combat');
    const wCfg = cfg.world || buildDefaultGroup('world');

    const enemies = Object.entries(cfg.entities).filter(([, e]) => e.kind === 'enemy');
    const picked = pickWeighted(enemies, 'spawnWeight');
    if (!picked) return false;

    const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
    const safeDist = Math.max(0, Number(cCfg.safeTilesBeforeEnemy ?? 6)) * tileD;
    const spawnZ = wCfg.maxZ || 2200;

    // Уже созданные объекты не удаляем — они естественным образом остаются позади

    const maxHp = Math.max(1, Math.round(picked.item.maxHp || 3));
    state.combat.active = true;
    state.combat.stopped = false;
    state.combat.enemyKey = picked.key;
    state.combat.enemyZ = spawnZ;
    state.combat.enemyHp = maxHp;
    state.combat.enemyMaxHp = maxHp;
    state.combat.attackTimer = 0;
    state.combat.activePattern = null;
    state.combat.patternClock = 0;
    state.combat.patternFired = [];
    state.combat.projectiles = [];
    return true;
}

function fireSingleProjectile(projKey, rawLane, customSpeed = null) {
    const cfg = state.gameConfig;
    const projectiles = Object.entries(cfg.entities).filter(([, e]) => e.kind === 'projectile');
    if (projectiles.length === 0) return;

    let chosenKey = projKey;
    let chosenEnt = cfg.entities[chosenKey];
    if (!chosenEnt || chosenEnt.kind !== 'projectile') {
        const fallback = pickWeighted(projectiles, 'spawnWeight');
        if (!fallback) return;
        chosenKey = fallback.key;
        chosenEnt = fallback.item;
    }

    const enemyEnt = cfg.entities[state.combat.enemyKey];
    const baseSpeed = Number(enemyEnt?.projectileSpeed) || 22;
    const speedMult = Number.isFinite(Number(chosenEnt.speedMult)) ? Number(chosenEnt.speedMult) : 1;
    const hasCustomSpeed = Number.isFinite(Number(customSpeed)) && Number(customSpeed) > 0;
    const finalSpeed = hasCustomSpeed ? Number(customSpeed) : baseSpeed * speedMult;

    const lane = resolveLane(rawLane);
    const proj = {
        entityKey: chosenKey,
        behavior: chosenEnt.projBehavior || 'dodge',
        lane,
        x: lane * (cfg.world?.laneWidth || 140),
        y: 0,
        z: state.combat.enemyZ - 40,
        speed: finalSpeed,
        reflected: false
    };
    initProjectileMotion(proj, cfg.world?.laneWidth || 140);
    state.combat.projectiles.push(proj);
}

function startNextPattern(enemyKey, enemyEnt) {
    const patternsMap = state.gameConfig?.attackPatterns || {};
    const assigned = Array.isArray(enemyEnt?.patternKeys) && enemyEnt.patternKeys.length > 0
        ? new Set(enemyEnt.patternKeys)
        : null;
    const matching = Object.entries(patternsMap).filter(([pKey, p]) => {
        if (!Array.isArray(p.steps) || p.steps.length === 0) return false;
        if (assigned) return assigned.has(pKey);
        return !p.enemyKey || p.enemyKey === enemyKey;
    });
    const picked = pickWeighted(matching, 'weight');
    if (!picked) {
        fireSingleProjectile(null, 'random');
        state.combat.attackTimer = Math.max(0.25, Number(enemyEnt.attackInterval) || 1.4);
        return;
    }
    normalizePatternSteps(picked.item);
    state.combat.activePattern = picked.item;
    state.combat.patternClock = 0;
    state.combat.patternFired = new Array(picked.item.steps.length).fill(false);
}

function stepEnemyAttacks(dt, enemyEnt, playerZ, colDepth) {
    const combat = state.combat;
    const hasPendingProj = combat.projectiles.some(p => p.reflected || p.z >= playerZ - colDepth);
    if (!combat.activePattern) {
        if (hasPendingProj) return;
        combat.attackTimer -= dt;
        if (combat.attackTimer > 0) return;
        startNextPattern(combat.enemyKey, enemyEnt);
        if (!combat.activePattern) return;
    }
    const steps = normalizePatternSteps(combat.activePattern);
    let allFired = true;
    for (let i = 0; i < steps.length; i++) {
        if (combat.patternFired[i]) continue;
        if (combat.patternClock + 1e-6 >= (Math.max(0, Number(steps[i].time) || 0))) {
            combat.patternFired[i] = true;
            fireSingleProjectile(steps[i].projectileKey, steps[i].lane, steps[i].speed);
        } else {
            allFired = false;
        }
    }
    if (allFired) {
        const nextDelay = Math.max(0, Number(combat.activePattern.nextDelay) || 0);
        combat.activePattern = null;
        combat.patternClock = 0;
        combat.patternFired = [];
        combat.attackTimer = nextDelay;
    } else {
        combat.patternClock += dt;
    }
}

export function updateCombat({ dt, step, player, playerEnt, checkCollisionFn, onPlayerHit, onScoreAdd }) {
    const cfg = state.gameConfig;
    const cCfg = cfg.combat || buildDefaultGroup('combat');
    const wCfg = cfg.world || buildDefaultGroup('world');
    const sCfg = cfg.spawn || buildDefaultGroup('spawn');
    const combat = state.combat;

    if (!combat.active) {
        combat.stopped = false;
        if (typeof combat.nextDelay !== 'number') combat.nextDelay = rollNextEncounterDelay();
        combat.timer += dt;
        if (combat.timer >= combat.nextDelay) {
            const hasBlockingAhead = state.objects.some(o => {
                const ent = cfg.entities?.[o.entityKey];
                const allowInCombat = typeof ent?.spawnDuringCombat === 'boolean' ? ent.spawnDuringCombat : (o.kind === 'decor');
                return !allowInCombat && o.z >= player.z - 20;
            });
            if (!hasBlockingAhead) {
                combat.timer = 0;
                combat.nextDelay = rollNextEncounterDelay();
                startEnemyEncounter();
            }
        }
        return;
    }

    const enemyEnt = cfg.entities[combat.enemyKey];
    if (!enemyEnt) {
        combat.active = false;
        combat.stopped = false;
        return;
    }

    const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
    const stopTiles = Math.max(1, Number(cCfg.stopTilesBeforeEnemy ?? 8));
    const stopZ = player.z + stopTiles * tileD;
    combat.stopped = false;
    combat.currentRunSpeed = state.speed;

    if (combat.enemyZ > stopZ) {
        const distLeft = combat.enemyZ - stopZ;
        const smooth = Math.max(0.02, Math.min(1, Number(cCfg.stopSmoothness ?? 0.15)));
        const lerpAlpha = 1 - Math.pow(1 - smooth, step);
        const approachStep = Math.max(state.speed * 0.35 * step, distLeft * lerpAlpha);
        combat.enemyZ = Math.max(stopZ, combat.enemyZ - approachStep);
        if (combat.enemyZ > stopZ + 4) return;
        combat.enemyZ = stopZ;
    } else {
        combat.enemyZ = stopZ;
    }

    const reflectMult = Math.max(0.5, Number(cCfg.reflectSpeedMult) || 1.5);
    const colDepth = sCfg.collisionDepth || 25;

    stepEnemyAttacks(dt, enemyEnt, player.z, colDepth);

    for (let i = combat.projectiles.length - 1; i >= 0; i--) {
        const proj = combat.projectiles[i];
        const projEnt = cfg.entities[proj.entityKey];
        if (!projEnt) {
            combat.projectiles.splice(i, 1);
            continue;
        }

        if (!proj.reflected) {
            stepProjectileMotion(proj, projEnt, dt, step, wCfg, player.x);
            if (proj.z < player.z + colDepth && proj.z > player.z - colDepth) {
                const projX = typeof proj.x === 'number' ? proj.x : proj.lane * wCfg.laneWidth;
                const projY = typeof proj.y === 'number' ? proj.y : 0;
                if (checkCollisionFn(player.x, player.y, playerEnt, projX, projEnt, projY)) {
                    if (proj.behavior === 'reflect') {
                        proj.reflected = true;
                        proj.z = player.z + colDepth + 5;
                        onScoreAdd(25);
                        continue;
                    } else if (!sCfg.godMode) {
                        combat.projectiles.splice(i, 1);
                        if (onPlayerHit && onPlayerHit()) return;
                        continue;
                    } else {
                        combat.projectiles.splice(i, 1);
                        continue;
                    }
                }
            }
            if (proj.z < -100) combat.projectiles.splice(i, 1);
        } else {
            proj.z += proj.speed * reflectMult * step;
            if (proj.z >= combat.enemyZ - 20) {
                combat.projectiles.splice(i, 1);
                combat.enemyHp -= 1;
                onScoreAdd(50);

                if (combat.enemyHp <= 0) {
                    const reward = Math.max(0, Math.round(enemyEnt.rewardCoins || 10));
                    state.sessionCoins += reward;
                    onScoreAdd(150);
                    combat.active = false;
                    combat.stopped = false;
                    combat.timer = 0;
                    combat.nextDelay = rollNextEncounterDelay();
                    combat.projectiles = [];
                    return;
                }
            }
        }
    }
}

export function appendCombatRenderItems(renderItems) {
    const combat = state.combat;
    if (!combat?.active || !combat.enemyKey) return;

    const wCfg = state.gameConfig.world;
    const cCfg = state.gameConfig.combat || buildDefaultGroup('combat');

    renderItems.push({
        entityKey: combat.enemyKey,
        x: 0,
        y: 0,
        z: combat.enemyZ,
        hasShadow: true,
        shadowRadius: 46,
        hpRatio: Math.max(0, combat.enemyHp / Math.max(1, combat.enemyMaxHp)),
        hpBarW: Number(cCfg.hpBarWidth) || 120,
        hpBarH: Number(cCfg.hpBarHeight) || 14,
        hpBarOffsetY: Number(cCfg.hpBarOffsetY) || 20
    });

    for (const proj of combat.projectiles) {
        renderItems.push({
            entityKey: proj.entityKey,
            x: typeof proj.x === 'number' ? proj.x : proj.lane * wCfg.laneWidth,
            y: typeof proj.y === 'number' ? proj.y : 0,
            z: proj.z,
            hasShadow: true,
            shadowRadius: 20,
            tintHex: proj.behavior === 'reflect' ? '#4ade80' : null
        });
    }
}
