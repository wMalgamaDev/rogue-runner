import { state, DEFAULT_WORLD } from './state.js';

const DEG2RAD = Math.PI / 180;

export function getCameraBasis(vp = null) {
    const wCfg = state.gameConfig?.world || DEFAULT_WORLD;
    const width = vp ? vp.width : state.width;
    const height = vp ? vp.height : state.height;

    const pitch = (wCfg.camPitch || 0) * DEG2RAD; // Наклон вверх/вниз (ось X)
    const yaw = (wCfg.camYaw || 0) * DEG2RAD;     // Поворот влево/вправо (ось Y)
    const roll = (wCfg.camRoll || 0) * DEG2RAD;   // Крен экрана (ось Z)

    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosR = Math.cos(roll), sinR = Math.sin(roll);

    // Вектор взгляда (Forward)
    const fx = sinY * cosP;
    const fy = -sinP;
    const fz = cosY * cosP;

    // Вектор вправо до крена (Right0) и вверх до крена (Up0)
    const r0x = cosY, r0y = 0, r0z = -sinY;
    const u0x = sinY * sinP, u0y = cosP, u0z = cosY * sinP;

    // Применяем крен (Roll)
    const rx = r0x * cosR + u0x * sinR;
    const ry = r0y * cosR + u0y * sinR;
    const rz = r0z * cosR + u0z * sinR;

    const ux = -r0x * sinR + u0x * cosR;
    const uy = -r0y * sinR + u0y * cosR;
    const uz = -r0z * sinR + u0z * cosR;

    const fov = wCfg.fov || 320;
    const baseCamY = height * (wCfg.camHeight || 0.56);

    // Опорная точка фокуса на трассе (зона игрока z = 180), вокруг которой вращается камера
    const pivotZ = 180;
    const armLength = fov + pivotZ;

    // Позиция камеры на орбите вокруг точки (0, 0, pivotZ) + базовая высота
    const camX = -fx * armLength;
    const camY = Math.max(20, baseCamY - fy * armLength);
    const camZ = pivotZ - fz * armLength;

    return {
        fov,
        pitch,
        cosP,
        camX,
        camY,
        camZ,
        cx: width * 0.5,
        cy: height * (wCfg.horizonRatio || 0.36),
        rx, ry, rz,
        ux, uy, uz,
        fx, fy, fz
    };
}

export function projectPoint3D(x, y, z, basis) {
    const dx = x - basis.camX;
    const dy = y - basis.camY;
    const dz = z - basis.camZ;

    const xc = dx * basis.rx + dy * basis.ry + dz * basis.rz;
    const yc = dx * basis.ux + dy * basis.uy + dz * basis.uz;
    const zc = dx * basis.fx + dy * basis.fy + dz * basis.fz;

    if (zc <= 1) return { x: basis.cx, y: basis.cy, scale: 0, behind: true };

    const scale = basis.fov / zc;
    return {
        x: basis.cx + xc * scale,
        y: basis.cy - yc * scale,
        scale,
        behind: false
    };
}
