import { state } from './state.js';
import { normalizePatternSteps } from './schema.js';
import { PatternTimelineView } from './devPatternTimeline.js';

export class AttackPatternEditor {
    constructor({ onPreviewChange, onJumpToProjectile }) {
        this.onPreviewChange = onPreviewChange;
        this.onJumpToProjectile = onJumpToProjectile;
        this.selectedKey = null;
        this.previewEnemyKey = '';
        this.selectedStepIdx = 0;
        this.timeline = null;
    }

    init() {
        document.getElementById('patternSelect')?.addEventListener('change', (e) => {
            this.selectedKey = e.target.value;
            this.loadForm();
        });

        document.getElementById('previewEnemySelect')?.addEventListener('change', (e) => {
            this.previewEnemyKey = e.target.value;
            this.notifyPreview();
        });

        document.getElementById('restartPatternSimBtn')?.addEventListener('click', () => {
            this.notifyPreview();
        });

        const stepsList = document.getElementById('patternStepsList');
        if (stepsList && !document.getElementById('patternTimelineHost')) {
            const host = document.createElement('div');
            host.id = 'patternTimelineHost';
            stepsList.parentElement.insertBefore(host, stepsList);
            this.timeline = new PatternTimelineView({
                container: host,
                onSelect: (idx) => { this.selectedStepIdx = idx; this.renderSteps(); },
                onChange: (idx, finalize) => {
                    this.selectedStepIdx = idx;
                    if (finalize) {
                        const pat = this.getCurrentPattern();
                        const target = pat?.steps?.[idx];
                        if (pat && target) {
                            pat.steps.sort((a, b) => (a.time || 0) - (b.time || 0));
                            this.selectedStepIdx = Math.max(0, pat.steps.indexOf(target));
                            if (this.timeline) this.timeline.selectedIndex = this.selectedStepIdx;
                        }
                    }
                    this.renderSteps();
                    this.notifyPreview();
                },
                onAddAt: (time, lane) => {
                    const pat = this.getCurrentPattern();
                    if (!pat) return;
                    const firstProj = Object.keys(state.gameConfig.entities).find(k => state.gameConfig.entities[k].kind === 'projectile') || 'proj_low';
                    const newStep = { time, lane, projectileKey: firstProj };
                    pat.steps.push(newStep);
                    pat.steps.sort((a, b) => (a.time || 0) - (b.time || 0));
                    this.selectedStepIdx = Math.max(0, pat.steps.indexOf(newStep));
                    if (this.timeline) this.timeline.selectedIndex = this.selectedStepIdx;
                    this.renderSteps();
                    this.notifyPreview();
                }
            });
        }
        document.getElementById('createPatternBtn')?.addEventListener('click', () => {
            const nameEl = document.getElementById('newPatternName');
            const label = nameEl.value.trim() || 'Новый паттерн атаки';
            const key = `pattern_${Date.now()}`;
            if (!state.gameConfig.attackPatterns) state.gameConfig.attackPatterns = {};
            const firstProj = Object.keys(state.gameConfig.entities).find(k => state.gameConfig.entities[k].kind === 'projectile') || 'proj_low';
            state.gameConfig.attackPatterns[key] = {
                label, enemyKey: '', weight: 50, nextDelay: 0,
                steps: [{ time: 0.0, lane: 0, projectileKey: firstProj }]
            };
            nameEl.value = '';
            this.selectedKey = key;
            this.selectedStepIdx = 0;
            this.refresh();
        });

        document.getElementById('deletePatternBtn')?.addEventListener('click', () => {
            if (!this.selectedKey || !state.gameConfig.attackPatterns) return;
            delete state.gameConfig.attackPatterns[this.selectedKey];
            this.selectedKey = null;
            this.refresh();
        });

        document.getElementById('patLabel')?.addEventListener('input', (e) => {
            const pat = this.getCurrentPattern();
            if (!pat) return;
            pat.label = e.target.value;
            const opt = document.querySelector(`#patternSelect option[value="${this.selectedKey}"]`);
            if (opt) opt.textContent = pat.label || this.selectedKey;
        });

        document.getElementById('patWeight')?.addEventListener('input', (e) => {
            const pat = this.getCurrentPattern();
            if (!pat) return;
            pat.weight = Math.max(0, parseInt(e.target.value, 10) || 0);
        });

        document.getElementById('patNextDelay')?.addEventListener('input', (e) => {
            const pat = this.getCurrentPattern();
            if (!pat) return;
            const v = parseFloat(String(e.target.value).replace(',', '.'));
            pat.nextDelay = Number.isNaN(v) ? 0 : Math.max(0, v);
            this.notifyPreview();
        });

        document.getElementById('patEnemyKey')?.addEventListener('change', (e) => {
            const pat = this.getCurrentPattern();
            if (!pat) return;
            pat.enemyKey = e.target.value;
            if (pat.enemyKey) {
                this.previewEnemyKey = pat.enemyKey;
                const prevSel = document.getElementById('previewEnemySelect');
                if (prevSel) prevSel.value = pat.enemyKey;
            }
            this.notifyPreview();
        });

        document.getElementById('addPatternStepBtn')?.addEventListener('click', () => {
            const pat = this.getCurrentPattern();
            if (!pat) return;
            normalizePatternSteps(pat);
            const firstProj = Object.keys(state.gameConfig.entities).find(k => state.gameConfig.entities[k].kind === 'projectile') || 'proj_low';
            const lastTime = pat.steps.length > 0 ? Math.max(...pat.steps.map(s => Number(s.time) || 0)) : -0.35;
            const nextTime = Math.round(Math.max(0, lastTime + 0.35) * 100) / 100;
            pat.steps.push({ time: nextTime, lane: 0, projectileKey: firstProj });
            this.selectedStepIdx = pat.steps.length - 1;
            if (this.timeline) this.timeline.selectedIndex = this.selectedStepIdx;
            this.renderSteps();
            this.notifyPreview();
        });

        document.getElementById('quickNewProjectileBtn')?.addEventListener('click', () => {
            if (this.onJumpToProjectile) this.onJumpToProjectile();
        });
    }

    getCurrentPattern() {
        return state.gameConfig?.attackPatterns?.[this.selectedKey] || null;
    }

    notifyPreview() {
        if (this.onPreviewChange) {
            this.onPreviewChange(this.selectedKey, this.previewEnemyKey);
        }
    }

    refresh() {
        const cfg = state.gameConfig;
        if (!cfg) return;
        if (!cfg.attackPatterns) cfg.attackPatterns = {};

        const enemies = Object.entries(cfg.entities).filter(([, e]) => e.kind === 'enemy');
        const prevEnemySel = document.getElementById('previewEnemySelect');
        const patEnemySel = document.getElementById('patEnemyKey');

        if (prevEnemySel) {
            prevEnemySel.innerHTML = enemies.map(([k, e]) => `<option value="${k}">${e.label || k}</option>`).join('');
            if (!this.previewEnemyKey || !cfg.entities[this.previewEnemyKey]) {
                this.previewEnemyKey = enemies[0]?.[0] || '';
            }
            prevEnemySel.value = this.previewEnemyKey;
        }

        if (patEnemySel) {
            patEnemySel.innerHTML = `<option value="">Любой враг</option>` +
                enemies.map(([k, e]) => `<option value="${k}">${e.label || k}</option>`).join('');
        }

        const patSel = document.getElementById('patternSelect');
        const keys = Object.keys(cfg.attackPatterns);
        if (patSel) {
            patSel.innerHTML = keys.map(k => `<option value="${k}">${cfg.attackPatterns[k].label || k}</option>`).join('');
            if (!this.selectedKey || !cfg.attackPatterns[this.selectedKey]) {
                this.selectedKey = keys[0] || null;
            }
            if (this.selectedKey) patSel.value = this.selectedKey;
        }

        this.loadForm();
    }

    loadForm() {
        const pat = this.getCurrentPattern();
        const editorBox = document.getElementById('patternEditorFields');
        if (!pat) {
            if (editorBox) editorBox.style.display = 'none';
            if (this.timeline) this.timeline.render(null);
            this.notifyPreview();
            return;
        }
        normalizePatternSteps(pat);
        if (this.selectedStepIdx >= pat.steps.length) this.selectedStepIdx = Math.max(0, pat.steps.length - 1);
        if (this.timeline) this.timeline.selectedIndex = this.selectedStepIdx;
        if (editorBox) editorBox.style.display = 'block';
        document.getElementById('patLabel').value = pat.label || '';
        document.getElementById('patWeight').value = pat.weight ?? 50;
        document.getElementById('patEnemyKey').value = pat.enemyKey || '';
        const ndEl = document.getElementById('patNextDelay');
        if (ndEl) ndEl.value = pat.nextDelay ?? 0;
        this.renderSteps();
        this.notifyPreview();
    }

    renderSteps() {
        const pat = this.getCurrentPattern();
        const container = document.getElementById('patternStepsList');
        if (!pat || !container) return;
        normalizePatternSteps(pat);
        if (this.timeline) {
            this.timeline.selectedIndex = this.selectedStepIdx;
            this.timeline.render(pat);
        }

        const projectiles = Object.entries(state.gameConfig.entities).filter(([, e]) => e.kind === 'projectile');
        const laneOptions = [
            { val: 'random', label: 'Случайная полоса' },
            { val: '-2', label: 'Крайняя левая (-2)' },
            { val: '-1', label: 'Левая (-1)' },
            { val: '0', label: 'Центр (0)' },
            { val: '1', label: 'Правая (+1)' },
            { val: '2', label: 'Крайняя правая (+2)' }
        ];

        container.innerHTML = '';
        pat.steps.forEach((step, idx) => {
            const row = document.createElement('div');
            row.className = 'frame-item' + (idx === this.selectedStepIdx ? ' active-frame' : '');
            const projOpts = projectiles.map(([k, e]) =>
                `<option value="${k}" ${k === step.projectileKey ? 'selected' : ''}>${e.label || k}</option>`
            ).join('');
            const laneOpts = laneOptions.map(o =>
                `<option value="${o.val}" ${String(step.lane) === o.val ? 'selected' : ''}>${o.label}</option>`
            ).join('');
            const speedVal = Number.isFinite(Number(step.speed)) && Number(step.speed) > 0 ? step.speed : '';

            row.innerHTML = `
                <div class="frame-top">
                    <span style="font-size:11px;font-weight:bold;">Кейфрейм #${idx + 1} • ${(Number(step.time) || 0).toFixed(2)}с</span>
                    <div style="display:flex;gap:4px;">
                        <button class="small-btn" data-act="tdec" title="-0.05с">-0.05</button>
                        <button class="small-btn" data-act="tinc" title="+0.05с">+0.05</button>
                        <button class="small-btn danger-btn" data-act="del">✕</button>
                    </div>
                </div>
                <div class="grid-2" style="margin-bottom:4px;">
                    <div class="field"><span>Время (сек):</span><input type="text" inputmode="decimal" class="step-time" value="${step.time ?? 0}"></div>
                    <div class="field"><span>Полоса:</span><select class="step-lane">${laneOpts}</select></div>
                </div>
                <div class="grid-2">
                    <div class="field"><span>Снаряд:</span><select class="step-proj">${projOpts}</select></div>
                    <div class="field"><span>Скорость пули:</span><input type="text" inputmode="decimal" class="step-speed" placeholder="От врага" value="${speedVal}"></div>
                </div>
            `;

            row.addEventListener('click', (e) => {
                if (e.target.closest('button, input, select')) return;
                this.selectedStepIdx = idx;
                this.renderSteps();
            });
            const applyTime = (newTime) => {
                step.time = Math.max(0, Math.round(newTime * 1000) / 1000);
                pat.steps.sort((a, b) => (a.time || 0) - (b.time || 0));
                this.selectedStepIdx = Math.max(0, pat.steps.indexOf(step));
                this.renderSteps();
                this.notifyPreview();
            };
            row.querySelector('[data-act="tdec"]').addEventListener('click', () => applyTime((Number(step.time) || 0) - 0.05));
            row.querySelector('[data-act="tinc"]').addEventListener('click', () => applyTime((Number(step.time) || 0) + 0.05));
            row.querySelector('[data-act="del"]').addEventListener('click', () => {
                pat.steps.splice(idx, 1);
                this.selectedStepIdx = Math.max(0, Math.min(this.selectedStepIdx, pat.steps.length - 1));
                this.renderSteps();
                this.notifyPreview();
            });
            const timeInput = row.querySelector('.step-time');
            timeInput.addEventListener('input', (e) => {
                const v = parseFloat(String(e.target.value).replace(',', '.'));
                step.time = Number.isNaN(v) ? 0 : Math.max(0, v);
                if (this.timeline) this.timeline.render(pat);
                this.notifyPreview();
            });
            timeInput.addEventListener('change', () => applyTime(Number(step.time) || 0));
            row.querySelector('.step-lane').addEventListener('change', (e) => {
                step.lane = e.target.value === 'random' ? 'random' : Number(e.target.value);
                if (this.timeline) this.timeline.render(pat);
                this.notifyPreview();
            });
            row.querySelector('.step-proj').addEventListener('change', (e) => {
                step.projectileKey = e.target.value;
                if (this.timeline) this.timeline.render(pat);
                this.notifyPreview();
            });
            row.querySelector('.step-speed').addEventListener('input', (e) => {
                const raw = String(e.target.value).trim().replace(',', '.');
                if (!raw) delete step.speed;
                else {
                    const v = parseFloat(raw);
                    if (!Number.isNaN(v) && v > 0) step.speed = v;
                    else delete step.speed;
                }
                this.notifyPreview();
            });

            container.appendChild(row);
        });
    }
}
