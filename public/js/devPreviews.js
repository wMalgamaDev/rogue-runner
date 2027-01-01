import { state } from './state.js';
import { ENTITY_KINDS, buildDefaultGroup, normalizePatternSteps } from './schema.js';
import { TunnelRenderer } from './renderer3d.js';
import { initProjectileMotion, stepProjectileMotion } from './projectileMotion.js';

export class DevLivePreviews {
    constructor() {
        this.worldCanvas = document.getElementById('worldPreviewCanvas');
        this.spawnCanvas = document.getElementById('spawnPreviewCanvas');
        this.combatCanvas = document.getElementById('combatPreviewCanvas');
        this.projCanvas = document.getElementById('projectilePreviewCanvas');

        this.worldRenderer = null;
        this.spawnRenderer = null;
        this.combatRenderer = null;
        this.projRenderer = null;
        this.simSingleProjKey = null;
        this.simSingleProj = null;

        this.animTime = 0;
        this.worldDist = 0;
        this.lastTs = 0;
        this.rafId = null;

        this.simPatternKey = null;
        this.simEnemyKey = null;
        this.simClock = 0;
        this.simFired = [];
        this.simDone = false;
        this.simCooldown = 0;
        this.simProjectiles = [];
        this.onSimClockTick = null;
    }

    setCombatPreviewTarget(patternKey, enemyKey = null) {
        this.simPatternKey = patternKey;
        if (enemyKey !== null) this.simEnemyKey = enemyKey;
        this.restartCombatSim();
    }

    restartCombatSim() {
        this.simClock = 0;
        this.simFired = [];
        this.simDone = false;
        this.simCooldown = 0;
        this.simProjectiles = [];
        if (this.onSimClockTick) this.onSimClockTick(0, false);
    }

    getOrCreateRenderer(prop, canvas) {
        if (!canvas || canvas.offsetParent === null) return null;
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        if (!this[prop]) {
            this[prop] = new TunnelRenderer(canvas);
        }
        return this[prop];
    }

    start() {
        if (this.rafId) return;
        this.lastTs = 0;
        const tick = (ts) => {
            if (!this.rafId) return;
            if (!this.lastTs) this.lastTs = ts;
            const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
            this.lastTs = ts;

            this.animTime += dt;
            const speed = state.gameConfig?.physics?.baseSpeed || 15;
            this.worldDist += speed * dt * 35;

            this.renderWorldViewport();
            this.renderSpawnViewport();
            this.renderCombatViewport(dt);
            this.renderProjectileViewport(dt);

            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    }

    stop() {
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        for (const key of ['worldRenderer', 'spawnRenderer', 'combatRenderer', 'projRenderer']) {
            if (this[key]) {
                try { this[key].renderer.forceContextLoss(); } catch (_) {}
                this[key].renderer.dispose();
                this[key] = null;
            }
        }
    }

    syncRendererSize(canvas, renderer) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            renderer.resize(Math.floor(rect.width), Math.floor(rect.height));
        }
    }

    renderWorldViewport() {
        if (!state.gameConfig || !this.worldCanvas || this.worldCanvas.offsetParent === null) return;
        if (!this.getOrCreateRenderer("worldRenderer", this.worldCanvas)) return;
        this.syncRendererSize(this.worldCanvas, this.worldRenderer);

        this.worldRenderer.renderScene({
            items: [{ entityKey: 'player_run', x: 0, y: 0, z: 180, hasShadow: true, shadowRadius: 34 }],
            worldDistance: this.worldDist,
            animTime: this.animTime,
            playerZ: 180
        });
    }

    renderSpawnViewport() {
        if (!state.gameConfig || !this.spawnCanvas || this.spawnCanvas.offsetParent === null) return;
        if (!this.getOrCreateRenderer("spawnRenderer", this.spawnCanvas)) return;
        this.syncRendererSize(this.spawnCanvas, this.spawnRenderer);

        const cfg = state.gameConfig;
        const laneW = cfg.world.laneWidth;
        const spawnDist = cfg.spawn.spawnDist;
        const playerZ = 180;

        const laneKeys = Object.keys(cfg.entities).filter(k => {
            const meta = ENTITY_KINDS[cfg.entities[k].kind];
            return meta && !meta.isSurface && cfg.entities[k].kind !== 'player' && cfg.entities[k].kind !== 'enemy' && cfg.entities[k].kind !== 'projectile';
        });

        const items = [{ entityKey: 'player_run', x: 0, y: 0, z: playerZ, hasShadow: true, shadowRadius: 34 }];
        for (let row = 1; row <= 3; row++) {
            const rz = playerZ + row * spawnDist;
            if (rz > cfg.world.maxZ) break;
            const key = laneKeys[(row - 1) % laneKeys.length] || 'obstacle_block';
            items.push({ entityKey: key, x: ((row % 3) - 1) * laneW, y: 0, z: rz, hasShadow: true, shadowRadius: 24 });
        }

        this.spawnRenderer.renderScene({
            items,
            worldDistance: this.worldDist,
            animTime: this.animTime,
            playerZ,
            collisionZoneZ: cfg.spawn.collisionDepth
        });
    }

    renderCombatViewport(dt = 0) {
        if (!state.gameConfig || !this.combatCanvas || this.combatCanvas.offsetParent === null) return;
        if (!this.getOrCreateRenderer("combatRenderer", this.combatCanvas)) return;
        this.syncRendererSize(this.combatCanvas, this.combatRenderer);

        const cfg = state.gameConfig;
        const wCfg = cfg.world || buildDefaultGroup('world');
        const cCfg = cfg.combat || buildDefaultGroup('combat');
        const playerZ = 180;
        const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
        const enemyZ = playerZ + Math.max(1, Number(cCfg.stopTilesBeforeEnemy ?? 5)) * tileD;

        const enemyKeys = Object.keys(cfg.entities).filter(k => cfg.entities[k].kind === 'enemy');
        const enemyKey = (this.simEnemyKey && cfg.entities[this.simEnemyKey]) ? this.simEnemyKey : (enemyKeys[0] || null);
        const enemyEnt = enemyKey ? cfg.entities[enemyKey] : null;

        const pat = cfg.attackPatterns?.[this.simPatternKey];
        const steps = pat ? normalizePatternSteps(pat) : [];
        const laneCount = wCfg.laneCount || 3;
        const maxLane = Math.floor(laneCount / 2);

        const colDepth = cfg.spawn?.collisionDepth || 25;
        if (dt > 0 && steps.length > 0 && enemyEnt) {
            if (this.simDone) {
                const hasAhead = this.simProjectiles.some(p => p.z >= playerZ - colDepth);
                if (!hasAhead) {
                    this.simCooldown -= dt;
                    if (this.simCooldown <= 0) {
                        this.simClock = 0;
                        this.simFired = new Array(steps.length).fill(false);
                        this.simDone = false;
                    }
                }
            } else {
                if (this.simFired.length !== steps.length) {
                    this.simFired = new Array(steps.length).fill(false);
                }
                let allFired = true;
                for (let i = 0; i < steps.length; i++) {
                    if (this.simFired[i]) continue;
                    const t = Math.max(0, Number(steps[i].time) || 0);
                    if (this.simClock + 1e-6 >= t) {
                        this.simFired[i] = true;
                        const st = steps[i];
                        if (st && cfg.entities[st.projectileKey]) {
                            const pEnt = cfg.entities[st.projectileKey];
                            const lane = st.lane === 'random'
                                ? (Math.floor(Math.random() * laneCount) - maxLane)
                                : Math.max(-maxLane, Math.min(maxLane, Math.round(Number(st.lane) || 0)));
                            const customSpd = Number(st.speed);
                            const spd = (Number.isFinite(customSpd) && customSpd > 0)
                                ? customSpd
                                : (Number(enemyEnt.projectileSpeed) || 22) * (Number(pEnt.speedMult) || 1);
                            const sp = { entityKey: st.projectileKey, behavior: pEnt.projBehavior || 'dodge', lane, z: enemyZ - 40, speed: spd };
                            initProjectileMotion(sp, wCfg.laneWidth || 140);
                            this.simProjectiles.push(sp);
                        }
                    } else {
                        allFired = false;
                    }
                }
                if (allFired) {
                    this.simDone = true;
                    this.simCooldown = Math.max(0, Number(pat.nextDelay) || 0);
                } else {
                    this.simClock += dt;
                }
            }
            if (this.onSimClockTick) this.onSimClockTick(this.simClock, !this.simDone);
        }

        const step = dt * 60;
        for (let i = this.simProjectiles.length - 1; i >= 0; i--) {
            const simEnt = cfg.entities[this.simProjectiles[i].entityKey]; stepProjectileMotion(this.simProjectiles[i], simEnt, dt, step, wCfg, 0);
            if (this.simProjectiles[i].z < -60) this.simProjectiles.splice(i, 1);
        }

        const items = [{ entityKey: 'player_run', x: 0, y: 0, z: playerZ, hasShadow: true, shadowRadius: 34 }];
        if (enemyKey) {
            items.push({
                entityKey: enemyKey,
                x: 0,
                y: 0,
                z: enemyZ,
                hasShadow: true,
                shadowRadius: 46,
                hpRatio: 0.75,
                hpBarW: Number(cCfg.hpBarWidth) || 120,
                hpBarH: Number(cCfg.hpBarHeight) || 14,
                hpBarOffsetY: Number(cCfg.hpBarOffsetY) || 20
            });
        }
        for (const p of this.simProjectiles) {
            items.push({
                entityKey: p.entityKey,
                x: typeof p.x === 'number' ? p.x : p.lane * wCfg.laneWidth,
                y: typeof p.y === 'number' ? p.y : 0,
                z: p.z,
                hasShadow: true,
                shadowRadius: 20,
                tintHex: p.behavior === 'reflect' ? '#4ade80' : null
            });
        }

        this.combatRenderer.renderScene({
            items,
            worldDistance: 0,
            animTime: this.animTime,
            playerZ,
            collisionZoneZ: cfg.spawn.collisionDepth
        });
    }

    setProjectilePreviewTarget(projKey) {
        this.simSingleProjKey = projKey;
        this.restartProjectileSim();
    }

    restartProjectileSim() {
        const cfg = state.gameConfig;
        const wCfg = cfg?.world || buildDefaultGroup('world');
        const cCfg = cfg?.combat || buildDefaultGroup('combat');
        const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
        const enemyZ = 180 + Math.max(1, Number(cCfg.stopTilesBeforeEnemy ?? 5)) * tileD;
        const pEnt = cfg?.entities?.[this.simSingleProjKey];
        if (!pEnt || pEnt.kind !== 'projectile') {
            this.simSingleProj = null;
            return;
        }
        const spd = 22 * (Number(pEnt.speedMult) || 1);
        const proj = { entityKey: this.simSingleProjKey, behavior: pEnt.projBehavior || 'dodge', lane: 0, z: enemyZ - 40, speed: spd };
        initProjectileMotion(proj, wCfg.laneWidth || 140);
        this.simSingleProj = proj;
    }

    renderProjectileViewport(dt = 0) {
        if (!state.gameConfig || !this.projCanvas || this.projCanvas.offsetParent === null) return;
        if (!this.getOrCreateRenderer("projRenderer", this.projCanvas)) return;
        this.syncRendererSize(this.projCanvas, this.projRenderer);

        const cfg = state.gameConfig;
        const wCfg = cfg.world || buildDefaultGroup('world');
        const cCfg = cfg.combat || buildDefaultGroup('combat');
        const playerZ = 180;
        const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
        const enemyZ = playerZ + Math.max(1, Number(cCfg.stopTilesBeforeEnemy ?? 5)) * tileD;
        const pEnt = cfg.entities?.[this.simSingleProjKey];

        if (!pEnt || pEnt.kind !== 'projectile') return;
        if (!this.simSingleProj || this.simSingleProj.entityKey !== this.simSingleProjKey) {
            this.restartProjectileSim();
        }

        if (dt > 0 && this.simSingleProj) {
            const step = dt * 60;
            stepProjectileMotion(this.simSingleProj, pEnt, dt, step, wCfg, 0);
            if (this.simSingleProj.z < -40) {
                this.restartProjectileSim();
            }
        }

        const enemyKey = Object.keys(cfg.entities).find(k => cfg.entities[k].kind === 'enemy');
        const items = [{ entityKey: 'player_run', x: 0, y: 0, z: playerZ, hasShadow: true, shadowRadius: 34 }];
        if (enemyKey) {
            items.push({ entityKey: enemyKey, x: 0, y: 0, z: enemyZ, hasShadow: true, shadowRadius: 46 });
        }
        if (this.simSingleProj) {
            items.push({
                entityKey: this.simSingleProj.entityKey,
                x: this.simSingleProj.x,
                y: this.simSingleProj.y,
                z: this.simSingleProj.z,
                hasShadow: true,
                shadowRadius: 20,
                tintHex: this.simSingleProj.behavior === 'reflect' ? '#4ade80' : null
            });
        }

        this.projRenderer.renderScene({
            items,
            worldDistance: 0,
            animTime: this.animTime,
            playerZ,
            collisionZoneZ: cfg.spawn.collisionDepth
        });
    }

}
