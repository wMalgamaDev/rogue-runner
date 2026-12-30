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

export function spawnFixedGridRows(lastRowRef) {
    const cfg = state.gameConfig;
    const wCfg = cfg.world || buildDefaultGroup('world');
    const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
    const tileW = Math.max(1, Number(wCfg.laneWidth) || 140);
    const laneCount = wCfg.laneCount || 3;
    const spawnZ = wCfg.maxZ || 2200;

    const currentMaxRow = Math.floor((state.worldDistance + spawnZ) / tileD);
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

    for (let row = lastRowRef.value + 1; row <= currentMaxRow; row++) {
        const rowZ = row * tileD - state.worldDistance;
        for (const [key, ent] of fixedEntities) {
            for (const rule of ent.placementRules) {
                const every = Math.max(1, Math.round(Number(rule.every) || 1));
                const offset = ((Math.round(Number(rule.offset) || 0) % every) + every) % every;
                if ((row % every) !== offset) continue;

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
            }
        }
    }

    lastRowRef.value = currentMaxRow;
}
