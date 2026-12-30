import { state } from './state.js';
import { ENTITY_KINDS, buildDefaultGroup, getWorldPpu } from './schema.js';

export class AtlasCanvasEditor {
    constructor(getCurrentEntity) {
        this.getCurrentEntity = getCurrentEntity;
        this.selectedFrameIndex = 0;
        this.zoom = 2;
        this.toolMode = 'select';
        this.isInteracting = false;
        this.selStart = { x: 0, y: 0 };
        this.dragStart = { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 };

        this.viewport = document.getElementById('atlasViewport');
        this.canvas = document.getElementById('atlasCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.previewCanvas = document.getElementById('entityPreviewCanvas');
        this.prCtx = this.previewCanvas.getContext('2d');
        this.framesListEl = document.getElementById('framesList');
        this.modeSelectBtn = document.getElementById('modeSelectBtn');
        this.modeDragBtn = document.getElementById('modeDragBtn');
        this.zoomSlider = document.getElementById('zoomSlider');
        this.zoomLabel = document.getElementById('zoomLabel');

        this.bindEvents();
    }

    renderFramesList() {
        const ent = this.getCurrentEntity();
        if (!ent) return;
        if (this.selectedFrameIndex >= ent.frames.length) {
            this.selectedFrameIndex = Math.max(0, ent.frames.length - 1);
        }

        this.framesListEl.innerHTML = '';
        if (ent.frames.length === 0) {
            this.framesListEl.innerHTML = '<p class="hint">Кадров нет. Нажми "+ КАДР" или выдели область на атласе.</p>';
            return;
        }

        ent.frames.forEach((fr, idx) => {
            const div = document.createElement('div');
            div.className = 'frame-item' + (idx === this.selectedFrameIndex ? ' active-frame' : '');
            div.innerHTML = `
                <div class="frame-top">
                    <strong style="font-size: 12px; color: ${idx === this.selectedFrameIndex ? '#fff' : '#999'};">
                        Кадр #${idx} ${idx === this.selectedFrameIndex ? '(Активный)' : ''}
                    </strong>
                    <div style="display: flex; gap: 4px;">
                        <button class="small-btn select-fr-btn" data-idx="${idx}">Выбрать</button>
                        <button class="small-btn danger-btn del-fr-btn" data-idx="${idx}">✕</button>
                    </div>
                </div>
                <div class="frame-coords">
                    <div class="field"><span>X</span><input type="number" data-idx="${idx}" data-prop="x" value="${fr.x}"></div>
                    <div class="field"><span>Y</span><input type="number" data-idx="${idx}" data-prop="y" value="${fr.y}"></div>
                    <div class="field"><span>W</span><input type="number" data-idx="${idx}" data-prop="w" value="${fr.w}"></div>
                    <div class="field"><span>H</span><input type="number" data-idx="${idx}" data-prop="h" value="${fr.h}"></div>
                </div>
            `;
            this.framesListEl.appendChild(div);
        });

        this.framesListEl.querySelectorAll('.select-fr-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.selectedFrameIndex = parseInt(btn.dataset.idx, 10);
                this.renderFramesList();
                this.drawAtlas();
                this.drawPreview();
            });
        });

        this.framesListEl.querySelectorAll('.del-fr-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx, 10);
                ent.frames.splice(idx, 1);
                state.textureRevision++;
                this.renderFramesList();
                this.drawAtlas();
                this.drawPreview();
            });
        });

        this.framesListEl.querySelectorAll('input[type="number"]').forEach(inp => {
            inp.addEventListener('input', () => {
                const idx = parseInt(inp.dataset.idx, 10);
                const prop = inp.dataset.prop;
                ent.frames[idx][prop] = Math.max(0, parseInt(inp.value, 10) || 0);
                state.textureRevision++;
                this.drawAtlas();
                this.drawPreview();
            });
        });
    }

    drawAtlas() {
        const w = state.atlasLoaded ? state.atlasImage.width : 256;
        const h = state.atlasLoaded ? state.atlasImage.height : 256;
        document.getElementById('atlasSizeLabel').textContent = state.atlasLoaded ? `${w}x${h}` : '0x0';

        this.canvas.width = Math.round(w * this.zoom);
        this.canvas.height = Math.round(h * this.zoom);

        const { ctx, canvas, zoom } = this;
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#101010';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        if (state.atlasLoaded && state.atlasImage) {
            ctx.drawImage(state.atlasImage, 0, 0, canvas.width, canvas.height);
        } else {
            ctx.fillStyle = '#666';
            ctx.font = '12px monospace';
            ctx.fillText('Загрузите PNG/JPG атлас выше', 16, 36);
        }

        const ent = this.getCurrentEntity();
        if (ent) {
            ent.frames.forEach((fr, idx) => {
                const isSel = idx === this.selectedFrameIndex;
                ctx.strokeStyle = isSel ? '#ffffff' : 'rgba(180, 180, 180, 0.7)';
                ctx.lineWidth = isSel ? 2 : 1;
                ctx.strokeRect(fr.x * zoom, fr.y * zoom, fr.w * zoom, fr.h * zoom);

                ctx.fillStyle = isSel ? '#ffffff' : '#bdbdbd';
                ctx.font = 'bold 11px monospace';
                ctx.fillText(`#${idx} (${fr.w}x${fr.h})`, fr.x * zoom + 2, Math.max(11, fr.y * zoom - 3));
            });
        }
    }

    drawPreview() {
        const ent = this.getCurrentEntity();
        if (!ent) return;

        const { previewCanvas, prCtx } = this;
        const cw = previewCanvas.width;
        const ch = previewCanvas.height;
        prCtx.imageSmoothingEnabled = false;
        prCtx.clearRect(0, 0, cw, ch);

        const laneW = (state.gameConfig?.world || buildDefaultGroup('world')).laneWidth;
        const ppu = getWorldPpu(state.gameConfig);
        const sc = ent.scale || 1;
        const sDrawW = ent.drawW * sc;
        const sDrawH = ent.drawH * sc;
        const sDrawX = (ent.drawX || 0) * ppu * sc;
        const sDrawY = (ent.drawY || 0) * ppu * sc;

        const sHitW = ent.hitW * sc;
        const sHitH = ent.hitH * sc;
        const sHitX = (ent.hitX || 0) * ppu * sc;
        const sHitY = (ent.hitY || 0) * ppu * sc;
        const maxExtent = Math.max(laneW + 10, sDrawH + Math.abs(sDrawY), sHitH + Math.abs(sHitY), sDrawW, sHitW);
        const viewScale = Math.min(0.85, (ch - 36) / maxExtent);
        const floorY = ch - 22;
        const centerX = cw / 2;

        const lanePreviewW = laneW * viewScale;
        prCtx.fillStyle = '#1f1f1f';
        prCtx.fillRect(centerX - lanePreviewW / 2, floorY, lanePreviewW, 12);
        prCtx.strokeStyle = '#666';
        prCtx.lineWidth = 1;
        prCtx.strokeRect(centerX - lanePreviewW / 2, floorY, lanePreviewW, 12);

        const dw = sDrawW * viewScale;
        const dh = sDrawH * viewScale;
        const dx = centerX + sDrawX * viewScale - dw / 2;
        const dy = floorY - sDrawY * viewScale - dh;

        const fr = ent.frames[this.selectedFrameIndex];
        if (state.atlasLoaded && fr && fr.w > 0 && fr.h > 0) {
            prCtx.drawImage(state.atlasImage, fr.x, fr.y, fr.w, fr.h, dx, dy, dw, dh);
        } else {
            prCtx.fillStyle = 'rgba(200, 200, 200, 0.2)';
            prCtx.fillRect(dx, dy, dw, dh);
        }
        prCtx.strokeStyle = '#e5e5e5';
        prCtx.lineWidth = 1.5;
        prCtx.strokeRect(dx, dy, dw, dh);

        const meta = ENTITY_KINDS[ent.kind];
        if (meta?.hasHitbox && sHitW > 0 && sHitH > 0) {
            const hw = sHitW * viewScale;
            const hh = sHitH * viewScale;
            const hx = centerX + sHitX * viewScale - hw / 2;
            const hy = floorY - sHitY * viewScale - hh;

            prCtx.fillStyle = 'rgba(255, 60, 60, 0.28)';
            prCtx.fillRect(hx, hy, hw, hh);
            prCtx.strokeStyle = '#ff4d4d';
            prCtx.lineWidth = 2;
            prCtx.strokeRect(hx, hy, hw, hh);
        }
    }

    bindEvents() {
        document.getElementById('addFrameBtn').addEventListener('click', () => {
            const ent = this.getCurrentEntity();
            const last = ent.frames[ent.frames.length - 1];
            ent.frames.push(last ? { ...last, x: last.x + last.w } : { x: 0, y: 0, w: 16, h: 16 });
            this.selectedFrameIndex = ent.frames.length - 1;
            state.textureRevision++;
            this.renderFramesList();
            this.drawAtlas();
            this.drawPreview();
        });

        this.modeSelectBtn.addEventListener('click', () => {
            this.toolMode = 'select';
            this.modeSelectBtn.classList.add('active-mode');
            this.modeDragBtn.classList.remove('active-mode');
            this.canvas.style.cursor = 'crosshair';
        });

        this.modeDragBtn.addEventListener('click', () => {
            this.toolMode = 'drag';
            this.modeDragBtn.classList.add('active-mode');
            this.modeSelectBtn.classList.remove('active-mode');
            this.canvas.style.cursor = 'grab';
        });

        this.zoomSlider.addEventListener('input', () => {
            this.zoom = parseFloat(this.zoomSlider.value) || 1;
            this.zoomLabel.textContent = this.zoom.toFixed(1) + 'x';
            this.drawAtlas();
        });

        const getPt = e => (e.touches && e.touches.length > 0)
            ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
            : { x: e.clientX, y: e.clientY };

        const toAtlasPx = (cx, cy) => {
            const rect = this.canvas.getBoundingClientRect();
            const maxW = state.atlasLoaded ? state.atlasImage.width : 256;
            const maxH = state.atlasLoaded ? state.atlasImage.height : 256;
            return {
                x: Math.max(0, Math.min(maxW, Math.round((cx - rect.left) / this.zoom))),
                y: Math.max(0, Math.min(maxH, Math.round((cy - rect.top) / this.zoom)))
            };
        };

        const onDown = e => {
            e.preventDefault();
            const pt = getPt(e);
            this.isInteracting = true;

            if (this.toolMode === 'drag') {
                this.canvas.style.cursor = 'grabbing';
                this.dragStart = {
                    x: pt.x, y: pt.y,
                    scrollLeft: this.viewport.scrollLeft,
                    scrollTop: this.viewport.scrollTop
                };
            } else {
                const ent = this.getCurrentEntity();
                if (ent.frames.length === 0) {
                    ent.frames.push({ x: 0, y: 0, w: 16, h: 16 });
                    this.selectedFrameIndex = 0;
                }
                this.selStart = toAtlasPx(pt.x, pt.y);
                this.drawAtlas();
            }
        };

        const onMove = e => {
            if (!this.isInteracting) return;
            e.preventDefault();
            const pt = getPt(e);

            if (this.toolMode === 'drag') {
                this.viewport.scrollLeft = this.dragStart.scrollLeft - (pt.x - this.dragStart.x);
                this.viewport.scrollTop = this.dragStart.scrollTop - (pt.y - this.dragStart.y);
            } else {
                const cur = toAtlasPx(pt.x, pt.y);
                const ent = this.getCurrentEntity();
                if (ent.frames[this.selectedFrameIndex]) {
                    ent.frames[this.selectedFrameIndex] = {
                        x: Math.min(this.selStart.x, cur.x),
                        y: Math.min(this.selStart.y, cur.y),
                        w: Math.max(1, Math.abs(cur.x - this.selStart.x)),
                        h: Math.max(1, Math.abs(cur.y - this.selStart.y))
                    };
                }
                this.drawAtlas();
            }
        };

        const onUp = () => {
            if (!this.isInteracting) return;
            this.isInteracting = false;
            if (this.toolMode === 'drag') {
                this.canvas.style.cursor = 'grab';
            } else {
                state.textureRevision++;
                this.renderFramesList();
                this.drawAtlas();
                this.drawPreview();
            }
        };

        this.viewport.addEventListener('mousedown', onDown);
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
        this.viewport.addEventListener('touchstart', onDown, { passive: false });
        this.viewport.addEventListener('touchmove', onMove, { passive: false });
        this.viewport.addEventListener('touchend', onUp);
    }
}
