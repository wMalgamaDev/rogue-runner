export function initDevSubTabs(onSubTabChange) {
    document.querySelectorAll('.subtab-bar').forEach(bar => {
        const buttons = bar.querySelectorAll('.subtab-btn');
        buttons.forEach(btn => {
            btn.addEventListener('click', () => {
                const targetId = btn.dataset.subtab;
                buttons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                const parentPane = bar.closest('.tab-pane');
                if (!parentPane) return;
                parentPane.querySelectorAll('.subtab-pane').forEach(pane => {
                    pane.classList.toggle('hidden', pane.id !== targetId);
                });
                if (onSubTabChange) onSubTabChange(targetId);
            });
        });
    });

    document.querySelectorAll('[data-toggle-viewport]').forEach(btn => {
        btn.addEventListener('click', () => {
            const box = document.getElementById(btn.dataset.toggleViewport);
            if (!box) return;
            const hidden = box.classList.toggle('hidden');
            btn.textContent = hidden ? '👁 ПОКАЗАТЬ 3D' : '🙈 СКРЫТЬ 3D';
            if (!hidden && onSubTabChange) onSubTabChange(btn.dataset.toggleViewport);
        });
    });
}

export function switchToSubTab(subtabId) {
    const btn = document.querySelector(`.subtab-btn[data-subtab="${subtabId}"]`);
    if (btn) btn.click();
}
