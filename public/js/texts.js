import { state } from './state.js';

export const TEXT_GROUPS = [
    {
        section: 'HUD (Верхняя панель)',
        items: {
            hud_score: { label: 'Счёт', default: 'СЧЕТ:' },
            hud_highscore: { label: 'Рекорд', default: 'РЕКОРД:' },
            hud_hp: { label: 'Жизни (HP)', default: 'HP:' },
            hud_coins: { label: 'Монеты', default: 'МОНЕТЫ:' }
        }
    },
    {
        section: 'Главное меню и Game Over',
        items: {
            menu_title: { label: 'Заголовок на старте', default: '2.5D RUNNER' },
            menu_controls_hint: { label: 'Подсказка управления', default: 'Свайпы: Влево / Вправо / Вверх / Вниз' },
            menu_loading: { label: 'Текст загрузки', default: 'ЗАГРУЗКА...' },
            menu_play: { label: 'Кнопка старта', default: 'ИГРАТЬ' },
            menu_shop_btn: { label: 'Кнопка магазина', default: 'МАГАЗИН' },
            gameover_title: { label: 'Заголовок поражения', default: 'ИГРА ОКОНЧЕНА' },
            gameover_stats: { label: 'Статистика поражения', default: 'Счет: {score} | Монеты: {coins} | Забегов: {runs}' },
            gameover_retry: { label: 'Кнопка повтора', default: 'ЕЩЕ РАЗ' }
        }
    },
    {
        section: 'Магазин',
        items: {
            shop_title: { label: 'Заголовок магазина', default: 'МАГАЗИН' },
            shop_coins_label: { label: 'Подпись монет', default: 'Ваши монеты:' },
            shop_hp_label: { label: 'Подпись жизней', default: 'Текущие жизни (HP):' },
            shop_item_hp_desc: { label: 'Описание товара (+1 HP)', default: 'Дополнительная жизнь (+1 HP) — ' },
            shop_item_hp_unit: { label: 'Валюта после цены', default: ' мон.' },
            shop_buy_hp_btn: { label: 'Кнопка покупки HP', default: 'КУПИТЬ +1 HP ({price} МОНЕТ)' },
            shop_max_hp_btn: { label: 'Кнопка при макс. HP', default: 'МАКСИМУМ HP' },
            shop_msg_max: { label: 'Статус: лимит HP', default: 'Достигнут лимит жизней.' },
            shop_msg_no_coins: { label: 'Статус: мало монет', default: 'Не хватает монет (нужно {price}).' },
            shop_msg_hint: { label: 'Статус: подсказка', default: 'Доп. жизнь спасает от столкновения без остановки бега.' },
            shop_msg_bought: { label: 'Статус: куплено', default: 'Куплена +1 жизнь! Сохранено.' },
            shop_back_btn: { label: 'Кнопка закрытия магазина', default: 'НАЗАД' }
        }
    },
    {
        section: 'Пауза',
        items: {
            pause_title: { label: 'Заголовок паузы', default: 'ПАУЗА' },
            pause_resume_btn: { label: 'Кнопка продолжить', default: 'ПРОДОЛЖИТЬ' },
            pause_menu_btn: { label: 'Кнопка выхода в меню', default: 'В МЕНЮ' }
        }
    }
];

export function buildDefaultTexts() {
    const res = {};
    for (const grp of TEXT_GROUPS) {
        for (const [key, meta] of Object.entries(grp.items)) {
            res[key] = meta.default;
        }
    }
    return res;
}

export function ensureFullTexts(raw) {
    return { ...buildDefaultTexts(), ...(raw && typeof raw === 'object' ? raw : {}) };
}

export function t(key, vars = null) {
    const dict = state.texts || buildDefaultTexts();
    let str = dict[key] ?? buildDefaultTexts()[key] ?? key;
    if (vars) {
        for (const [k, v] of Object.entries(vars)) {
            str = str.replaceAll(`{${k}}`, String(v));
        }
    }
    return str;
}

export function applyStaticTexts() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (key) el.textContent = t(key);
    });
}
