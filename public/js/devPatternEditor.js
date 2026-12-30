import { state } from './state.js';

export class AttackPatternEditor {
    constructor({ onPreviewChange, onJumpToProjectile }) {
        this.onPreviewChange = onPreviewChange;
        this.onJumpToProjectile = onJumpToProjectile;
        this.selectedKey = null;
        this.previewEnemyKey = '';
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

        document.getElementById('createPatternBtn')?.addEventListener('click', () => {
            const nameEl = document.getElementById('newPatternName');
            const label = nameEl.value.trim() || 'Новый паттерн атаки';
            const key = `pattern_${Date.now()}`;
            if (!state.gameConfig.attackPatterns) state.gameConfig.attackPatterns = {};
            const firstProj = Object.keys(state.gameConfig.entities).find(k => state.gameConfig.entities[k].kind === 'projectile') || 'proj_low';
            state.gameConfig.attackPatterns[key] = {
                label,
                enemyKey: '',
                weight: 50,
                steps: [{ delay: 0.25, lane: 0, projectileKey: firstProj }]
            };
            nameEl.value = '';
            this.selectedKey = key;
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
            const firstProj = Object.keys(state.gameConfig.entities).find(k => state.gameConfig.entities[k].kind === 'projectile') || 'proj_low';
            pat.steps.push({ delay: 0.35, lane: 0, projectileKey: firstProj });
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
            this.notifyPreview();
            return;
        }
        if (editorBox) editorBox.style.display = 'block';
        document.getElementById('patLabel').value = pat.label || '';
        document.getElementById('patWeight').value = pat.weight ?? 50;
        document.getElementById('patEnemyKey').value = pat.enemyKey || '';
        this.renderSteps();
        this.notifyPreview();
    }

    renderSteps() {
        const pat = this.getCurrentPattern();
        const container = document.getElementById('patternStepsList');
        if (!pat || !container) return;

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
            row.className = 'frame-item';
            const projOpts = projectiles.map(([k, e]) =>
                `<option value="${k}" ${k === step.projectileKey ? 'selected' : ''}>${e.label || k}</option>`
            ).join('');
            const laneOpts = laneOptions.map(o =>
                `<option value="${o.val}" ${String(step.lane) === o.val ? 'selected' : ''}>${o.label}</option>`
            ).join('');

            row.innerHTML = `
                <div class="frame-top">
                    <span style="font-size:11px;font-weight:bold;">Выстрел #${idx + 1}</span>
                    <div style="display:flex;gap:4px;">
                        <button class="small-btn" data-act="up">↑</button>
                        <button class="small-btn" data-act="down">↓</button>
                        <button class="small-btn danger-btn" data-act="del">✕</button>
                    </div>
                </div>
                <div class="grid-2" style="margin-bottom:4px;">
                    <div class="field"><span>Задержка (сек):</span><input type="text" inputmode="decimal" class="step-delay" value="${step.delay ?? 0}"></div>
                    <div class="field"><span>Полоса:</span><select class="step-lane">${laneOpts}</select></div>
                </div>
                <div class="field"><span>Снаряд (проджектайл):</span><select class="step-proj">${projOpts}</select></div>
            `;

            row.querySelector('[data-act="up"]').addEventListener('click', () => {
                if (idx === 0) return;
                [pat.steps[idx - 1], pat.steps[idx]] = [pat.steps[idx], pat.steps[idx - 1]];
                this.renderSteps();
                this.notifyPreview();
            });
            row.querySelector('[data-act="down"]').addEventListener('click', () => {
                if (idx >= pat.steps.length - 1) return;
                [pat.steps[idx + 1], pat.steps[idx]] = [pat.steps[idx], pat.steps[idx + 1]];
                this.renderSteps();
                this.notifyPreview();
            });
            row.querySelector('[data-act="del"]').addEventListener('click', () => {
                pat.steps.splice(idx, 1);
                this.renderSteps();
                this.notifyPreview();
            });
            row.querySelector('.step-delay').addEventListener('input', (e) => {
                const v = parseFloat(String(e.target.value).replace(',', '.'));
                step.delay = Number.isNaN(v) ? 0 : Math.max(0, v);
                this.notifyPreview();
            });
            row.querySelector('.step-lane').addEventListener('change', (e) => {
                step.lane = e.target.value === 'random' ? 'random' : Number(e.target.value);
                this.notifyPreview();
            });
            row.querySelector('.step-proj').addEventListener('change', (e) => {
                step.projectileKey = e.target.value;
                this.notifyPreview();
            });

            container.appendChild(row);
        });
    }
}
