import { state, loadAtlasImage } from './state.js';
import { ProjectStorage } from './storage.js';

export class AtlasFileManager {
    constructor(onAtlasChanged) {
        this.onAtlasChanged = onAtlasChanged;
        this.fileSelect = document.getElementById('atlasFileSelect');
        this.fileInput = document.getElementById('atlasInput');
        this.bindEvents();
    }

    renderSelect() {
        this.fileSelect.innerHTML = '';
        const emptyOpt = document.createElement('option');
        emptyOpt.value = '';
        emptyOpt.textContent = state.atlasFilesList.length ? '-- Выберите атлас --' : '-- Нет атласов --';
        this.fileSelect.appendChild(emptyOpt);

        state.atlasFilesList.forEach(f => {
            const opt = document.createElement('option');
            opt.value = f;
            opt.textContent = f;
            this.fileSelect.appendChild(opt);
        });
        this.fileSelect.value = state.gameConfig?.atlasFile || '';
    }

    switchAtlas(filename) {
        state.gameConfig.atlasFile = filename;
        loadAtlasImage(filename, () => {
            if (this.onAtlasChanged) this.onAtlasChanged();
        });
    }

    bindEvents() {
        this.fileSelect.addEventListener('change', () => {
            this.switchAtlas(this.fileSelect.value);
        });

        this.fileInput.addEventListener('change', e => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async () => {
                const res = await ProjectStorage.uploadAtlas(file.name, reader.result);
                if (res.filename) {
                    state.atlasFilesList = res.files || state.atlasFilesList;
                    this.renderSelect();
                    this.fileSelect.value = res.filename;
                    this.switchAtlas(res.filename);
                }
            };
            reader.readAsDataURL(file);
            e.target.value = '';
        });

        document.getElementById('renameAtlasBtn').addEventListener('click', async () => {
            const oldName = state.gameConfig.atlasFile;
            if (!oldName) return alert('Сначала выберите атлас.');
            const currentBase = oldName.replace(/\.[^/.]+$/, '');
            const newName = prompt('Новое имя атласа:', currentBase);
            if (!newName || newName.trim() === currentBase) return;

            const res = await ProjectStorage.renameAtlas(oldName, newName.trim());
            if (res.error) return alert(res.error);

            state.atlasFilesList = res.files || [];
            state.gameConfig.atlasFile = res.filename;
            await ProjectStorage.writeConfig(state.gameConfig);
            this.renderSelect();
            this.switchAtlas(res.filename);
        });

        document.getElementById('deleteAtlasBtn').addEventListener('click', async () => {
            const target = state.gameConfig.atlasFile;
            if (!target || !confirm(`Удалить "${target}"?`)) return;

            const res = await ProjectStorage.deleteAtlas(target);
            state.atlasFilesList = res.files || [];
            const nextFile = state.atlasFilesList[0] || '';
            state.gameConfig.atlasFile = nextFile;
            await ProjectStorage.writeConfig(state.gameConfig);
            this.renderSelect();
            this.switchAtlas(nextFile);
        });
    }
}
