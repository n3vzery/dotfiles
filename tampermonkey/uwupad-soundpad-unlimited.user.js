// ==UserScript==
// @name         UwUpad — безлимитное добавление в Soundpad (3 мгновенно, далее очередь по 10 сек)
// @name:ru      UwUpad — безлимитное добавление в Soundpad (3 мгновенно, далее очередь по 10 сек)
// @namespace    uwupad-no-limit
// @version      1.0.0
// @description  Removes the add/download limit on uwupad.me: first 3 actions per day are instant, everything after is queued automatically and goes through every 10 seconds — no countdown modals, no VIP popups.
// @description:ru Убирает лимит добавления звуков на uwupad.me: первые 3 действия в сутки мгновенно, все следующие автоматически ставятся в очередь и добавляются с задержкой 10 секунд — без модалок с таймером и VIP-рекламы.
// @author       Arena
// @match        https://uwupad.me/*
// @match        https://www.uwupad.me/*
// @icon         https://uwupad.me/static/favicons/spring/favicon-96x96.png
// @grant        none
// @run-at       document-start
// ==/UserScript==

/*
 * КАК РАБОТАЕТ ЛИМИТ НА САЙТЕ (для справки):
 * Кнопки "Add to Soundpad" и "Download" вызывают initiateDelayedAction().
 * Для гостей: 3 скачивания в сутки мгновенно (счётчик в localStorage 'uwu_daily_dl_v1'),
 * потом модалка с таймером 8 сек (ещё 3 раза), а затем — модалка 10 сек на каждое
 * скачивание навсегда, с VIP-рекламой. Закрыл модалку — отменилось.
 *
 * ЧТО ДЕЛАЕТ ЭТОТ СКРИПТ:
 * Полностью заменяет initiateDelayedAction() своей логикой:
 *   • первые 3 добавления в сутки — мгновенно (счётчик сбрасывается в полночь);
 *   • ВСЕ следующие — без лимита, автоматически: каждое добавление выполняется
 *     через 10 секунд после клика (если накликали несколько — встают в очередь
 *     и добавляются по одному, минимум 10 сек между ними);
 *   • модалок с таймером и VIP-рекламы больше нет;
 *   • работает и для "Add to Soundpad", и для обычного "Download";
 *   • VIP-пользователей и массовый импорт плейлиста не трогает (как на сайте — мгновенно).
 */

(function () {
    'use strict';

    /* ================== НАСТРОЙКИ ================== */
    const INSTANT_PER_DAY = 3;     // сколько добавлений в сутки — мгновенно
    const QUEUE_DELAY_MS  = 500; // задержка для всех последующих добавлений (мс)
    const COUNTER_KEY     = 'uq_uwupad_instant_used_v1';
    /* ================================================ */

    const state = {
        queue: [],              // [{sound, options, actionCallback, id, enqueuedAt}]
        pendingIds: new Set(),  // защита от двойных кликов по одному звуку
        processing: false,
        lastFireAt: 0
    };

    let flashText = '';
    let flashUntil = 0;

    /* ---------- счётчик мгновенных добавлений (сброс в полночь по местному времени) ---------- */
    function localDayKey() {
        const d = new Date();
        return d.getFullYear() + '-' +
            String(d.getMonth() + 1).padStart(2, '0') + '-' +
            String(d.getDate()).padStart(2, '0');
    }

    function getInstantUsed() {
        try {
            const raw = JSON.parse(localStorage.getItem(COUNTER_KEY) || 'null');
            if (raw && raw.date === localDayKey() && typeof raw.count === 'number') {
                return raw.count;
            }
        } catch (e) {}
        return 0;
    }

    function bumpInstantUsed() {
        const count = getInstantUsed() + 1;
        try {
            localStorage.setItem(COUNTER_KEY, JSON.stringify({ date: localDayKey(), count: count }));
        } catch (e) {}
        return count;
    }

    function flash(text) {
        flashText = text;
        flashUntil = Date.now() + 2200;
        render();
    }

    /* ---------- плавающая плашка статуса (справа внизу) ---------- */
    let pillEl = null;

    function ensurePill() {
        if (pillEl && pillEl.isConnected) return pillEl;
        pillEl = document.createElement('div');
        pillEl.id = 'uq-uwupad-status-pill';
        pillEl.style.cssText = [
            'position:fixed',
            'right:16px',
            'bottom:16px',
            'z-index:2147483647',
            'background:rgba(24,24,27,0.96)',
            'color:#fafafa',
            'border:1px solid rgba(255,255,255,0.14)',
            'border-radius:12px',
            'padding:9px 14px',
            'font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
            'box-shadow:0 8px 24px rgba(0,0,0,0.45)',
            'max-width:300px',
            'pointer-events:none',
            'opacity:0',
            'transition:opacity .25s ease'
        ].join(';');
        (document.body || document.documentElement).appendChild(pillEl);
        return pillEl;
    }

    function nextFireAt() {
        if (!state.queue.length) return 0;
        const head = state.queue[0];
        // каждое добавление ждёт минимум 10 сек с момента клика,
        // и при этом между двумя добавлениями всегда пауза 10 сек
        return Math.max(head.enqueuedAt + QUEUE_DELAY_MS, state.lastFireAt + QUEUE_DELAY_MS);
    }

    function render() {
        const pill = ensurePill();
        let text = '';
        if (Date.now() < flashUntil && flashText) {
            text = flashText;
        } else if (state.queue.length) {
            const secs = Math.max(1, Math.ceil((nextFireAt() - Date.now()) / 1000));
            text = '⏳ В очереди: ' + state.queue.length + ' • следующее через ' + secs + ' с';
        }
        pill.textContent = text;
        pill.style.opacity = text ? '1' : '0';
    }

    setInterval(render, 500);

    /* ---------- очередь добавлений ---------- */
    function pump() {
        if (state.processing) return;
        const job = state.queue[0];
        if (!job) return;

        state.processing = true;
        const wait = Math.max(0, nextFireAt() - Date.now());
        render();

        setTimeout(function () {
            try {
                job.actionCallback(job.sound, job.options);
                state.lastFireAt = Date.now();
            } catch (e) {
                console.error('[UwUpad NoLimit] не удалось добавить звук:', e);
            }
            state.queue.shift();
            state.pendingIds.delete(job.id);
            state.processing = false;
            render();
            pump();
        }, wait);
    }

    /* ---------- подмена функции сайта ---------- */
    function install() {
        const siteFn = window.initiateDelayedAction;
        if (typeof siteFn !== 'function') return false;

        window.initiateDelayedAction = function (sound, titleText, actionCallback, options) {
            options = options || {};

            // Явный skipDelay (массовый импорт плейлиста) — как на сайте, мгновенно
            if (options.skipDelay === true) {
                actionCallback(sound, options);
                return;
            }

            if (typeof actionCallback !== 'function') return;

            // VIP — на сайте без задержек, не мешаем
            const cfg = window.UWUPAD_CFG || {};
            if (cfg.isVip === true) {
                actionCallback(sound, options);
                return;
            }

            // Первые INSTANT_PER_DAY добавлений в сутки — мгновенно
            const used = getInstantUsed();
            if (used < INSTANT_PER_DAY) {
                const nowUsed = bumpInstantUsed();
                flash('⚡ Мгновенно · ' + nowUsed + '/' + INSTANT_PER_DAY);
                actionCallback(sound, options);
                return;
            }

            // Всё последующее — в очередь с задержкой QUEUE_DELAY_MS, без лимита
            const id = (sound && sound.id != null)
                ? 'id' + sound.id
                : 'name:' + String((sound && sound.name) || '') + ':' + Math.random();
            if (state.pendingIds.has(id)) {
                flash('Уже в очереди ⏳');
                return;
            }
            state.pendingIds.add(id);
            state.queue.push({
                sound: sound,
                options: options,
                actionCallback: actionCallback,
                id: id,
                enqueuedAt: Date.now()
            });
            flash('⏳ В очередь: ' + state.queue.length + ' шт.');
            pump();
        };

        // Гасим VIP-«наградения», которые вылезают после скачиваний
        ['maybeShowPostDownloadVipToast', 'maybeShowGuestDiscordOnboardToast', 'maybeShowVipExpiryUpsellToast']
            .forEach(function (name) {
                if (typeof window[name] === 'function') {
                    window[name] = function () {};
                }
            });

        console.info('[UwUpad NoLimit] активен: ' + INSTANT_PER_DAY + ' мгновенно в сутки, далее очередь каждые ' + (QUEUE_DELAY_MS / 1000) + ' с.');
        return true;
    }

    let tries = 0;
    const timer = setInterval(function () {
        tries += 1;
        if (install()) {
            clearInterval(timer);
        } else if (tries > 300) { // ~15 сек — сайт мог обновить свой код
            clearInterval(timer);
            console.warn('[UwUpad NoLimit] не нашёл initiateDelayedAction — возможно, сайт обновился.');
        }
    }, 50);
})();
