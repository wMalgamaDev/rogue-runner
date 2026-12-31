import { state } from './state.js';
import { TEXT_GROUPS, buildDefaultTexts, applyStaticTexts } from './texts.js';
import { ProjectStorage } from './storage.js';

export function buildTextsEditor(containerId, onTextsChange = null) {
    const container = document.getElementById(containerId);
    if (!container) return { refresh: () => {} };

    function render() {
        if (!state.texts) state.texts = buildDefaultTexts();
        container.innerHTML = '';

        for (const grp of TEXT_GROUPS) {
            const title = document.createElement('div');
            title.style.cssText = 'font-size:10px; color:#bdbdbd; font-weight:bold; margin:6px 0 4px; border-bottom:1px solid #282828; padding-bottom:2px;';
            title.textContent = grp.section;
            container.appendChild(title);

            for (const [key, meta] of Object.entries(grp.items)) {
                const field = document.createElement('div');
                field.className = 'field';
                field.style.marginBottom = '5px';

                const lbl = document.createElement('span');
                lbl.textContent = `${meta.label} (${key}):`;

                const inp = document.createElement('input');
                inp.type = 'text';
                inp.value = state.texts[key] ?? meta.default;
                inp.addEventListener('input', () => {
                    state.texts[key] = inp.value;
                    applyStaticTexts();
                    if (onTextsChange) onTextsChange();
                });

                field.appendChild(lbl);
                field.appendChild(inp);
                container.appendChild(field);
            }
        }

        const btnRow = document.createElement('div');
        btnRow.className = 'row';
        btnRow.style.marginTop = '8px';
        btnRow.style.marginBottom = '0';

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'small-btn';
        saveBtn.style.flex = '1';
        saveBtn.textContent = 'СОХРАНИТЬ TEXTS.JSON';
        saveBtn.addEventListener('click', async () => {
            saveBtn.textContent = 'СОХРАНЯЕМ...';
            await ProjectStorage.writeTexts(state.texts);
            saveBtn.textContent = 'TEXTS.JSON СОХРАНЁН!';
            setTimeout(() => { saveBtn.textContent = 'СОХРАНИТЬ TEXTS.JSON'; }, 1400);
        });

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'small-btn danger-btn';
        resetBtn.textContent = 'СБРОС ТЕКСТОВ';
        let armed = false;
        resetBtn.addEventListener('click', async () => {
            if (!armed) {
                armed = true;
                resetBtn.textContent = 'ПОДТВЕРДИТЬ?';
                setTimeout(() => { armed = false; resetBtn.textContent = 'СБРОС ТЕКСТОВ'; }, 2500);
                return;
            }
            armed = false;
            state.texts = buildDefaultTexts();
            await ProjectStorage.writeTexts(state.texts);
            applyStaticTexts();
            if (onTextsChange) onTextsChange();
            render();
        });

        btnRow.appendChild(saveBtn);
        btnRow.appendChild(resetBtn);
        container.appendChild(btnRow);
    }

    render();
    return { refresh: render };
}
