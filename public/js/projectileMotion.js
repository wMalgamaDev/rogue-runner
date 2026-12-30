export function initProjectileMotion(proj, laneWidth) {
    proj.baseX = proj.lane * laneWidth;
    proj.x = proj.baseX;
    proj.y = 0;
    proj.distAcc = 0;
    proj.tilesPassed = 0;
    proj.age = 0;
    proj.dirSign = 1;
}

export function stepProjectileMotion(proj, projEnt, dt, step, wCfg, playerX = 0) {
    const laneW = Math.max(1, Number(wCfg.laneWidth) || 140);
    const tileD = Math.max(1, Number(wCfg.tileDepth) || 140);
    const laneCount = wCfg.laneCount || 3;
    const maxLane = Math.floor(laneCount / 2);

    if (typeof proj.baseX !== 'number') {
        initProjectileMotion(proj, laneW);
    }

    const rules = Array.isArray(projEnt?.trajRules) ? projEnt.trajRules : [];

    // 1. Ускорение / замедление
    for (const r of rules) {
        if (r.type === 'speed_ramp') {
            const accel = Number(r.accel) || 0;
            proj.speed = Math.max(2, proj.speed + accel * dt);
        }
    }

    // 2. Движение вперёд и подсчёт пройденных тайлов
    const dz = proj.speed * step;
    proj.z -= dz;
    proj.distAcc += dz;
    proj.age += dt;

    while (proj.distAcc >= tileD) {
        proj.distAcc -= tileD;
        proj.tilesPassed++;

        for (const r of rules) {
            if (r.type !== 'tile_shift') continue;
            const every = Math.max(1, Math.round(Number(r.everyTiles) || 1));
            if (proj.tilesPassed % every !== 0) continue;

            const mode = r.mode || 'bounce';
            if (mode === 'homing') {
                const targetLane = Math.max(-maxLane, Math.min(maxLane, Math.round(playerX / laneW)));
                if (proj.lane < targetLane) proj.lane++;
                else if (proj.lane > targetLane) proj.lane--;
            } else if (mode === 'wrap') {
                const dir = (Number(r.dir) || 1) >= 0 ? 1 : -1;
                let next = proj.lane + dir;
                if (next > maxLane) next = -maxLane;
                if (next < -maxLane) next = maxLane;
                proj.lane = next;
            } else {
                // bounce (отскок от стен коридора)
                if (r.dir === -1 && proj.tilesPassed === every) proj.dirSign = -1;
                let next = proj.lane + proj.dirSign;
                if (next > maxLane) {
                    proj.dirSign = -1;
                    next = Math.max(-maxLane, proj.lane - 1);
                } else if (next < -maxLane) {
                    proj.dirSign = 1;
                    next = Math.min(maxLane, proj.lane + 1);
                }
                proj.lane = next;
            }
        }
    }

    // 3. Плавное смещение к целевой полосе + волна по X
    const targetX = proj.lane * laneW;
    const lerp = 1 - Math.pow(0.72, step);
    proj.baseX += (targetX - proj.baseX) * lerp;

    let waveOffsetX = 0;
    let offsetY = 0;

    for (const r of rules) {
        if (r.type === 'wave_x') {
            const amp = (Number(r.ampLanes) || 0.5) * laneW;
            const freq = Number(r.freq) || 1.5;
            waveOffsetX += Math.sin(proj.age * freq * Math.PI * 2) * amp;
        } else if (r.type === 'wave_y') {
            const ampY = Number(r.ampY) || 80;
            const freq = Number(r.freq) || 1.5;
            const s = Math.sin(proj.age * freq * Math.PI * 2);
            offsetY += r.shape === 'sine' ? (s * 0.5 + 0.5) * ampY : Math.abs(s) * ampY;
        }
    }

    proj.x = proj.baseX + waveOffsetX;
    proj.y = Math.max(0, offsetY);
}
