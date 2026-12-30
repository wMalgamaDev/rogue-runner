function hsvToHex(h, s, v) {
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    const toHex = n => Math.round((n + m) * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsv(hex) {
    const clean = String(hex || '#ffffff').replace('#', '').trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { h: 40, s: 0.35, v: 1 };
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
        if (max === r) h = 60 * (((g - b) / d) % 6);
        else if (max === g) h = 60 * ((b - r) / d + 2);
        else h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
    return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function mountCustomColorPicker(container, initialHex, onChange) {
    let hsv = hexToHsv(initialHex);
    let currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);

    container.innerHTML = `
        <div style="background:#101010; border:1px solid #383838; border-radius:5px; padding:6px;">
            <div style="display:flex; gap:6px; align-items:center; margin-bottom:6px;">
                <div class="cp-swatch" style="width:26px; height:26px; border-radius:4px; border:1px solid #666; background:${currentHex}; flex-shrink:0;"></div>
                <input type="text" class="cp-hex" value="${currentHex.toUpperCase()}" maxlength="7" placeholder="#FFFFFF" style="font-family:monospace; text-transform:uppercase;">
            </div>
            <div style="display:flex; gap:6px; height:90px; touch-action:none;">
                <canvas class="cp-sv" width="150" height="90" style="flex:1; height:90px; border-radius:4px; border:1px solid #333; cursor:crosshair; display:block;"></canvas>
                <canvas class="cp-hue" width="22" height="90" style="width:22px; height:90px; border-radius:4px; border:1px solid #333; cursor:ns-resize; display:block; flex-shrink:0;"></canvas>
            </div>
        </div>
    `;

    const swatch = container.querySelector('.cp-swatch');
    const hexInput = container.querySelector('.cp-hex');
    const svCanvas = container.querySelector('.cp-sv');
    const hueCanvas = container.querySelector('.cp-hue');
    const svCtx = svCanvas.getContext('2d');
    const hueCtx = hueCanvas.getContext('2d');

    const drawHue = () => {
        const grad = hueCtx.createLinearGradient(0, 0, 0, hueCanvas.height);
        for (let i = 0; i <= 6; i++) grad.addColorStop(i / 6, `hsl(${i * 60}, 100%, 50%)`);
        hueCtx.fillStyle = grad;
        hueCtx.fillRect(0, 0, hueCanvas.width, hueCanvas.height);
        const y = (hsv.h / 360) * hueCanvas.height;
        hueCtx.strokeStyle = '#fff';
        hueCtx.lineWidth = 2;
        hueCtx.strokeRect(0, Math.max(0, Math.min(hueCanvas.height - 3, y - 1.5)), hueCanvas.width, 3);
    };

    const drawSV = () => {
        const w = svCanvas.width, h = svCanvas.height;
        svCtx.fillStyle = `hsl(${hsv.h}, 100%, 50%)`;
        svCtx.fillRect(0, 0, w, h);
        const wg = svCtx.createLinearGradient(0, 0, w, 0);
        wg.addColorStop(0, '#ffffff');
        wg.addColorStop(1, 'rgba(255,255,255,0)');
        svCtx.fillStyle = wg;
        svCtx.fillRect(0, 0, w, h);
        const bg = svCtx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, 'rgba(0,0,0,0)');
        bg.addColorStop(1, '#000000');
        svCtx.fillStyle = bg;
        svCtx.fillRect(0, 0, w, h);

        svCtx.strokeStyle = '#fff';
        svCtx.lineWidth = 1.5;
        svCtx.beginPath();
        svCtx.arc(hsv.s * w, (1 - hsv.v) * h, 5, 0, Math.PI * 2);
        svCtx.stroke();
    };

    const syncUI = (emit = true) => {
        currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);
        swatch.style.background = currentHex;
        if (document.activeElement !== hexInput) hexInput.value = currentHex.toUpperCase();
        drawHue();
        drawSV();
        if (emit && onChange) onChange(currentHex);
    };

    const bindDrag = (canvas, handler) => {
        let dragging = false;
        const getPos = (e) => {
            const rect = canvas.getBoundingClientRect();
            const pt = e.touches ? e.touches[0] : e;
            return {
                nx: Math.max(0, Math.min(1, (pt.clientX - rect.left) / rect.width)),
                ny: Math.max(0, Math.min(1, (pt.clientY - rect.top) / rect.height))
            };
        };
        const down = (e) => { e.preventDefault(); dragging = true; handler(getPos(e)); };
        const move = (e) => { if (!dragging) return; e.preventDefault(); handler(getPos(e)); };
        const up = () => { dragging = false; };
        canvas.addEventListener('mousedown', down);
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
        canvas.addEventListener('touchstart', down, { passive: false });
        canvas.addEventListener('touchmove', move, { passive: false });
        window.addEventListener('touchend', up);
    };

    bindDrag(svCanvas, ({ nx, ny }) => { hsv.s = nx; hsv.v = 1 - ny; syncUI(true); });
    bindDrag(hueCanvas, ({ ny }) => { hsv.h = Math.min(359.9, ny * 360); syncUI(true); });

    hexInput.addEventListener('input', () => {
        let val = hexInput.value.trim();
        if (!val.startsWith('#')) val = '#' + val;
        if (/^#[0-9a-fA-F]{6}$/.test(val)) {
            hsv = hexToHsv(val);
            syncUI(true);
        }
    });

    syncUI(false);
    return {
        setValue(newHex) {
            hsv = hexToHsv(newHex);
            syncUI(false);
        }
    };
}
