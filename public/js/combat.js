import { state } from './state.js';
import { buildDefaultGroup } from './schema.js';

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
        timer: 0,
        nextDelay: rollNextEncounterDelay(),
        enemyKey: null,
        enemyZ: 0,
        enemyHp: 0,
        enemyMaxHp: 1,
        attackTimer: 0,
        projectiles: []
    };
}

function pickWeighted(entries) {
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

function getLanes() {
    const count = (state.gameConfig?.world || buildDefaultGroup('world')).laneCount || 3;
    return count === 5 ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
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
    const remainingDist = Math.max(0, targetDelay - combat.timer) * pxPerSec;

    return remainingDist <= safeDist;
}

export function startEnemyEncounter() {
    const cfg = state.gameConfig;
    const cCfg = cfg.combat || buildDefaultGroup('combat');
    const wCfg = cfg.world || buildDefaultGroup('world');

    const enemies = Object.entries(cfg.entities).filter(([, e]) => e.kind === 'enemy');
    const picked = pickWeighted(enemies);
    if (!picked) return false;

    const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
    const safeDist = Math.max(0, Number(cCfg.safeTilesBeforeEnemy ?? 6)) * tileD;
    const spawnZ = wCfg.maxZ || 2200;

    if (cCfg.clearObstaclesOnBattle !== false) {
        state.objects = [];
    } else if (safeDist > 0) {
        state.objects = state.objects.filter(o => Math.abs(spawnZ - o.z) > safeDist);
    }

    const maxHp = Math.max(1, Math.round(picked.ent.maxHp || 3));
    state.combat.active = true;
    state.combat.stopped = false;
    state.combat.enemyKey = picked.key;
    state.combat.enemyZ = spawnZ;
    state.combat.enemyHp = maxHp;
    state.combat.enemyMaxHp = maxHp;
    state.combat.attackTimer = 0.7;
    state.combat.projectiles = [];
    return true;
}

function spawnEnemyProjectile() {
    const cfg = state.gameConfig;
    const projectiles = Object.entries(cfg.entities).filter(([, e]) => e.kind === 'projectile');
    const picked = pickWeighted(projectiles);
    if (!picked) return;

    const lanes = getLanes();
    const lane = lanes[Math.floor(Math.random() * lanes.length)];
    const enemyEnt = cfg.entities[state.combat.enemyKey];
    const baseProjSpeed = Number(enemyEnt?.projectileSpeed) || 22;

    state.combat.projectiles.push({
        entityKey: picked.key,
        behavior: picked.ent.projBehavior || 'dodge',
        lane,
        z: state.combat.enemyZ - 40,
        speed: baseProjSpeed,
        reflected: false
    });
}

export function updateCombat({ dt, step, player, playerEnt, checkCollisionFn, onGameOver, onScoreAdd }) {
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
            combat.timer = 0;
            combat.nextDelay = rollNextEncounterDelay();
            startEnemyEncounter();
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
    const stopTiles = Math.max(1, Number(cCfg.stopTilesBeforeEnemy ?? 5));
    const stopZ = player.z + stopTiles * tileD;

    if (!combat.stopped) {
        const distLeft = combat.enemyZ - stopZ;
        const smooth = Math.max(0.02, Math.min(1, Number(cCfg.stopSmoothness ?? 0.15)));
        const brakeZone = Math.max(tileD * 2, state.speed / smooth);
        const factor = distLeft < brakeZone ? Math.max(0.05, distLeft / brakeZone) : 1;
        const moveStep = state.speed * factor * step;

        state.combat.currentRunSpeed = state.speed * factor;
        combat.enemyZ -= moveStep;

        if (combat.enemyZ <= stopZ + 2) {
            combat.enemyZ = stopZ;
            combat.stopped = true;
            state.combat.currentRunSpeed = 0;
        }
        return;
    }

    const atkInterval = Math.max(0.25, Number(enemyEnt.attackInterval) || 1.4);
    combat.attackTimer -= dt;
    if (combat.attackTimer <= 0) {
        spawnEnemyProjectile();
        combat.attackTimer = atkInterval;
    }

    const reflectMult = Math.max(0.5, Number(cCfg.reflectSpeedMult) || 1.5);
    const colDepth = sCfg.collisionDepth || 25;

    for (let i = combat.projectiles.length - 1; i >= 0; i--) {
        const proj = combat.projectiles[i];
        const projEnt = cfg.entities[proj.entityKey];
        if (!projEnt) {
            combat.projectiles.splice(i, 1);
            continue;
        }

        if (!proj.reflected) {
            proj.z -= proj.speed * step;

            if (proj.z < player.z + colDepth && proj.z > player.z - colDepth) {
                const projX = proj.lane * wCfg.laneWidth;
                if (checkCollisionFn(player.x, player.y, playerEnt, projX, projEnt)) {
                    if (proj.behavior === 'reflect') {
                        proj.reflected = true;
                        proj.z = player.z + colDepth + 5;
                        onScoreAdd(25);
                        continue;
                    } else if (!sCfg.godMode) {
                        return onGameOver();
                    } else {
                        combat.projectiles.splice(i, 1);
                        continue;
                    }
                }
            }

            if (proj.z < -100) {
                combat.projectiles.splice(i, 1);
            }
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
            x: proj.lane * wCfg.laneWidth,
            y: 0,
            z: proj.z,
            hasShadow: true,
            shadowRadius: 20,
            tintHex: proj.behavior === 'reflect' ? '#4ade80' : null
        });
    }
}
