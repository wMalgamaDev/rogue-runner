import { state } from './state.js';
import { SETTINGS_SCHEMA } from './schema.js';
import { mountCustomColorPicker } from './devColorPicker.js';

const schemaColorPickers = new Map();

export function buildSchemaSections(groupName, containerId, onChange = null) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';

    const sections = new Map();
    for (const item of SETTINGS_SCHEMA[groupName]) {
        if (!sections.has(item.section)) sections.set(item.section, []);
        sections.get(item.section).push(item);
    }

    for (const [secTitle, items] of sections.entries()) {
        const secEl = document.createElement('details');
        secEl.className = 'dev-accordion';
        secEl.open = true;
        secEl.innerHTML = `<summary>${secTitle}</summary><div class="grid-2"></div>`;
        const grid = secEl.querySelector('.grid-2');

        for (const item of items) {
            const field = document.createElement('div');
            field.className = 'field';
            const inputId = `cfg_${groupName}_${item.key}`;

            if (item.type === 'checkbox') {
                field.style.justifyContent = 'center';
                field.innerHTML = `<label style="font-size:12px;display:flex;align-items:center;gap:6px;margin-top:12px;">
                    <input type="checkbox" id="${inputId}"> ${item.label}
                </label>`;
            } else if (item.type === 'select') {
                const opts = item.options.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
                field.innerHTML = `<span>${item.label}:</span><select id="${inputId}">${opts}</select>`;
            } else if (item.type === 'color') {
                field.style.gridColumn = 'span 2';
                field.innerHTML = `<span>${item.label}:</span><div id="${inputId}_cp"></div>`;
                const cpHost = field.querySelector(`#${inputId}_cp`);
                const picker = mountCustomColorPicker(cpHost, item.default || '#000000', (hex) => {
                    state.gameConfig[groupName][item.key] = hex;
                    if (onChange) onChange();
                });
                schemaColorPickers.set(inputId, picker);
                grid.appendChild(field);
                continue;
            } else {
                field.innerHTML = `<span>${item.label}:</span><input type="text" inputmode="decimal" id="${inputId}">`;
            }

            grid.appendChild(field);

            const el = field.querySelector('input, select');
            const applyValue = (finalize = false) => {
                let val;
                if (item.type === 'checkbox') val = el.checked;
                else if (item.type === 'color') val = el.value;
                else if (item.type === 'select') val = isNaN(Number(el.value)) ? el.value : Number(el.value);
                else {
                    const raw = String(el.value).trim().replace(',', '.');
                    if (!finalize && (raw === '' || raw === '-' || raw === '.' || raw === '-.')) return;
                    const parsed = parseFloat(raw);
                    val = Number.isNaN(parsed) ? (item.default ?? 0) : parsed;
                    if (finalize) el.value = val;
                }

                state.gameConfig[groupName][item.key] = val;
                if (onChange) onChange();
            };

            el.addEventListener(item.type === 'checkbox' ? 'change' : 'input', () => applyValue(false));
            if (item.type === 'number') {
                el.addEventListener('change', () => applyValue(true));
                el.addEventListener('blur', () => applyValue(true));
            }
        }
        container.appendChild(secEl);
    }
}

export function syncSchemaInputs() {
    for (const [groupName, items] of Object.entries(SETTINGS_SCHEMA)) {
        for (const item of items) {
            const el = document.getElementById(`cfg_${groupName}_${item.key}`);
            if (!el) continue;
            const val = state.gameConfig[groupName][item.key];
            if (item.type === 'color') {
                schemaColorPickers.get(`cfg_${groupName}_${item.key}`)?.setValue(val || item.default || '#000000');
            } else if (item.type === 'checkbox') el.checked = !!val;
            else el.value = val;
        }
    }
    const fpsEl = document.getElementById('cfgFps');
    if (fpsEl) fpsEl.value = state.gameConfig.fps;
    const hbEl = document.getElementById('cfgShowHitboxes');
    if (hbEl) hbEl.checked = !!state.gameConfig.showHitboxes;
}
