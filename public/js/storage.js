export const ProjectStorage = {
        async loadTexts() {
        return (await fetch('/api/texts')).json();
    },
    async writeTexts(texts) {
        await fetch('/api/texts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(texts)
        });
    },
    _useLocalSave: false,
    _localSaveKey: 'rogue_runner_player_save_v1',
    setSaveMode(useLocal) {
        this._useLocalSave = Boolean(useLocal);
    },
    async loadSave() {
        if (this._useLocalSave) {
            try {
                const raw = window.localStorage.getItem(this._localSaveKey);
                if (raw) return JSON.parse(raw);
            } catch (_) {}
            return { highScore: 0, coins: 0, runs: 0, hp: 0 };
        }
        return (await fetch('/api/save')).json();
    },
    async writeSave(data) {
        if (this._useLocalSave) {
            try {
                window.localStorage.setItem(this._localSaveKey, JSON.stringify(data));
            } catch (_) {}
            return;
        }
        await fetch('/api/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
    },
    async loadConfig() {
        return (await fetch('/api/config')).json();
    },
    async readDefaultConfig() {
        const res = await fetch('/api/default-config');
        return res.json();
    },
    async writeDefaultConfig(cfg) {
        await fetch('/api/set-default-config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cfg)
        });
    },
    async writeConfig(cfg) {
        await fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cfg)
        });
    },
        async listFonts() {
        return (await fetch('/api/fonts')).json();
    },
    async uploadFont(filename, dataUrl) {
        return (await fetch('/api/upload-font', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename, dataUrl })
        })).json();
    },
    async renameFont(oldName, newName) {
        return (await fetch('/api/rename-font', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ oldName, newName })
        })).json();
    },
    async deleteFont(filename) {
        return (await fetch('/api/delete-font', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename })
        })).json();
    },
    async listAtlases() {
        return (await fetch('/api/atlases')).json();
    },
    async uploadAtlas(filename, dataUrl) {
        return (await fetch('/api/upload-atlas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename, dataUrl })
        })).json();
    },
    async renameAtlas(oldName, newName) {
        return (await fetch('/api/rename-atlas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ oldName, newName })
        })).json();
    },
    async deleteAtlas(filename) {
        return (await fetch('/api/delete-atlas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename })
        })).json();
    }
};
