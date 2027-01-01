import { state } from './state.js';
import { ENTITY_KINDS, buildDefaultGroup } from './schema.js';

export function parseGridPositions(rawStr, laneCount) {
    const maxLane = Math.floor((laneCount || 3) / 2);
    const items = String(rawStr ?? '1')
        .split(',')
        .map(s => parseInt(s.trim(), 10))
        .filter(n => Number.isFinite(n));

    const lanes = new Set();
    for (const n of items) {
        if (n < 0) {
            lanes.add(Math.max(-maxLane, Math.min(maxLane, n)));
        } else if (n < laneCount) {
            lanes.add(n - maxLane);
        }
    }
    return Array.from(lanes);
}

export function spawnFixedGridRows(lastRowRef, blockGameplaySpawns = false) {
    const cfg = state.gameConfig;
    const wCfg = cfg.world || buildDefaultGroup('world');
    const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
    const tileW = Math.max(1, Number(wCfg.laneWidth) || 140);
    const laneCount = wCfg.laneCount || 3;
    const spawnZ = wCfg.maxZ || 2200;

    const currentMaxRow = Math.ceil((state.worldDistance + spawnZ) / tileD);
    if (lastRowRef.value < 0) {
        lastRowRef.value = currentMaxRow;
        return;
    }

    const fixedEntities = Object.entries(cfg.entities).filter(([, ent]) => {
        const meta = ENTITY_KINDS[ent.kind];
        return meta && !meta.isSurface && ent.kind !== 'player' && ent.kind !== 'enemy' && ent.kind !== 'projectile'
            && ent.tilePlacement === 'fixed' && Array.isArray(ent.placementRules) && ent.placementRules.length > 0;
    });

    if (fixedEntities.length === 0) {
        lastRowRef.value = currentMaxRow;
        return;
    }

    if (!lastRowRef.ruleNextRows) lastRowRef.ruleNextRows = new Map();

    for (let row = lastRowRef.value + 1; row <= currentMaxRow; row++) {
        const rowZ = row * tileD - state.worldDistance;
        for (const [key, ent] of fixedEntities) {
            const allowInCombat = typeof ent.spawnDuringCombat === 'boolean' ? ent.spawnDuringCombat : (ent.kind === 'decor');
            if (blockGameplaySpawns && !allowInCombat) continue;
            ent.placementRules.forEach((rule, rIdx) => {
                const rawMin = Math.max(1, Math.round(Number(rule.everyMin ?? rule.every) || 1));
                const rawMax = Math.max(rawMin, Math.round(Number(rule.everyMax ?? rule.every) || rawMin));
                const offset = Math.max(0, Math.round(Number(rule.offset) || 0));

                if (rawMin === rawMax) {
                    if ((row % rawMin) !== (offset % rawMin)) return;
                } else {
                    const ruleId = `${key}_${rIdx}`;
                    let targetRow = lastRowRef.ruleNextRows.get(ruleId);
                    if (targetRow === undefined) {
                        targetRow = row + (offset % rawMax);
                        lastRowRef.ruleNextRows.set(ruleId, targetRow);
                    }
                    if (row < targetRow) return;
                    const step = rawMin + Math.floor(Math.random() * (rawMax - rawMin + 1));
                    lastRowRef.ruleNextRows.set(ruleId, row + step);
                }

                const lanes = parseGridPositions(rule.positions, laneCount);
                const hTiles = Number(rule.heightTiles) || 0;
                const worldY = hTiles * tileW;

                for (const lane of lanes) {
                    state.objects.push({
                        kind: ent.kind,
                        entityKey: key,
                        lane,
                        y: worldY,
                        z: rowZ,
                        flipX: Boolean(rule.flipX),
                        flipY: Boolean(rule.flipY),
                        angle: Number(rule.angle) || 0,
                        glowX: Number.isFinite(Number(rule.glowX)) ? Number(rule.glowX) : undefined,
                        glowY: Number.isFinite(Number(rule.glowY)) ? Number(rule.glowY) : undefined,
                        glowZ: Number.isFinite(Number(rule.glowZ)) ? Number(rule.glowZ) : undefined
                    });
                }
            });
        }
    }

    lastRowRef.value = currentMaxRow;
}
