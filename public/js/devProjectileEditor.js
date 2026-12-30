export class ProjectileTrajectoryEditor {
    constructor({ getEntity, onChange, onRestartPreview }) {
        this.getEntity = getEntity;
        this.onChange = onChange;
        this.onRestartPreview = onRestartPreview;
    }

    init() {
        document.getElementById('addTrajRuleBtn')?.addEventListener('click', () => {
            const ent = this.getEntity();
            if (!ent || ent.kind !== 'projectile') return;
            if (!Array.isArray(ent.trajRules)) ent.trajRules = [];
            const typeSel = document.getElementById('newTrajRuleType');
            const type = typeSel ? typeSel.value : 'tile_shift';
            ent.trajRules.push(this.createRuleTemplate(type));
            this.render();
            if (this.onChange) this.onChange();
        });

        document.getElementById('restartProjSimBtn')?.addEventListener('click', () => {
            if (this.onRestartPreview) this.onRestartPreview();
        });
    }

    createRuleTemplate(type) {
        if (type === 'wave_x') return { type: 'wave_x', ampLanes: 0.75, freq: 1.5 };
        if (type === 'wave_y') return { type: 'wave_y', shape: 'abs_sine', ampY: 90, freq: 1.5 };
        if (type === 'speed_ramp') return { type: 'speed_ramp', accel: 12 };
        return { type: 'tile_shift', everyTiles: 1, mode: 'bounce', dir: 1 };
    }

    render() {
        const ent = this.getEntity();
        const listEl = document.getElementById('trajRulesList');
        if (!listEl) return;
        listEl.innerHTML = '';
        if (!ent || ent.kind !== 'projectile') return;
        if (!Array.isArray(ent.trajRules)) ent.trajRules = [];

        const titles = {
            tile_shift: 'Сдвиг по полосам каждые N тайлов',
            wave_x: 'Волна / змейка по X',
            wave_y: 'Прыжки / волна по высоте Y',
            speed_ramp: 'Ускорение / торможение'
        };

        ent.trajRules.forEach((rule, idx) => {
            const card = document.createElement('div');
            card.className = 'frame-item';
            let fieldsHtml = '';

            if (rule.type === 'tile_shift') {
                fieldsHtml = `
                    <div class="grid-2" style="margin-bottom:4px;">
                        <div class="field"><span>Каждые N тайлов:</span><input type="number" class="tr-every" min="1" max="20" value="${rule.everyTiles ?? 1}"></div>
                        <div class="field"><span>Направление:</span>
                            <select class="tr-dir">
                                <option value="1" ${(rule.dir ?? 1) >= 0 ? 'selected' : ''}>Вправо (+1)</option>
                                <option value="-1" ${(rule.dir ?? 1) < 0 ? 'selected' : ''}>Влево (-1)</option>
                            </select>
                        </div>
                    </div>
                    <div class="field"><span>Поведение у края:</span>
                        <select class="tr-mode">
                            <option value="bounce" ${rule.mode === 'bounce' ? 'selected' : ''}>Отскок от стен (зигзаг)</option>
                            <option value="wrap" ${rule.mode === 'wrap' ? 'selected' : ''}>Телепорт на другой край</option>
                            <option value="homing" ${rule.mode === 'homing' ? 'selected' : ''}>Шаг в сторону игрока</option>
                        </select>
                    </div>`;
            } else if (rule.type === 'wave_x') {
                fieldsHtml = `
                    <div class="grid-2" style="margin-bottom:0;">
                        <div class="field"><span>Амплитуда (полос):</span><input type="text" inputmode="decimal" class="tr-amp-x" value="${rule.ampLanes ?? 0.75}"></div>
                        <div class="field"><span>Частота (Гц):</span><input type="text" inputmode="decimal" class="tr-freq" value="${rule.freq ?? 1.5}"></div>
                    </div>`;
            } else if (rule.type === 'wave_y') {
                fieldsHtml = `
                    <div class="grid-2" style="margin-bottom:4px;">
                        <div class="field"><span>Высота (px):</span><input type="text" inputmode="decimal" class="tr-amp-y" value="${rule.ampY ?? 90}"></div>
                        <div class="field"><span>Частота (Гц):</span><input type="text" inputmode="decimal" class="tr-freq" value="${rule.freq ?? 1.5}"></div>
                    </div>
                    <div class="field"><span>Форма дуги:</span>
                        <select class="tr-shape">
                            <option value="abs_sine" ${rule.shape !== 'sine' ? 'selected' : ''}>Отскок от пола (прыжки)</option>
                            <option value="sine" ${rule.shape === 'sine' ? 'selected' : ''}>Плавное парение вверх-вниз</option>
                        </select>
                    </div>`;
            } else if (rule.type === 'speed_ramp') {
                fieldsHtml = `
                    <div class="field"><span>Ускорение (ед/сек², может быть &lt; 0):</span><input type="text" inputmode="decimal" class="tr-accel" value="${rule.accel ?? 12}"></div>`;
            }

            card.innerHTML = `
                <div class="frame-top">
                    <span style="font-size:11px;font-weight:bold;">#${idx + 1}: ${titles[rule.type] || rule.type}</span>
                    <button class="small-btn danger-btn" data-act="del">✕</button>
                </div>
                ${fieldsHtml}
            `;

            card.querySelector('[data-act="del"]').addEventListener('click', () => {
                ent.trajRules.splice(idx, 1);
                this.render();
                if (this.onChange) this.onChange();
            });

            const bindNum = (cls, prop, minVal = null) => {
                const el = card.querySelector(cls);
                if (!el) return;
                el.addEventListener('input', (e) => {
                    const v = parseFloat(String(e.target.value).replace(',', '.'));
                    if (Number.isNaN(v)) return;
                    rule[prop] = minVal !== null ? Math.max(minVal, v) : v;
                    if (this.onChange) this.onChange();
                });
            };
            const bindSel = (cls, prop, asNum = false) => {
                const el = card.querySelector(cls);
                if (!el) return;
                el.addEventListener('change', (e) => {
                    rule[prop] = asNum ? Number(e.target.value) : e.target.value;
                    if (this.onChange) this.onChange();
                });
            };

            bindNum('.tr-every', 'everyTiles', 1);
            bindSel('.tr-dir', 'dir', true);
            bindSel('.tr-mode', 'mode', false);
            bindNum('.tr-amp-x', 'ampLanes', 0);
            bindNum('.tr-amp-y', 'ampY', 0);
            bindNum('.tr-freq', 'freq', 0.1);
            bindSel('.tr-shape', 'shape', false);
            bindNum('.tr-accel', 'accel', null);

            listEl.appendChild(card);
        });
    }
}
