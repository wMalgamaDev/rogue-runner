import { state } from './state.js';
import { ProjectStorage } from './storage.js';

export function applyGameFont(filename, scalePct = null) {
    const pct = Number.isFinite(Number(scalePct)) ? Number(scalePct) : (Number(state.gameConfig?.fontScale) || 100);
    const mult = Math.max(0.5, Math.min(1.5, pct / 100));
    document.documentElement.style.setProperty('--font-scale', String(mult));
    let styleEl = document.getElementById('customGameFontStyle');
    if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'customGameFontStyle';
        document.head.appendChild(styleEl);
    }
    const scaleRules = `
        #ui { font-size: calc(13px * ${mult}) !important; }
        #title, #pauseModal h2 { font-size: calc(28px * ${mult}) !important; }
        #stats, #shopModal { font-size: calc(13px * ${mult}) !important; }
        button.primary { font-size: calc(14px * ${mult}) !important; }
        .dev-open-btn { font-size: calc(12px * ${mult}) !important; }
    `;
    if (!filename) {
        styleEl.textContent = scaleRules;
        return Promise.resolve();
    }
    const url = `/fonts/${encodeURIComponent(filename)}?v=${Date.now()}`;
    styleEl.textContent = `
        @font-face {
            font-family: 'CustomGameFont';
            src: url('${url}');
            font-display: block;
        }
        body, html, button, input, select, .dev-open-btn, button.primary, button.small-btn, .tab-btn, .subtab-btn {
            font-family: 'CustomGameFont', monospace !important;
        }
        ${scaleRules}
    `;
    if (document.fonts && typeof document.fonts.load === 'function') {
        const waitFont = Promise.all([
            document.fonts.load("16px 'CustomGameFont'"),
            document.fonts.ready
        ]);
        const timeout = new Promise(resolve => setTimeout(resolve, 1500));
        return Promise.race([waitFont, timeout]).catch(() => {});
    }
    return Promise.resolve();
}

export class FontFileManager {
    constructor() {
        this.fileSelect = document.getElementById('fontFileSelect');
        this.fileInput = document.getElementById('fontInput');
        if (this.fileSelect) this.bindEvents();
    }

    renderSelect() {
        if (!this.fileSelect) return;
        const list = state.fontFilesList || [];
        this.fileSelect.innerHTML = '';
        const defOpt = document.createElement('option');
        defOpt.value = '';
        defOpt.textContent = '-- Стандартный (monospace) --';
        this.fileSelect.appendChild(defOpt);

        list.forEach(f => {
            const opt = document.createElement('option');
            opt.value = f;
            opt.textContent = f;
            this.fileSelect.appendChild(opt);
        });
        this.fileSelect.value = state.gameConfig?.fontFile || '';
        const pct = Number(state.gameConfig?.fontScale) || 100;
        const slider = document.getElementById('fontScaleSlider');
        const lbl = document.getElementById('fontScaleLabel');
        if (slider) slider.value = pct;
        if (lbl) lbl.textContent = pct + '%';
    }

    switchFont(filename) {
        state.gameConfig.fontFile = filename;
        applyGameFont(filename);
    }

    bindEvents() {
        this.fileSelect.addEventListener('change', () => {
            this.switchFont(this.fileSelect.value);
        });
        document.getElementById('fontScaleSlider')?.addEventListener('input', e => {
            const pct = parseInt(e.target.value, 10) || 100;
            state.gameConfig.fontScale = pct;
            const lbl = document.getElementById('fontScaleLabel');
            if (lbl) lbl.textContent = pct + '%';
            applyGameFont(state.gameConfig.fontFile, pct);
        });

        this.fileInput?.addEventListener('change', e => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async () => {
                const res = await ProjectStorage.uploadFont(file.name, reader.result);
                if (res.error) return alert(res.error);
                if (res.filename) {
                    state.fontFilesList = res.files || state.fontFilesList;
                    this.renderSelect();
                    this.fileSelect.value = res.filename;
                    this.switchFont(res.filename);
                }
            };
            reader.readAsDataURL(file);
            e.target.value = '';
        });

        document.getElementById('renameFontBtn')?.addEventListener('click', async () => {
            const oldName = state.gameConfig?.fontFile;
            if (!oldName) return alert('Сначала выберите шрифт.');
            const currentBase = oldName.replace(/\.[^/.]+$/, '');
            const newName = prompt('Новое имя шрифта:', currentBase);
            if (!newName || newName.trim() === currentBase) return;

            const res = await ProjectStorage.renameFont(oldName, newName.trim());
            if (res.error) return alert(res.error);

            state.fontFilesList = res.files || [];
            state.gameConfig.fontFile = res.filename;
            await ProjectStorage.writeConfig(state.gameConfig);
            this.renderSelect();
            this.switchFont(res.filename);
        });

        document.getElementById('deleteFontBtn')?.addEventListener('click', async () => {
            const target = state.gameConfig?.fontFile;
            if (!target || !confirm(`Удалить шрифт "${target}"?`)) return;

            const res = await ProjectStorage.deleteFont(target);
            state.fontFilesList = res.files || [];
            state.gameConfig.fontFile = '';
            await ProjectStorage.writeConfig(state.gameConfig);
            this.renderSelect();
            this.switchFont('');
        });
    }
}
