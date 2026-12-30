import { ENTITY_KINDS } from './schema.js';

export class PlacementRulesEditor {
    constructor({ getEntity, onChange }) {
        this.getEntity = getEntity;
        this.onChange = onChange;
    }

    init() {
        document.getElementById('addPlacementRuleBtn')?.addEventListener('click', () => {
            const ent = this.getEntity();
            if (!ent) return;
            if (!Array.isArray(ent.placementRules)) ent.placementRules = [];
            ent.placementRules.push({
                everyMin: 4,
                everyMax: 4,
                offset: 0,
                positions: '1',
                heightTiles: 0,
                flipX: false,
                flipY: false,
                angle: 0,
                glowX: ent.glowX ?? 0,
                glowY: ent.glowY ?? 40,
                glowZ: ent.glowZ ?? 0
            });
            this.render();
            if (this.onChange) this.onChange();
        });
    }

    render() {
        const ent = this.getEntity();
        const listEl = document.getElementById('placementRulesList');
        if (!listEl) return;
        listEl.innerHTML = '';
        if (!ent) return;

        const meta = ENTITY_KINDS[ent.kind] || {};
        const isSurface = Boolean(meta.isSurface);

        if (!Array.isArray(ent.placementRules)) {
            ent.placementRules = [];
        }

        if (ent.placementRules.length === 0) {
            listEl.innerHTML = '<div class="hint" style="margin:2px 0;">Нет правил — нажмите «+ ПРАВИЛО»</div>';
            return;
        }

        ent.placementRules.forEach((rule, idx) => {
            const card = document.createElement('div');
            card.className = 'frame-item';
            card.innerHTML = `
                <div class="frame-top">
                    <span style="font-size:11px;font-weight:bold;">Правило сетки #${idx + 1}</span>
                    <button class="small-btn danger-btn" data-act="del">✕</button>
                </div>
                <div class="grid-4" style="grid-template-columns: repeat(3, 1fr); margin-bottom:4px;">
                    <div class="field"><span>От N блоков:</span><input type="number" class="pr-every-min" min="1" max="64" value="${rule.everyMin ?? rule.every ?? 4}"></div>
                    <div class="field"><span>До M блоков:</span><input type="number" class="pr-every-max" min="1" max="64" value="${rule.everyMax ?? rule.every ?? 4}"></div>
                    <div class="field"><span>Сдвиг блока:</span><input type="number" class="pr-offset" min="0" max="63" value="${rule.offset ?? 0}"></div>
                </div>
                <div class="grid-2" style="margin-bottom:4px;">
                    <div class="field"><span>Позиции / полосы:</span><input type="text" class="pr-pos" value="${rule.positions ?? '1'}" placeholder="0, 2 или -1, 1"></div>
                    <div class="field" style="display:${isSurface ? 'none' : 'flex'};"><span>Высота (тайлы Y):</span><input type="text" inputmode="decimal" class="pr-height" value="${rule.heightTiles ?? 0}"></div>
                </div>
                <div class="grid-2" style="margin-bottom:${ent.glow && !isSurface ? '4px' : '0'}; align-items:center;">
                    <div class="field"><span>Угол поворота (°):</span><input type="text" inputmode="decimal" class="pr-angle" value="${rule.angle ?? 0}"></div>
                    <div style="display:flex; gap:8px; margin-top:12px; font-size:11px;">
                        <label style="display:flex; align-items:center; gap:4px; cursor:pointer;"><input type="checkbox" class="pr-flipx" ${rule.flipX ? 'checked' : ''}> Flip X</label>
                        <label style="display:flex; align-items:center; gap:4px; cursor:pointer;"><input type="checkbox" class="pr-flipy" ${rule.flipY ? 'checked' : ''}> Flip Y</label>
                    </div>
                </div>
                <div style="display:${ent.glow && !isSurface ? 'block' : 'none'}; margin-top:4px; padding-top:4px; border-top:1px solid #262626;">
                    <div style="font-size:10px; color:#9e9e9e; margin-bottom:3px;">Точка света для этого правила (px):</div>
                    <div class="grid-4" style="grid-template-columns: repeat(3, 1fr); margin-bottom:0;">
                        <div class="field"><span>Свет X</span><input type="number" class="pr-gx" value="${rule.glowX ?? ent.glowX ?? 0}"></div>
                        <div class="field"><span>Свет Y</span><input type="number" class="pr-gy" value="${rule.glowY ?? ent.glowY ?? 40}"></div>
                        <div class="field"><span>Свет Z</span><input type="number" class="pr-gz" value="${rule.glowZ ?? ent.glowZ ?? 0}"></div>
                    </div>
                </div>
            `;

            card.querySelector('[data-act="del"]').addEventListener('click', () => {
                ent.placementRules.splice(idx, 1);
                this.render();
                if (this.onChange) this.onChange();
            });

            card.querySelector('.pr-every-min').addEventListener('input', (e) => {
                rule.everyMin = Math.max(1, parseInt(e.target.value, 10) || 1);
                if (this.onChange) this.onChange();
            });
            card.querySelector('.pr-every-max').addEventListener('input', (e) => {
                rule.everyMax = Math.max(1, parseInt(e.target.value, 10) || 1);
                if (this.onChange) this.onChange();
            });
            card.querySelector('.pr-offset').addEventListener('input', (e) => {
                rule.offset = Math.max(0, parseInt(e.target.value, 10) || 0);
                if (this.onChange) this.onChange();
            });
            card.querySelector('.pr-pos').addEventListener('input', (e) => {
                rule.positions = e.target.value;
                if (this.onChange) this.onChange();
            });
            card.querySelector('.pr-height')?.addEventListener('input', (e) => {
                const v = parseFloat(String(e.target.value).replace(',', '.'));
                rule.heightTiles = Number.isNaN(v) ? 0 : v;
                if (this.onChange) this.onChange();
            });
            card.querySelector('.pr-angle').addEventListener('input', (e) => {
                const v = parseFloat(String(e.target.value).replace(',', '.'));
                rule.angle = Number.isNaN(v) ? 0 : v;
                if (this.onChange) this.onChange();
            });
            card.querySelector('.pr-flipx').addEventListener('change', (e) => {
                rule.flipX = e.target.checked;
                if (this.onChange) this.onChange();
            });
            card.querySelector('.pr-flipy').addEventListener('change', (e) => {
                rule.flipY = e.target.checked;
                if (this.onChange) this.onChange();
            });
            card.querySelector('.pr-gx')?.addEventListener('input', (e) => {
                rule.glowX = parseInt(e.target.value, 10) || 0;
                if (this.onChange) this.onChange();
            });
            card.querySelector('.pr-gy')?.addEventListener('input', (e) => {
                rule.glowY = parseInt(e.target.value, 10) || 0;
                if (this.onChange) this.onChange();
            });
            card.querySelector('.pr-gz')?.addEventListener('input', (e) => {
                rule.glowZ = parseInt(e.target.value, 10) || 0;
                if (this.onChange) this.onChange();
            });

            listEl.appendChild(card);
        });
    }
}
