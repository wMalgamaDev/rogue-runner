import { state } from './state.js';
import { normalizePatternSteps } from './schema.js';

export class PatternTimelineView {
    constructor({ container, onSelect, onChange, onAddAt }) {
        this.container = container;
        this.onSelect = onSelect;
        this.onChange = onChange;
        this.onAddAt = onAddAt;
        this.selectedIndex = 0;
        this.cursorTime = 0;
        this.cursorActive = false;
        this.dragIndex = -1;
        this.maxTime = 2.0;
        this.trackEl = null;
        this.cursorEl = null;
        this.timeLabelEl = null;
    }

    getLaneRows() {
        const count = state.gameConfig?.world?.laneCount || 3;
        const lanes = count === 5 ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
        return [
            { val: 'random', label: '🎲' },
            ...lanes.map(l => ({ val: l, label: l > 0 ? `+${l}` : String(l) }))
        ];
    }

    setCursor(time, active) {
        this.cursorTime = Math.max(0, time || 0);
        this.cursorActive = !!active;
        if (this.timeLabelEl) {
            this.timeLabelEl.textContent = `${this.cursorTime.toFixed(2)}с`;
        }
        if (this.cursorEl && this.maxTime > 0) {
            const pct = Math.min(100, Math.max(0, (this.cursorTime / this.maxTime) * 100));
            this.cursorEl.style.left = `${pct}%`;
            this.cursorEl.style.opacity = this.cursorActive ? '1' : '0.35';
        }
    }

    render(pattern) {
        if (!this.container) return;
        if (!pattern) {
            this.container.innerHTML = '';
            return;
        }
        const steps = normalizePatternSteps(pattern);
        if (this.selectedIndex >= steps.length) {
            this.selectedIndex = Math.max(0, steps.length - 1);
        }

        const highest = steps.reduce((m, s) => Math.max(m, Number(s.time) || 0), 0);
        this.maxTime = Math.max(1.5, Math.ceil((highest + 0.4) * 2) / 2);
        const rows = this.getLaneRows();
        const rowH = 22;
        const totalH = rows.length * rowH;

        const ticks = [];
        const tickStep = this.maxTime <= 3 ? 0.5 : 1.0;
        for (let t = 0; t <= this.maxTime + 1e-4; t += tickStep) {
            const pct = (t / this.maxTime) * 100;
            ticks.push(`<span style="position:absolute;left:${pct}%;transform:translateX(-50%);font-size:9px;color:#737373;">${t.toFixed(1)}с</span>`);
        }

        const gridLines = [];
        for (let t = 0; t <= this.maxTime + 1e-4; t += 0.25) {
            const pct = (t / this.maxTime) * 100;
            const major = Math.abs((t / tickStep) - Math.round(t / tickStep)) < 1e-3;
            gridLines.push(`<div style="position:absolute;top:0;bottom:0;left:${pct}%;width:1px;background:${major ? '#303030' : '#1e1e1e'};pointer-events:none;"></div>`);
        }

        const rowsHtml = rows.map((r, rIdx) => `
            <div data-row-idx="${rIdx}" style="height:${rowH}px;border-bottom:1px solid #232323;display:flex;align-items:center;position:relative;">
                <span style="width:26px;font-size:10px;color:#8c8c8c;text-align:center;flex-shrink:0;border-right:1px solid #2b2b2b;background:#121212;height:100%;line-height:${rowH}px;">${r.label}</span>
            </div>
        `).join('');

        const dotsHtml = steps.map((st, idx) => {
            const rIdx = rows.findIndex(r => String(r.val) === String(st.lane));
            const safeRow = rIdx >= 0 ? rIdx : Math.floor(rows.length / 2);
            const topPx = safeRow * rowH + rowH / 2;
            const pct = Math.min(100, Math.max(0, ((Number(st.time) || 0) / this.maxTime) * 100));
            const ent = state.gameConfig?.entities?.[st.projectileKey];
            const isReflect = ent?.projBehavior === 'reflect';
            const selected = idx === this.selectedIndex;
            const bg = isReflect ? '#4ade80' : '#f87171';
            const ring = selected ? '0 0 0 2px #ffffff, 0 0 8px rgba(255,255,255,0.6)' : '0 0 0 1px #000';
            return `<button type="button" data-kf-idx="${idx}" title="#${idx + 1} • ${(Number(st.time) || 0).toFixed(2)}с"
                style="position:absolute;left:${pct}%;top:${topPx}px;transform:translate(-50%,-50%);width:15px;height:15px;border-radius:50%;background:${bg};border:none;box-shadow:${ring};color:#0a0a0a;font-size:9px;font-weight:bold;cursor:grab;z-index:${selected ? 4 : 3};padding:0;line-height:15px;">${idx + 1}</button>`;
        }).join('');

        this.container.innerHTML = `
            <div style="background:#101010;border:1px solid #303030;border-radius:5px;padding:6px;margin-bottom:8px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;font-size:10px;color:#9e9e9e;">
                    <span>Таймлайн кейфреймов (тяни точку / тап по дорожке):</span>
                    <strong class="tl-clock" style="color:#e5e5e5;">${this.cursorTime.toFixed(2)}с</strong>
                </div>
                <div style="display:flex;">
                    <div style="width:26px;flex-shrink:0;"></div>
                    <div style="position:relative;flex:1;height:14px;">${ticks.join('')}</div>
                </div>
                <div style="position:relative;border:1px solid #2b2b2b;border-radius:4px;overflow:hidden;touch-action:none;">
                    ${rowsHtml}
                    <div class="tl-track" style="position:absolute;top:0;bottom:0;left:26px;right:0;cursor:crosshair;">
                        ${gridLines.join('')}
                        <div class="tl-cursor" style="position:absolute;top:0;bottom:0;left:0%;width:2px;background:#ef4444;opacity:0.35;pointer-events:none;z-index:2;"></div>
                        ${dotsHtml}
                    </div>
                </div>
            </div>
        `;

        this.trackEl = this.container.querySelector('.tl-track');
        this.cursorEl = this.container.querySelector('.tl-cursor');
        this.timeLabelEl = this.container.querySelector('.tl-clock');
        this.setCursor(this.cursorTime, this.cursorActive);
        this.bindEvents(pattern, rows, rowH, totalH);
    }

    bindEvents(pattern, rows, rowH, totalH) {
        if (!this.trackEl) return;
        const steps = pattern.steps;

        const posToValues = (clientX, clientY) => {
            const rect = this.trackEl.getBoundingClientRect();
            const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
            const relY = Math.max(0, Math.min(totalH - 1, clientY - rect.top));
            const rawT = (relX / Math.max(1, rect.width)) * this.maxTime;
            const time = Math.max(0, Math.round(rawT * 20) / 20);
            const rIdx = Math.max(0, Math.min(rows.length - 1, Math.floor(relY / rowH)));
            return { time, lane: rows[rIdx].val };
        };

        this.trackEl.querySelectorAll('[data-kf-idx]').forEach(btn => {
            btn.addEventListener('pointerdown', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.kfIdx, 10);
                this.dragIndex = idx;
                this.selectedIndex = idx;
                btn.setPointerCapture(e.pointerId);
                if (this.onSelect) this.onSelect(idx);
            });
            btn.addEventListener('pointermove', (e) => {
                if (this.dragIndex !== parseInt(btn.dataset.kfIdx, 10)) return;
                const { time, lane } = posToValues(e.clientX, e.clientY);
                const st = steps[this.dragIndex];
                if (!st) return;
                st.time = time;
                st.lane = lane;
                this.render(pattern);
                if (this.onChange) this.onChange(this.dragIndex, false);
            });
            const endDrag = (e) => {
                if (this.dragIndex !== parseInt(btn.dataset.kfIdx, 10)) return;
                this.dragIndex = -1;
                if (this.onChange) this.onChange(this.selectedIndex, true);
            };
            btn.addEventListener('pointerup', endDrag);
            btn.addEventListener('pointercancel', endDrag);
        });

        this.trackEl.addEventListener('pointerdown', (e) => {
            if (e.target.closest('[data-kf-idx]')) return;
            const { time, lane } = posToValues(e.clientX, e.clientY);
            if (this.onAddAt) this.onAddAt(time, lane);
        });
    }
}
