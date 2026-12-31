import { state } from './state.js';
import { buildDefaultGroup } from './schema.js';
import { ProjectStorage } from './storage.js';

export function normalizeSaveData(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
        highScore: Math.max(0, Math.floor(Number(src.highScore) || 0)),
        coins: Math.max(0, Math.floor(Number(src.coins) || 0)),
        runs: Math.max(0, Math.floor(Number(src.runs) || 0)),
        hp: Math.max(0, Math.floor(Number(src.hp) || 0))
    };
}

export function initShop({ onSaveUpdated }) {
    const shopModal = document.getElementById('shopModal');
    const openBtn = document.getElementById('openShopBtn');
    const closeBtn = document.getElementById('closeShopBtn');
    const buyHpBtn = document.getElementById('buyHpBtn');
    const coinsValEl = document.getElementById('shopCoinsVal');
    const hpValEl = document.getElementById('shopHpVal');
    const priceValEl = document.getElementById('shopHpPriceVal');
    const statusEl = document.getElementById('shopStatusMsg');

    if (!shopModal || !openBtn) return { refreshShop: () => {} };

    function getShopCfg() {
        const phys = state.gameConfig?.physics || buildDefaultGroup('physics');
        const price = Math.max(1, Math.round(Number(phys.lifePrice) || 50));
        const maxLives = Math.max(0, Math.round(Number(phys.maxLives) || 0));
        return { price, maxLives };
    }

    function refreshShop() {
        state.saveData = normalizeSaveData(state.saveData);
        const { price, maxLives } = getShopCfg();
        const coins = state.saveData.coins;
        const hp = state.saveData.hp;
        const reachedMax = maxLives > 0 && hp >= maxLives;

        if (coinsValEl) coinsValEl.textContent = coins;
        if (hpValEl) hpValEl.textContent = maxLives > 0 ? `${hp} / ${maxLives}` : String(hp);
        if (priceValEl) priceValEl.textContent = price;

        if (buyHpBtn) {
            buyHpBtn.disabled = coins < price || reachedMax;
            buyHpBtn.textContent = reachedMax
                ? 'МАКСИМУМ HP'
                : `КУПИТЬ +1 HP (${price} МОНЕТ)`;
        }
        if (statusEl) {
            if (reachedMax) statusEl.textContent = 'Достигнут лимит жизней.';
            else if (coins < price) statusEl.textContent = `Не хватает монет (нужно ${price}).`;
            else statusEl.textContent = 'Доп. жизнь спасает от столкновения без остановки бега.';
        }
    }

    openBtn.addEventListener('click', () => {
        refreshShop();
        shopModal.classList.remove('hidden');
    });

    closeBtn?.addEventListener('click', () => {
        shopModal.classList.add('hidden');
    });

    buyHpBtn?.addEventListener('click', async () => {
        const { price, maxLives } = getShopCfg();
        if (state.saveData.coins < price) return;
        if (maxLives > 0 && state.saveData.hp >= maxLives) return;

        buyHpBtn.disabled = true;
        state.saveData.coins -= price;
        state.saveData.hp += 1;
        await ProjectStorage.writeSave(state.saveData);
        if (onSaveUpdated) onSaveUpdated();
        refreshShop();
        if (statusEl) statusEl.textContent = 'Куплена +1 жизнь! Сохранено.';
    });

    return { refreshShop };
}
