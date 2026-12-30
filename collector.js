/* ============================================================================
   Drive2 Mutuals — collector.js v0.44beta (SCRIPT_BUILD = 44)
   Код сборщика (бейдж выбора режима, списки, глубокий анализ, дамп отладки,
   передача отчёта в PWA через URL-хэш #d=...).

   Файл НЕ запускается сам по себе: закладка-загрузчик (в index.html) подгружает
   его тегом <script> на странице Drive2 и вызывает window.__d2StartCollector().

   Автообновление: закладка при каждом запуске качает свежий collector.js с
   сайта PWA (cache-bust ?t=Date.now(); сервис-воркер такие запросы не кэширует).
   Повторное нажатие на закладку, когда код уже на странице, — просто вызывает
   window.__d2StartCollector() без повторного объявления переменных.

   Требует window.__d2AppUrl (адрес PWA для прямой ссылки #d=) и
   window.LZString (lz-string.js 1.5.0, загружается закладкой рядом с этим файлом).
   ============================================================================ */

window.__d2CollectorVersion = '0.44beta';
const SCRIPT_VERSION = '0.44beta';
const SCRIPT_BUILD = 44;

window.__d2StartCollector = async () => {
  if (window.__d2MutualsRunning) { alert('Сбор уже запущен в этой вкладке — дождись его завершения.'); return; }
  window.__d2MutualsRunning = true;
  const APP_URL = window.__d2AppUrl || '';
  if (!/^https?:/.test(APP_URL)) { window.__d2MutualsRunning = false; alert('Закладка не получила адрес приложения. Пересоздай закладку с сайта PWA.'); return; }
  const origTitle = document.title;
  const badge = document.createElement('div');
  badge.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483000;background:#171a21;color:#e8ecf3;border:1px solid #262b35;border-radius:10px;padding:10px 14px;font:13px/1.4 monospace;max-width:340px;box-shadow:0 4px 16px rgba(0,0,0,.5);white-space:pre-wrap';
  document.body.appendChild(badge);
  const badgeTxt = document.createElement('div');
  badge.appendChild(badgeTxt);
  const badgeBtns = document.createElement('div');
  badge.appendChild(badgeBtns);
  let phaseTag = 'v' + SCRIPT_VERSION;
  const say = t => { const p = phaseTag ? phaseTag + ' ' : ''; badgeTxt.textContent = p + t; document.title = p + t; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;left:-9999px;top:0;width:1024px;height:768px;opacity:0;pointer-events:none;border:0';
  document.body.appendChild(fr);
  let released = false;
  const handleBeforeUnload = e => { e.preventDefault(); e.returnValue = 'Сбор данных ещё не завершён — точно закрыть вкладку?'; };
  const release = () => {
    if (released) return;
    released = true;
    window.removeEventListener('beforeunload', handleBeforeUnload);
    window.__d2MutualsRunning = false;
  };
  const debugLog = [];
  const LOG_START = Date.now();
  const logDebug = (step, details) => { try { debugLog.push({ t: Math.round((Date.now() - LOG_START) / 100) / 10, step: String(step || ''), details: details === undefined ? null : details }); } catch (e) {} };
  const dumpCtx = { nick: '', mode: '', includeFormer: false, result: null };
  const downloadDump = () => {
    try {
      const dump = { app: 'drive2-mutuals-debug', v: SCRIPT_VERSION + ' (build ' + SCRIPT_BUILD + ')', generated: new Date().toISOString(), ua: navigator.userAgent, href: location.href, mode: dumpCtx.mode, includeFormer: dumpCtx.includeFormer, profile: dumpCtx.nick, log: debugLog, payload: dumpCtx.result };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(dump, null, 1)], { type: 'application/json' }));
      a.download = 'd2-debug-' + (dumpCtx.nick || 'unknown') + '-' + new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19) + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) { console.error('[D2 Debug] dump failed', e); }
  };
  const addDumpBtn = () => {
    const db = document.createElement('button');
    db.textContent = '🐞 Дамп отладки';
    db.style.cssText = 'margin-top:8px;font:12px monospace;padding:6px 14px;display:block;width:100%';
    db.onclick = downloadDump;
    badgeBtns.appendChild(db);
  };

  try {
    const nick = (location.pathname.match(/^\/users\/([^\/?#]+)/) || [])[1];
    if (!nick) throw new Error('Открой страницу СВОЕГО профиля: drive2.ru/users/НИК/');
    logDebug('start', { v: SCRIPT_VERSION, build: SCRIPT_BUILD, ua: navigator.userAgent, href: location.href, nick: nick });
    const PROGRESS_KEY = 'd2_mutuals_progress_' + nick.toLowerCase();
    let INCLUDE_FORMER = false;
    let INCLUDE_BLOG = false;
    /* Ссылка на кэш глубокой проверки в памяти (используется сбросом кэша ниже) */
    let deepCacheRef = null;
    const DEEP_MODE = await new Promise(resolve => {
      const pickTitle = document.createElement('div');
      pickTitle.textContent = 'Что собрать?';
      pickTitle.style.cssText = 'font:13px system-ui;font-weight:700;margin-bottom:2px';
      badgeTxt.appendChild(pickTitle);
      const fastBtn = document.createElement('button');
      fastBtn.textContent = '⚡ Быстрый сбор';
      fastBtn.style.cssText = 'margin-top:8px;font:13px system-ui;padding:8px 12px;display:block;width:100%;background:#4da3ff;color:#08243f;border:0;border-radius:8px;font-weight:700;cursor:pointer';
      const fastDesc = document.createElement('div');
      fastDesc.textContent = 'Только проверка взаимных подписок — ~30–60 сек.';
      fastDesc.style.cssText = 'font:11px monospace;color:#8b93a3;margin-top:3px';
      const deepBtn = document.createElement('button');
      deepBtn.textContent = '🔍 Глубокий анализ';
      deepBtn.style.cssText = 'margin-top:8px;font:13px system-ui;padding:8px 12px;display:block;width:100%;background:#1c2130;color:#e8ecf3;border:1px solid #262b35;border-radius:8px;font-weight:600;cursor:pointer';
      const deepDesc = document.createElement('div');
      deepDesc.textContent = 'Взаимность + поиск «мёртвых душ»: кто давно не заходил на сайт, продал авто или забросил БЖ. До 300 новых машин за проход, кэш 14 дней.';
      deepDesc.style.cssText = 'font:11px monospace;color:#8b93a3;margin-top:3px';
      /* Кнопка сброса кэша глубокого анализа (показывается только если есть записи) */
      const deepCacheCount = (() => { try { return Object.keys(JSON.parse(localStorage.getItem('d2_deep_cache') || '{}')).length; } catch (e) { return 0; } })();
      let clrBtn = null;
      if (deepCacheCount > 0) {
        clrBtn = document.createElement('button');
        clrBtn.textContent = '🗑️ Сбросить кэш (' + deepCacheCount + ')';
        clrBtn.style.cssText = 'margin-top:8px;font:12px system-ui;padding:6px 10px;display:block;width:100%;background:transparent;color:#8b93a3;border:1px solid #262b35;border-radius:8px;cursor:pointer';
        clrBtn.onclick = () => {
          if (!confirm('Очистить кэш глубокой проверки (' + deepCacheCount + ' записей)? Следующий глубокий анализ начнётся с нуля.')) return;
          /* Обнуляем кэш и в памяти (deepCacheRef = {} — иначе ранее загруженный объект перезаписался бы обратно в localStorage при saveDeep),
             удаляем localStorage-ключ и все незавершённые прогресс-ключи (sessionStorage + localStorage) */
          deepCacheRef = {};
          try { localStorage.removeItem('d2_deep_cache'); } catch (e) {}
          let purged = 0;
          [sessionStorage, localStorage].forEach(st => { try { Object.keys(st).filter(k => k.indexOf('d2_mutuals_progress_') === 0).forEach(k => { st.removeItem(k); purged++; }); } catch (e) {} });
          clrBtn.textContent = '🗑️ Сбросить кэш (0)';
          logDebug('deep_cache_reset', { removed: deepCacheCount, purgedProgress: purged });
        };
      }
      const cdEl = document.createElement('div');
      cdEl.textContent = 'Автозапуск быстрого сбора через 20 сек...';
      cdEl.style.cssText = 'font:11px monospace;color:#8b93a3;margin-top:8px';
      const formerBox = document.createElement('input');
      formerBox.type = 'checkbox';
      formerBox.style.cssText = 'width:15px;height:15px;margin:0;accent-color:#4da3ff;cursor:pointer';
      const formerLbl = document.createElement('label');
      formerLbl.style.cssText = 'display:flex;align-items:center;gap:7px;margin-top:10px;font:12px system-ui;color:#c8d0dc;cursor:pointer;user-select:none';
      formerLbl.appendChild(formerBox);
      const formerTxt = document.createElement('span');
      formerTxt.textContent = 'Учитывать бывшие машины';
      formerLbl.appendChild(formerTxt);
      const blogBox = document.createElement('input');
      blogBox.type = 'checkbox';
      blogBox.style.cssText = 'width:15px;height:15px;margin:0;accent-color:#4da3ff;cursor:pointer';
      const blogLbl = document.createElement('label');
      blogLbl.style.cssText = 'display:flex;align-items:center;gap:7px;margin-top:6px;font:12px system-ui;color:#c8d0dc;cursor:pointer;user-select:none';
      blogLbl.appendChild(blogBox);
      const blogTxt = document.createElement('span');
      blogTxt.textContent = 'Учитывать личный блог (подписки профиля)';
      blogLbl.appendChild(blogTxt);
      badgeBtns.appendChild(fastBtn); badgeBtns.appendChild(fastDesc); badgeBtns.appendChild(deepBtn); badgeBtns.appendChild(deepDesc); if (clrBtn) badgeBtns.appendChild(clrBtn); badgeBtns.appendChild(formerLbl); badgeBtns.appendChild(blogLbl); badgeBtns.appendChild(cdEl);
      let left = 20, timer = null, done = false;
      const pick = deep => {
        if (done) return;
        done = true;
        if (timer) clearInterval(timer);
        INCLUDE_FORMER = !!(formerBox && formerBox.checked);
        INCLUDE_BLOG = !!(blogBox && blogBox.checked);
        fastBtn.remove(); fastDesc.remove(); deepBtn.remove(); deepDesc.remove(); formerLbl.remove(); blogLbl.remove(); cdEl.remove();
        if (clrBtn) clrBtn.remove();
        resolve(deep);
      };
      fastBtn.onclick = () => pick(false);
      deepBtn.onclick = () => pick(true);
      timer = setInterval(() => { left--; if (left <= 0) pick(false); else cdEl.textContent = 'Автозапуск быстрого сбора через ' + left + ' сек...'; }, 1000);
    });
    dumpCtx.nick = nick;
    dumpCtx.mode = DEEP_MODE ? 'deep' : 'normal';
    dumpCtx.includeFormer = !!INCLUDE_FORMER;
    dumpCtx.includeBlog = !!INCLUDE_BLOG;
    logDebug('mode', { mode: dumpCtx.mode, includeFormer: dumpCtx.includeFormer, includeBlog: dumpCtx.includeBlog });
    window.addEventListener('beforeunload', handleBeforeUnload);
    if (DEEP_MODE) {
      phaseTag = '[Этап 1/2: Сбор списков]';
      say('🔍 Глубокий анализ. Собираю списки — прямую ссылку на отчёт дам в конце.');
    } else {
      say('⚡ Быстрый сбор запущен — прогресс показываю здесь. Прямую ссылку на отчёт дам в конце.');
    }
    /* ===== Прогресс-бар (шаг 5%) ===== */
    const pbWrap = document.createElement('div');
    pbWrap.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:12px';
    const pbTrack = document.createElement('div');
    pbTrack.style.cssText = 'flex:1;height:8px;background:rgba(255,255,255,.09);border-radius:999px;overflow:hidden';
    const pbFill = document.createElement('div');
    pbFill.style.cssText = 'height:100%;width:0%;background:linear-gradient(90deg,#fbbf24,#f59e0b);border-radius:999px;transition:width .4s ease';
    pbTrack.appendChild(pbFill);
    const pbTxt = document.createElement('span');
    pbTxt.style.cssText = 'font:11px monospace;color:#8b93a3;min-width:36px;text-align:right;flex-shrink:0';
    pbTxt.textContent = '0%';
    pbWrap.appendChild(pbTrack); pbWrap.appendChild(pbTxt);
    badgeBtns.appendChild(pbWrap);
    /* Строка оценки оставшегося времени под полоской прогресса */
    const etlEl = document.createElement('div');
    etlEl.style.cssText = 'font:11px monospace;color:#8b93a3;margin-top:5px;font-variant-numeric:tabular-nums';
    etlEl.textContent = 'Осталось примерно: ~30–60 сек';
    badgeBtns.appendChild(etlEl);
    const fmtRemain = sec => {
      sec = Math.max(0, Math.round(sec));
      if (sec >= 60) { let m = Math.floor(sec / 60); let s = Math.round((sec % 60) / 10) * 10; if (s >= 60) { m++; s = 0; } return '~' + m + ' мин' + (s ? ' ' + s + ' сек' : ''); }
      return '~' + Math.max(5, Math.round(sec / 5) * 5) + ' сек';
    };
    const setEtl = t => { if (etlEl) etlEl.textContent = t || ''; };
    let deepStartTs = 0;
    let lastPct = -1;
    const setPct = raw => { const p = Math.max(0, Math.min(100, Math.round(raw / 5) * 5)); if (p === lastPct) return; lastPct = p; pbFill.style.width = p + '%'; pbTxt.textContent = p + '%'; };
    /* ===== Статус визита (Онлайн / Был/Была … назад) — единые утилиты (v0.16beta) ===== */
    const MON = { 'января': 0, 'февраля': 1, 'марта': 2, 'апреля': 3, 'мая': 4, 'июня': 5, 'июля': 6, 'августа': 7, 'сентября': 8, 'октября': 9, 'ноября': 10, 'декабря': 11 };
    /* Возвращает число месяцев с последнего визита по категориям: 0 — сегодня/вчера/дни/недели, 1 — больше месяца, ≥2 — 2 месяца и более, 12+ — годы */
    const relToMonths = s => {
      s = String(s || '').toLowerCase().trim();
      if (!s) return null;
      if (/онлайн/.test(s)) return 0;
      if (/сегодня|вчера|только что/.test(s)) return 0;
      const m = s.match(/(\d+)\s*(секунд|секунды|сек|минут|минуты|мин|часов|часа|час|дней|дня|день|недель|недели|неделю|месяцев|месяца|месяц|годов|года|год|лет)/);
      if (m) {
        const n = parseInt(m[1], 10), u = m[2];
        if (/сек|минут|мин|час/.test(u)) return 0;
        if (/дн|день|дня|дней/.test(u)) return 0;
        if (/недел/.test(u)) return 0;
        if (/месяц/.test(u)) return n >= 1 ? n : null;
        return n * 12;
      }
      if (/больше месяца|более месяца/.test(s)) return 1;
      if (/полгода/.test(s)) return 6;
      if (/более года|больше года|года? назад|лет назад/.test(s)) return 12;
      const a = s.match(/(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)(?:\s+(\d{4}))?/);
      if (a) {
        const now = new Date();
        const y = a[3] ? parseInt(a[3], 10) : now.getFullYear();
        let d = new Date(y, MON[a[2]], parseInt(a[1], 10));
        if (!a[3] && d > now) d = new Date(y - 1, MON[a[2]], parseInt(a[1], 10));
        const days = (now - d) / (24 * 3600 * 1000);
        if (days <= 30) return 0;
        if (days <= 60) return 1;
        return Math.max(2, Math.round(days / 30.44));
      }
      return null;
    };
    /* Выжимает из текста карточки/профиля строку статуса («Была 2 месяца назад», «Был на сайте больше месяца назад», «Онлайн»).
       Учитывает оба рода: Был[аи]? (была, был). Возвращает '' если надёжного статуса нет. */
    /* «Был водителем» / «был владельцем» — записи из истории авто в профиле, а не статус визита: игнорируем */
    const ROLE_RE = /был[аи]?\s+(?:водителем|владельцем)/i;
    /* Строгая валидация статуса визита (0.26beta, по дампу): в «О себе» часто встречается «были»
       (напр. «были на концерте группы...», «были в плюсе»), поэтому фраза после «Был/Была/Были»
       принимается только если она заканчивается на «назад», содержит дату (число + месяц)
       или равна «Онлайн/сегодня/вчера». Всё остальное — не статус визита */
    /* v0.44beta: visitBodyOk переписана — \b в JS не работает на кириллице (\w — только латиница),
       из-за чего даже эталонное «Был 6 минут назад» отсекалось. Теперь проверяем допустимое тело статуса:
       «онлайн/сегодня/вчера» целиком, единица времени перед «назад» или конкретная дата;
       фразы с предлогом в начале («на концерте…», «в плюсе…», «водителем…») статусом не считаются */
    const visitBodyOk = s => {
      const v = String(s || '').trim();
      if (!v) return false;
      if (/^(?:онлайн|сегодня|вчера)\.?$/i.test(v)) return true;
      if (/^(?:на|в|во|с|со|за|к|до|при)\s/i.test(v)) return false;
      if (/^(?:больше|более)\s+(?:месяца|года)(?:\s+назад)?$/i.test(v)) return true;
      if (/^(?:полгода|год назад|лет назад)$/i.test(v)) return true;
      if (/(?:секунд|минут|час(?:а|ов)?|дн(?:я|ей|ем)?|день|недел[а-яё]*|месяц(?:а|ев)?|год(?:а)?|лет)\s+назад$/i.test(v)) return true;
      return /\d{1,2}\s+(?:январ|феврал|март|апрел|июн|июл|август|сентябр|октябр|ноябр|декабр)/i.test(v);
    };
    const visitInfo = txt => {
      /* v0.44beta: сначала нормализация пробелов/переносов — в дампе v0.43 статус окружён десятками \n
         и пробелов («b00merpasha … Фрязино, Московская область \n\t\n Был 6 минут назад»), старые
         [^.,\n]-матчи с якорями и жадным хвостом не брали такой текст. Границы слов — через
         (?:^|[^\p{L}\p{N}]) и (?![а-яёА-ЯЁ-]), потому что \b на кириллице не работает */
      const norm = String(txt || '').replace(/\s+/g, ' ').trim();
      if (!norm) return '';
      if (/(?:^|[^\p{L}\p{N}])онлайн(?![а-яёА-ЯЁ-])/iu.test(norm)) return 'Онлайн';
      /* «Был … назад» — лениво до «назад», чтобы «Подписан на» и хвосты не прилипали;
         «сегодня/вчера», «больше/более месяца|года», «полгода/год назад/лет назад» — отдельные ветки */
      const mFull = norm.match(/(?:Был|Была) на сайте\s+([^.,]{1,60}?)(?:\s+назад|[.,]|$)/i);
      const mShort = mFull ? null : (norm.match(/(Был[аи]?\s+[^.,]{1,60}?\s+назад)(?![а-яёА-ЯЁ-])/i)
        || norm.match(/(Был[аи]?\s+(?:сегодня|вчера))(?![а-яёА-ЯЁ-])/i)
        || norm.match(/(Был[аи]?\s+(?:больше|более)\s+(?:месяца|года))(?![а-яёА-ЯЁ-])/i)
        || norm.match(/(Был[аи]?\s+(?:полгода|год назад|лет назад))(?![а-яёА-ЯЁ-])/i));
      const rawStr = (mFull ? mFull[0] : (mShort ? mShort[0] : '')).replace(/\s+/g, ' ').trim();
      if (!rawStr || ROLE_RE.test(rawStr)) return '';
      /* «Был(и) в плюсе» — статистика плюсов в профиле Drive2, а не статус визита: игнорируем */
      if (/был[аи]?\s+в плюсе/i.test(rawStr)) return '';
      const body = rawStr.replace(/^Был[аи]?(?:\s+на сайте)?\s+/i, '').trim();
      if (!visitBodyOk(body)) return '';
      if (relToMonths(mFull ? mFull[1] : body) == null) return '';
      return rawStr;
    };
    const parseHtmlDoc = (html, mode) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const more = doc.querySelector('[data-action="subscribe.more"]');
      return { items: collectIn(doc, mode || 'users'), more: more ? { type: more.getAttribute('data-type'), id: more.getAttribute('data-id'), key: more.getAttribute('data-key') } : null };
    };
    const loadFrame = url => new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error('iframe не загрузился (таймаут)')), 20000);
      fr.onload = () => { clearTimeout(to); res(); };
      fr.src = url;
    });
    const namesIn = doc => [...doc.querySelectorAll('.subs-user .c-username')];
    const carCardsIn = doc => [...doc.querySelectorAll('.c-car-card-sa')];
    const countIn = (doc, mode) => mode === 'cars' ? carCardsIn(doc).length : namesIn(doc).length;
    const collectIn = (doc, mode) => {
      if (mode === 'cars') {
        const m = new Map();
        carCardsIn(doc).forEach(card => {
          const ua = card.querySelector('a.u-link-area');
          const tt = card.querySelector('.c-car-card-sa__caption .c-car-title');
          const oa = card.querySelector('.c-car-card-sa__owner a.c-username');
          if (!ua || !oa) return;
          const u = ua.getAttribute('href') || '';
          const former = /бывш/i.test(card.textContent || '') ? ' | former' : '';
          const ownWrap = oa.closest('.c-car-card-sa__owner') || oa.parentElement;
          const vi = visitInfo(ownWrap ? (ownWrap.textContent || '') : (card.textContent || ''));
          if (!m.has(u.toLowerCase())) m.set(u.toLowerCase(), (oa.textContent || '').trim().replace(/\|/g, '/') + ' | ' + (oa.getAttribute('href') || '') + ' | ' + (tt ? tt.textContent.trim().replace(/\|/g, '/') : '') + ' | ' + u + former + (vi ? ' | ' + vi : ''));
        });
        return [...m.values()];
      }
      const m = new Map();
      namesIn(doc).forEach(a => {
        const h = a.getAttribute('href');
        if (!h || m.has(h)) return;
        const wrap = a.closest('.subs-user') || a.parentElement;
        const vi = visitInfo(wrap ? (wrap.textContent || '') : '');
        /* Каноничный порядок полей: имя | URL | визит. | в имени заменяем на / — иначе разделитель сломает строку */
        m.set(h, (a.textContent || '').trim().replace(/\|/g, '/') + ' | ' + h + (vi ? ' | ' + vi : ''));
      });
      return [...m.values()];
    };
    async function listViaFrame(url, label, mode) {
      await loadFrame(url);
      const doc = fr.contentDocument;
      if (!doc) throw new Error('iframe недоступен');
      if (!countIn(doc, mode) && !doc.querySelector('[data-action="subscribe.more"]')) throw new Error('список в iframe не читается');
      let prev = countIn(doc, mode), same = 0;
      for (let i = 0; i < 150; i++) {
        const b = doc.querySelector('[data-action="subscribe.more"]');
        if (!b) break;
        b.click();
        await wait(1000);
        const n = countIn(doc, mode);
        say(label + ': ' + n + '...');
        if (n <= prev) { same++; if (same >= 2) break; } else { same = 0; prev = n; }
      }
      return collectIn(doc, mode);
    }
    async function listViaFetch(url, label, mode) {
      const r = await fetch(url, { credentials: 'same-origin' });
      if (!r.ok) { logDebug('list_http', { label: label, url: url, status: r.status }); throw new Error('HTTP ' + r.status); }
      const firstHtml = await r.text();
      let page = parseHtmlDoc(firstHtml, mode);
      const all = page.items.slice();
      if (!all.length) logDebug('list_empty', { label: label, url: url, maybeLogin: /войти|sign in|log ?in/i.test(firstHtml.slice(0, 5000)), fragment: (firstHtml || '').slice(0, 1500) });
      let guard = 0, stuck = 0;
      while (page.more && all.length < 5000 && guard++ < 80) {
        say(label + ': догрузка ' + (all.length + 1) + ' (fetch)...');
        let added = 0, nextMore = null;
        try {
          const fd = new URLSearchParams({ type: page.more.type, id: page.more.id, key: page.more.key, after: String(all.length) });
          const csrf = (window.d2Env && window.d2Env.formContext) ? Object.values(window.d2Env.formContext)[0] : '';
          const rr = await fetch('/subscribe/more', { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf, 'X-Requested-With': 'XMLHttpRequest' }, body: fd });
          if (!rr.ok) logDebug('more_http', { status: rr.status });
          if (rr.ok) {
            let htmlPart = await rr.text();
            const t = htmlPart.trim();
            if (t[0] === '{' || t[0] === '[') {
              htmlPart = '';
              const walk = v => { if (htmlPart) return; if (typeof v === 'string') { if (v.indexOf('c-username') >= 0) htmlPart = v; } else if (v && typeof v === 'object') { for (const k in v) walk(v[k]); } };
              walk(JSON.parse(t));
            }
            if (htmlPart) {
              const next = parseHtmlDoc(htmlPart, mode);
              const known = new Set(all.map(x => x.split(' | ')[mode === 'cars' ? 3 : 1]));
              next.items.forEach(it => { const h = it.split(' | ')[mode === 'cars' ? 3 : 1]; if (!known.has(h)) { all.push(it); added++; } });
              nextMore = next.more;
            }
          }
        } catch (e) {}
        if (!added) { stuck++; if (stuck >= 2) break; } else stuck = 0;
        page.more = nextMore || page.more;
        if (!nextMore) break;
        await wait(1000);
      }
      return all;
    }
    async function getList(url, label, mode) {
      const t0 = Date.now();
      try {
        const r = await listViaFrame(url, label, mode);
        logDebug('list', { label: label, url: url, via: 'iframe', count: r.length, ms: Date.now() - t0 });
        return r;
      } catch (e1) {
        say(label + ': iframe не сработал (' + e1.message + '), пробую fetch...');
        logDebug('iframe_fail', { label: label, url: url, message: e1.message, stack: e1.stack });
        try {
          const r2 = await listViaFetch(url, label, mode);
          logDebug('list', { label: label, url: url, via: 'fetch', count: r2.length, ms: Date.now() - t0 });
          return r2;
        } catch (e2) {
          logDebug('list_fail', { label: label, url: url, message: e2.message, stack: e2.stack });
          throw e2;
        }
      }
    }
    const saveProgress = obj => { try { sessionStorage.setItem(PROGRESS_KEY, JSON.stringify(obj)); } catch (e) {} };
    const readProgress = () => {
      try {
        const raw = sessionStorage.getItem(PROGRESS_KEY);
        if (!raw) return null;
        const p = JSON.parse(raw);
        if (!p || Date.now() - (p.t || 0) > 30 * 60 * 1000) return null;
        if (!(p.following || p.followers || p.carFollow || (p.cars && p.cars.length))) return null;
        return p;
      } catch (e) { return null; }
    };
    let progress = readProgress();
    if (progress) {
      const part = [];
      if (progress.following) part.push('подписок на людей ' + progress.following.length);
      if (progress.followers) part.push('подписчиков ' + progress.followers.length);
      if (progress.carFollow) part.push('подписок на машины ' + progress.carFollow.length);
      if (progress.cars) part.push('машин с подписчиками ' + progress.cars.length + (progress.carLinks ? ' из ' + progress.carLinks.length : ''));
      const keep = confirm('Незавершённый сбор от ' + new Date(progress.t).toLocaleTimeString() + ' (' + part.join(', ') + ').\nПродолжить с недособранного этапа? «Отмена» — начать заново.');
      if (!keep) progress = null;
    }
    if (progress) logDebug('progress_resume', { from: progress.t });
    let following = progress && progress.following ? progress.following : null;
    let followers = progress && progress.followers ? progress.followers : null;
    let carFollow = progress && progress.carFollow ? progress.carFollow : null;
    let carLinks = progress && progress.carLinks ? progress.carLinks : null;
    const carsDone = progress && progress.cars ? progress.cars : [];
    say('Профиль: ' + nick);
    const snapshot = () => saveProgress({ t: Date.now(), following: following, followers: followers, carFollow: carFollow, carLinks: carLinks, cars: carsDone });
    if (INCLUDE_BLOG) {
      if (!following) { following = await getList('/users/' + nick + '/following', 'Подписки на людей'); snapshot(); setPct(DEEP_MODE ? 8 : 15); setEtl('Осталось примерно: ~20–45 сек'); }
      if (!followers) { await wait(600); followers = await getList('/users/' + nick + '/followers', 'Подписчики'); snapshot(); setPct(DEEP_MODE ? 17 : 30); setEtl('Осталось примерно: ~12–25 сек'); }
    } else {
      /* Чекбокс «Учитывать личный блог» снят: /following и /followers не открываем — экономим время и вес отчёта */
      following = [];
      followers = [];
      say('Личный блог пропущен (по настройке) — собираю только машины.');
      logDebug('blog_skipped', {});
    }
    if (!carFollow) { await wait(600); carFollow = await getList('/users/' + nick + '/carsfollowing', 'Подписки на машины', 'cars'); snapshot(); setPct(DEEP_MODE ? 22 : 65); setEtl('Осталось примерно: ~5–15 сек'); }
    snapshot();
    say('Ищу машины в профиле...');
    if (!carLinks) {
      const pr = await fetch('/users/' + nick + '/', { credentials: 'same-origin' });
      const pdoc = new DOMParser().parseFromString(await pr.text(), 'text/html');
      const seen = new Set();
      carLinks = [];
      pdoc.querySelectorAll('a[href^="/r/"]').forEach(a => {
        const h = (a.getAttribute('href') || '').replace(/\/+$/, '');
        const idm = h.match(/\/(\d{6,})\/?$/);
        if (!idm || seen.has(idm[1])) return;
        seen.add(idm[1]);
        const former = a.getAttribute('data-ym-target') === 'user2oldcar' || !!(a.closest && a.closest('[id="formercars"]'));
        carLinks.push({ url: h, name: (a.getAttribute('title') || a.textContent || '').trim() || h, former: !!former });
      });
      snapshot();
      logDebug('garage', { total: carLinks.length, former: carLinks.filter(c => c.former).length });
    }
    if (!INCLUDE_FORMER) {
      const formKey = c => String(c.url || '').toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '');
      const formerSet = new Set(carLinks.filter(c => c.former).map(formKey));
      if (formerSet.size) {
        const beforeN = carLinks.length;
        carLinks = carLinks.filter(c => !formerSet.has(formKey(c)));
        const beforeCars = carsDone.length;
        for (let j = carsDone.length - 1; j >= 0; j--) { if (formerSet.has(formKey(carsDone[j]))) carsDone.splice(j, 1); }
        say('Бывшие машины пропущены: ' + (beforeN - carLinks.length) + ' — их подписчики не собираются' + (beforeCars - carsDone.length ? ', списки из прошлых проходов сняты: ' + (beforeCars - carsDone.length) : '') + '.');
        logDebug('garage_filtered', { used: carLinks.length, skippedFormer: beforeN - carLinks.length, removedCarResults: beforeCars - carsDone.length });
      }
    }
    const result = { app: 'drive2-mutuals', v: 1, generated: new Date().toISOString(), profile: nick, following: following, followers: followers, carFollowing: carFollow, cars: carsDone, deepMode: !!DEEP_MODE, includeFormer: !!INCLUDE_FORMER, includeBlog: !!INCLUDE_BLOG, deepCacheHits: 0, scriptVersion: SCRIPT_VERSION };
    dumpCtx.result = result;
    for (const c of carLinks.slice(carsDone.length)) {
      await wait(600);
      try {
        const list = await getList(c.url + '/followers/', 'Машина: ' + c.name);
        logDebug('car_followers', { url: c.url, count: list.length });
        if (list.length) carsDone.push({ url: c.url, name: c.name, nicks: list });
        else logDebug('car_empty', { url: c.url, name: c.name });
        snapshot();
        setPct(DEEP_MODE ? (22 + 3 * carsDone.length / Math.max(1, carLinks.length)) : (65 + 30 * carsDone.length / Math.max(1, carLinks.length)));
        const remCars = Math.max(0, carLinks.length - carsDone.length);
        setEtl(remCars ? 'Осталось примерно: ~' + Math.max(5, remCars * 5) + '–' + Math.max(10, remCars * 10) + ' сек' : 'Осталось примерно: —');
      } catch (e) { logDebug('car_error', { url: c.url, message: e.message, stack: e.stack }); say('Пропуск ' + c.url + ': ' + e.message); }
    }
    result.cars = carsDone;
    logDebug('summary', { cars: carsDone.length, following: (following || []).length, followers: (followers || []).length, carFollow: (carFollow || []).length });
    result.deep = {};
    if (DEEP_MODE) {
      const DEEP_KEY = 'd2_deep_cache';
      const DEEP_TTL = 14 * 24 * 3600 * 1000;
      /* Перечитываем кэш из localStorage при запуске Этапа 2: после «🗑️ Сбросить кэш» (deepCacheRef = {})
         счётчик гарантированно начнётся с «В кэше: 0» — и ни сохранённый в памяти объект, ни старый localStorage его не вернут */
      let deepCache = {};
      try { deepCache = deepCacheRef !== null ? deepCacheRef : JSON.parse(localStorage.getItem(DEEP_KEY) || '{}'); } catch (e) { deepCache = {}; }
      deepCacheRef = deepCache;
      const saveDeep = () => { try { localStorage.setItem(DEEP_KEY, JSON.stringify(deepCache)); } catch (e) { console.warn('[D2 Deep] сохранение кэша не удалось:', e); } };
      /* v0.34beta: старые записи кэша с isFormer=true перепроверяются — раньше флаг ставился по упоминанию
         «бывшая машина» в теле страницы машины (блок «Бывшие машины» в гараже владельца) и часто был ложным */
      let purgedFormer = 0;
      Object.keys(deepCache).forEach(k => {
        if (k.indexOf('u:') === 0) return;
        if (deepCache[k] && deepCache[k].isFormer) { delete deepCache[k]; purgedFormer++; }
      });
      if (purgedFormer) { saveDeep(); logDebug('deep_former_purge', { purged: purgedFormer }); }
      const keyOfUrl = u => String(u || '').toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '');
      const NEW_LIMIT = 300; /* v0.38beta: 300 за проход — с v0.36beta все данные берутся с одной страницы машины, нагрузка вдвое ниже */
      let newCount = 0, limitReached = false, cacheHits = 0;
      result.deepLimit = NEW_LIMIT;
      result.remainingDeepCount = 0;
      result.deepNewChecked = 0;
      const mutualSet = new Set();
      const visOf = l => { const pp = String(l || '').split(' | '); let vk = '', raw = ''; for (let i = 1; i < pp.length; i++) { const fd = pp[i].trim(); if (!fd) continue; if (!vk && /^\/users\//i.test(fd)) vk = fd; else if (!raw && /^(?:Был|Была|Онлайн)\b/i.test(fd)) raw = fd; } return { vk: vk, raw: raw }; };
      (followers || []).forEach(l => mutualSet.add(keyOfUrl(visOf(l).vk || l)));
      (carsDone || []).forEach(c => (c.nicks || []).forEach(l => mutualSet.add(keyOfUrl(visOf(l).vk || l))));
      /* Статусы визитов, собранные прямо из списков (following/followers/carsfollowing),
         чтобы не тратить запрос профиля в deep-режиме. URL ищем в любом поле (в 0.16beta визит стоял вторым),
         визит — первое визитное не-URL поле после имени. */
      const knownVisit = new Map();
      (carFollow || []).forEach(l => { const v = visOf(l); if (v.vk && v.raw && !knownVisit.has(keyOfUrl(v.vk))) knownVisit.set(keyOfUrl(v.vk), v.raw); });
      (following || []).concat(followers || []).forEach(l => { const v = visOf(l); if (v.vk && v.raw && !knownVisit.has(keyOfUrl(v.vk))) knownVisit.set(keyOfUrl(v.vk), v.raw); });
      const order = carFollow.map((line, i) => {
        return { i, mutual: mutualSet.has(keyOfUrl(visOf(line).vk || '')) };
      }).sort((a, b) => (a.mutual ? 1 : 0) - (b.mutual ? 1 : 0));
      /* v0.37beta: разграничение кодов ответа, чтобы исключить бесконечные повторы:
         404/410 — страница удалена на Drive2: постоянный ответ, повторы запрещены (исключение с флагом deleted);
         429 — пауза 15–30 сек и максимум 2 повтора, потом пропуск;
         5xx и сетевые ошибки — максимум 2 повторные попытки с паузой 3–5 сек, потом пропуск */
      const deepFetch = async url => {
        let netErr = null;
        for (let attempt = 0; attempt <= 2; attempt++) {
          if (stopFlag) throw new Error('stopped');
          await wait(attempt === 0 ? 1400 + Math.floor(Math.random() * 800) : 3000 + Math.floor(Math.random() * 2000));
          try {
            const r = await fetch(url, { credentials: 'same-origin' });
            if (r.status === 404 || r.status === 410) {
              logDebug('deep_http_404', { url: url, status: r.status });
              const e = new Error('DELETED ' + r.status); e.deleted = true; e.status = r.status; throw e;
            }
            if (r.status === 429) { logDebug('deep_http', { url: url, status: 429 }); say('⏳ Сервер просит паузу — подожду 15–30 секунд...'); await wait(15000 + Math.floor(Math.random() * 15000)); continue; }
            if (!r.ok) { logDebug('deep_http', { url: url, status: r.status }); const e = new Error('HTTP ' + r.status); e.http = true; e.status = r.status; throw e; }
            return await r.text();
          } catch (e) {
            if (stopFlag) throw new Error('stopped');
            if (e && e.deleted) throw e;
            netErr = e;
            if (attempt >= 2) break;
            say('⚠ Ошибка сети — пауза пару секунд, потом повторю (' + (attempt + 1) + '/2)...');
          }
        }
        if (netErr) throw netErr;
        throw new Error('не удалось загрузить');
      };
      let stopFlag = false;
      const stopBtn = document.createElement('button');
      stopBtn.textContent = '⏹ Остановить и открыть отчёт';
      stopBtn.style.cssText = 'margin-top:8px;font:13px monospace;padding:6px 12px;display:block;background:#ff6b6b;color:#fff;border:0;border-radius:8px;cursor:pointer';
      stopBtn.onclick = () => { stopFlag = true; say('Останавливаю глубокий анализ — готовлю отчёт из собранного...'); };
      badgeBtns.appendChild(stopBtn);
      phaseTag = '[Этап 2/2: Глубокий анализ]';
      deepStartTs = Date.now();
      setEtl('Оценка времени: вычисляем темп...');
      const isFresh = cd => cd && Date.now() - (cd.checkedAt || 0) <= DEEP_TTL;
      /* v0.41beta: «проверено» — любые сетевые проверки текущего батча: новые машины + перепроверки
         неполных визитов из кэша. Лимит NEW_LIMIT и прогресс считаются от них — без «заморозки на 0/300».
         incompleteUpper — верхняя оценка перепроверок: машина свежа в кэше, но визит профиля неизвестен */
      let preCached = 0, incompleteUpper = 0;
      order.forEach(it => {
        const u = keyOfUrl((carFollow[it.i].split(' | ').find(p => /^\/r\//i.test(p.trim())) || '').trim());
        if (!isFresh(deepCache[u])) return;
        preCached++;
        const ownKey0 = keyOfUrl(visOf(carFollow[it.i]).vk || '');
        const od0 = deepCache['u:' + ownKey0];
        if (!((od0 && od0.visitMonthsAgo != null) || knownVisit.get(ownKey0))) incompleteUpper++;
      });
      say('Проверяю ' + order.length + ' подписок на машины (не-взаимные — первыми). В кэше: ' + preCached + ' · Новых к проверке: ' + (order.length - preCached) + ' · Возможных перепроверок визитов: ' + incompleteUpper + ' (лимит ' + NEW_LIMIT + ').');
      logDebug('deep_start', { listCount: order.length, cached: preCached, incompleteUpper: incompleteUpper, cacheSize: Object.keys(deepCache).length });
      const batchLimit = Math.max(1, Math.min(NEW_LIMIT, (order.length - preCached) + incompleteUpper));
      let checked = 0, cachedCount = 0, netCount = 0;
      for (const it of order) {
        if (stopFlag) break;
        if (netCount >= NEW_LIMIT) { limitReached = true; break; }
        const parts = carFollow[it.i].split(' | ');
        const carUrl = keyOfUrl((parts.find(p => /^\/r\//i.test(p.trim())) || '').trim());
        const ownKey = keyOfUrl(visOf(carFollow[it.i]).vk);
        if (!carUrl || !ownKey) continue;
        const fromCard = parts.some(p => p.trim() === 'former');
        if (!result.deep[ownKey]) result.deep[ownKey] = { checkedAt: 0, visitMonthsAgo: null, cars: {} };
        const rec = result.deep[ownKey];
        let carVisit = null;
        if (rec.cars[carUrl] === undefined) {
          let cd = deepCache[carUrl];
          const fresh = isFresh(cd);
          if (fresh) { cacheHits++; cachedCount++; }
          if (!fresh) {
            try {
              const html = await deepFetch('https://www.drive2.ru' + carUrl);
              netCount++; /* v0.41beta: сетевая проверка машины — в лимит и прогресс */
              const doc = new DOMParser().parseFromString(html, 'text/html');
              /* v0.40beta: скрипты/стили (Яндекс.Метрика и пр.) вырезаются до текстового поиска —
                 иначе window.dataLayer попадает в txt и в fragment дампа, а визит не находится */
              doc.querySelectorAll('script, style, noscript').forEach(el => el.remove());
              /* v0.41beta: верхняя навигация/шапка сайта вырезается — иначе меню могло дать ложный визит,
                 а при фолбэках исказить счётчики; основной контент — main / .l-page */
              doc.querySelectorAll('header, nav, .c-top-nav, .l-header, .c-menu').forEach(el => el.remove());
              const mainCar = doc.body ? (doc.body.querySelector('main, .l-page') || null) : null;
              const scopeCar = mainCar || doc.body;
              const txt = scopeCar ? scopeCar.textContent : '';
              /* v0.34beta: isFormer строго по заголовку описания на самой странице машины:
                 «Про мою бывшую» — продана; «Про мою машину» — актуальная. Слова «бывш» в теле
                 страницы (блок «Бывшие машины» в гараже владельца и пр.) больше не дают ложных срабатываний */
              const heads = [...doc.querySelectorAll('h1,h2,h3')].map(h => (h.textContent || '').trim()).join('\n');
              const hasFormerHead = /про\s+мою\s+бывшую/i.test(heads);
              const hasActualHead = /про\s+мою\s+машину/i.test(heads);
              if (!hasFormerHead && !hasActualHead) logDebug('deep_head_missing', { url: carUrl, heads: heads.slice(0, 300) });
              const former = hasFormerHead ? true : (hasActualHead ? false : /(бывшая\s*машина|машина\s*продана)/i.test(txt));
              /* v0.36beta: postsCount — из 3-го кружка счётчиков под фото («N запись/записи/записей», рядом с «драйв» и «читают») */
              let postsCount = null;
              for (const el of doc.querySelectorAll('div,span,a,b,p,small')) {
                const m = (el.textContent || '').trim().match(/^(\d+)\s*запис(?:ь|и|ей)$/i);
                if (m) { postsCount = parseInt(m[1], 10); break; }
              }
              if (postsCount == null) {
                /* фолбэк: прежний способ по тексту страницы */
                const bj = txt.match(/Бортжурнал\s*(\d+)/);
                const bjSeen = txt.indexOf('Бортжурнал') >= 0;
                postsCount = bj ? parseInt(bj[1], 10) : (doc.querySelectorAll('article').length || (bjSeen ? 0 : null));
              }
              /* v0.40beta: визит владельца — из блока автора машины: сначала ближайший .c-user-card/.x-box, затем подъём по родителям
                 до 6 уровней; стоп — контейнер > 1200 симв. или содержит заголовок «Про мою машину/бывшую»
                 (там статус слился с текстом БЖ, и его нельзя считать). Фолбэк — запрос /users/ ниже */
              carVisit = null;
              const ownLinks = [...(scopeCar || doc).querySelectorAll('a[href*="/users/"]')].filter(a => keyOfUrl(a.getAttribute('href') || '') === ownKey);
              for (const a of ownLinks) {
                if (carVisit) break;
                const startNodes = [];
                const card = a.closest('.c-user-card, .x-box');
                if (card) startNodes.push(card);
                let p = a;
                for (let lvl = 0; lvl < 6 && p; lvl++) { p = p.parentElement; if (p && startNodes.indexOf(p) < 0) startNodes.push(p); }
                for (const node of startNodes) {
                  const tc = node.textContent || '';
                  if (/про\s+мою\s+(бывшую|машину)/i.test(tc)) break;
                  if (tc.length > 1200) break;
                  carVisit = visitInfo(tc) || null;
                  if (carVisit) break;
                }
              }
              if (!hasFormerHead && !hasActualHead && postsCount == null) logDebug('deep_empty_parse', { url: carUrl, fragment: (txt || '').slice(0, 1500) });
              console.log('[D2 Deep]', carUrl, { isFormer: former, postsCount: postsCount, visitFromCar: carVisit });
              cd = { checkedAt: Date.now(), isFormer: former, postsCount: postsCount };
              deepCache[carUrl] = cd;
              saveDeep();
              newCount++;
            } catch (e) {
              if (stopFlag) break;
              if (e && e.deleted) {
                /* v0.37beta: машина удалена (404/410) — фиксируем в кэше как проверенную и больше никогда не качаем */
                cd = { checkedAt: Date.now(), isFormer: true, postsCount: 0, deleted: true };
                deepCache[carUrl] = cd;
                saveDeep();
                newCount++;
                result.deletedCount = (result.deletedCount || 0) + 1;
                say('🚫 Машина удалена (' + e.status + ') — помечена в отчёте, пропуск.');
              } else {
                logDebug('deep_skip', { url: carUrl, error: String(e && e.message || e) });
                cd = null;
              }
            }
          }
          rec.cars[carUrl] = cd ? { isFormer: !!cd.isFormer || fromCard, postsCount: cd.postsCount } : { isFormer: fromCard, postsCount: null };
        }
        if (stopFlag) break;
        if (rec.visitMonthsAgo === null) {
          let od = deepCache['u:' + ownKey];
          /* v0.40beta: запись без визита (visitMonthsAgo === null и visitRaw нет — «сломанные» из v0.39beta)
             считается неполной и перепроверяется через 1 час вместо 14 дней */
          const odIncomplete = od && od.visitMonthsAgo == null && !od.visitRaw;
          const freshOd = od && Date.now() - (od.checkedAt || 0) <= (odIncomplete ? 3600000 : DEEP_TTL);
          if (freshOd) { cacheHits++; }
          else if (knownVisit.get(ownKey)) {
            /* Статус уже собран из списков — запрос профиля не нужен */
            od = { checkedAt: Date.now(), visitMonthsAgo: relToMonths(knownVisit.get(ownKey)), visitRaw: knownVisit.get(ownKey) };
            deepCache['u:' + ownKey] = od;
            saveDeep();
            cacheHits++;
            logDebug('deep_visit_from_list', { url: ownKey, raw: od.visitRaw });
          } else if (carVisit) {
            /* v0.36beta: визит считан из блока автора на странице машины — отдельный запрос на /users/ не нужен */
            od = { checkedAt: Date.now(), visitMonthsAgo: relToMonths(carVisit), visitRaw: carVisit };
            deepCache['u:' + ownKey] = od;
            saveDeep();
            cacheHits++;
            logDebug('deep_visit_from_car', { url: ownKey, raw: od.visitRaw });
          } else {
            try {
              const html2 = await deepFetch('https://www.drive2.ru' + ownKey);
              netCount++; /* v0.41beta: перепроверка визита из кэша — полноценная сетевая проверка */
              const doc2 = new DOMParser().parseFromString(html2, 'text/html');
              /* v0.40beta: скрипты/стили вырезаются — дамп v0.39 показывал window.dataLayer в начале fragment */
              doc2.querySelectorAll('script, style, noscript').forEach(el => el.remove());
              doc2.querySelectorAll('header, nav, .c-top-nav, .l-header, .c-menu').forEach(el => el.remove());
              const main2 = doc2.body ? (doc2.body.querySelector('main, .l-page') || null) : null;
              const scope2 = main2 || doc2.body;
              const txt2 = scope2 ? scope2.innerText : '';
              /* v0.43beta: ранней обрезки больше нет — блок автора («Ник → город → Был … назад → Подписан на …»)
                 стоит на глубине 2500–8000 символов, и slice(0, 2500/5000) резал текст прямо перед «Был … назад».
                 Статус ищем по всему очищенному тексту до 15000 символов: сначала точный матч «ник → … → Был …»
                 (окно 80 симв.), затем общий поиск; комментарии/лента отрезаются по первому «Подписан на».
                 Ложные «Был водителем/владельцем», «были в плюсе», «были на концерте» отсекают ROLE_RE/visitBodyOk */
              const headerEl2 = scope2 ? (scope2.querySelector('.c-user-header, .u-header') || null) : null;
              const fullHead2 = (headerEl2 ? (headerEl2.textContent || '') + ' \n ' : '') + (txt2 || '').slice(0, 15000);
              /* Ник владельца из ownKey — не nick просматриваемого профиля (в deep-цикле они разные) */
              const ownNick = ownKey.replace(/^\/users\//i, '').replace(/\/+$/, '');
              const nickEsc = ownNick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              const vmNickRaw = nickEsc ? fullHead2.match(new RegExp(nickEsc + '[^\\n]{0,80}?(Был[аи]?\\s+[^.,\\n]{1,40})', 'i')) : null;
              const vmNick = vmNickRaw && !ROLE_RE.test(vmNickRaw[0]) && !/был[аи]?\s+в плюсе/i.test(vmNickRaw[0]) && visitBodyOk(vmNickRaw[1]) ? vmNickRaw : null;
              /* Комментарии/лента — ниже блока автора («Подписан на …»): отрезаем, чтобы «были … назад» из
                 обсуждений не считались визитом. Сам визит стоит перед этой фразой и остаётся */
              const cutIdx = fullHead2.search(/Подписан на(?![а-яёА-ЯЁ])/i);
              const head2 = cutIdx > 0 ? fullHead2.slice(0, cutIdx) : fullHead2;
              const isOn = /онлайн/i.test(head2);
              const vmFull = head2.match(/(?:Был|Была) на сайте\s+([^.,\n]{1,40})/i);
              const vmShortRaw = vmFull ? null : head2.match(/Был[аи]?\s+([^.,\n]{1,40})/i);
              /* «был водителем/владельцем» — история авто, «был(и) в плюсе» — статистика плюсов: не статус визита.
                 Приоритет: точный матч по нику → общий короткий матч */
              const vmShort = vmNick ? vmNick[1] : (vmShortRaw && !ROLE_RE.test(vmShortRaw[0]) && !/был[аи]?\s+в плюсе/i.test(vmShortRaw[0]) && visitBodyOk(vmShortRaw[1]) ? vmShortRaw[0] : null);
              const vmRaw = isOn ? 'Онлайн' : (vmFull ? vmFull[0].replace(/\s+/g, ' ').trim() : (vmShort ? vmShort.replace(/\s+/g, ' ').trim() : ''));
              const od2 = { checkedAt: Date.now(), visitMonthsAgo: isOn ? 0 : (vmFull ? relToMonths(vmFull[1]) : (vmShort ? relToMonths(vmShort) : null)), visitRaw: vmRaw || null };
              if (!vmRaw) logDebug('deep_visit_null', { url: ownKey, fragment: (txt2 || '').slice(0, 1500) });
              console.log('[D2 Deep]', ownKey, od2);
              od = od2;
              deepCache['u:' + ownKey] = od;
              saveDeep();
            } catch (e) {
              if (stopFlag) break;
              if (e && e.deleted) logDebug('deep_profile_deleted', { url: ownKey, status: e.status });
              od = null;
            }
          }
          if (od) { rec.visitMonthsAgo = od.visitMonthsAgo; if (od.visitRaw) rec.visitRaw = od.visitRaw; rec.checkedAt = Math.max(rec.checkedAt, od.checkedAt || 0); }
        }
        checked++;
        /* v0.41beta: «Проверено» — сетевые проверки текущего батча (машины + перепроверки профилей из кэша):
           счётчик и полоса двигаются в реальном времени, лимит NEW_LIMIT не даёт 600–900 запросов */
        say('В кэше: ' + cachedCount + ' · Проверено: ' + netCount + ' / ' + NEW_LIMIT + ' (осталось машин: ' + Math.max(0, order.length - checked) + ')');
        setPct(25 + 75 * Math.min(1, netCount / batchLimit));
        /* Оценка оставшегося времени: с 3-й сетевой проверки считаем реальный темп текущего прохода */
        if (deepStartTs) {
          if (netCount >= 3) {
            const avg = (Date.now() - deepStartTs) / 1000 / netCount;
            setEtl('Осталось примерно: ' + fmtRemain(avg * Math.max(0, batchLimit - netCount)));
          } else {
            setEtl('Оценка времени: вычисляем темп...');
          }
        }
      }
      stopBtn.remove();
      result.deepNewChecked = newCount;
      result.deepCacheHits = cacheHits;
      result.remainingDeepCount = Math.max(0, order.length - checked);
      result.deepStopReason = limitReached ? 'limit' : (stopFlag ? 'stop' : 'done');
    }
    const finishOk = () => {
      release();
      try { sessionStorage.removeItem(PROGRESS_KEY); } catch (e) {}
      document.title = '✅ Сбор завершён';
    };
    const encodePayload = obj => {
      const json = JSON.stringify(obj);
      let out = '';
      try { out = window.LZString.compressToEncodedURIComponent(json); } catch (e) { out = ''; }
      return out ? 'z' + out : 'b' + btoa(unescape(encodeURIComponent(json)));
    };
    /* Копирование payload в буфер для больших аккаунтов: navigator.clipboard с фолбэком textarea+execCommand */
    const copyBigPayload = (txt, bo) => {
      const ok = () => {
        if (bo) bo.textContent = '✅ Скопировано — вставь (Ctrl+V) на вкладке отчёта';
        say('✅ Данные скопированы в буфер обмена — вставь их на вкладке отчёта (Ctrl+V).');
      };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(ok, () => fallbackCopy(txt, ok)); return; }
      } catch (e) {}
      fallbackCopy(txt, ok);
    };
    const fallbackCopy = (txt, ok) => {
      try {
        const ta = document.createElement('textarea');
        ta.value = txt;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0';
        document.body.appendChild(ta);
        ta.focus(); ta.select();
        document.execCommand('copy');
        ta.remove();
        ok();
      } catch (e) { say('Не удалось скопировать в буфер — используй «💾 Скачать JSON» и загрузи файл на вкладке отчёта.'); }
    };

    const showOpenButtons = msg => {
      setPct(100);
      if (etlEl) etlEl.remove();
      say(msg);
      const enc = encodePayload(result);
      const payloadJson = JSON.stringify(result);
      if (enc) {
        const reportUrl = APP_URL + '#d=' + enc;
        /* Большие аккаунты: URL-хэш небезопасен (браузеры обрезают ссылки сверх ~350 000 символов) —
           данные передаются через буфер обмена: PWA открывается с #clipboard и читает его.
           Порог 350000: 1000–5000 подписчиков (~70–300 КБ) открываются напрямую в 1 клик */
        if (reportUrl.length > 350000) {
          const totalRecords = (result.following || []).length + (result.followers || []).length + (result.carFollowing || []).length + (result.cars || []).reduce((s, c) => s + ((c.nicks || []).length || 0), 0);
          const hint = document.createElement('div');
          hint.textContent = 'Список очень большой (' + totalRecords + ' записей) — данные скопированы в буфер, вставь их на открывшейся странице (Ctrl+V) или загрузи JSON-файл.';
          hint.style.cssText = 'font:12px system-ui;color:#f5a623;margin-top:8px';
          badgeBtns.appendChild(hint);
          const bo = document.createElement('a');
          bo.href = APP_URL + '#clipboard';
          bo.target = '_blank'; bo.rel = 'noopener';
          bo.textContent = '📊 Открыть готовый отчёт';
          bo.style.cssText = 'margin-top:10px;font:15px system-ui;padding:12px 20px;display:block;width:100%;text-align:center;background:#f59e0b;color:#241a04;border:0;border-radius:10px;font-weight:700;cursor:pointer;text-decoration:none';
          bo.addEventListener('click', () => copyBigPayload(payloadJson, bo));
          badgeBtns.appendChild(bo);
          const bs = document.createElement('button');
          bs.textContent = '💾 Скачать JSON для отчёта';
          bs.style.cssText = 'margin-top:8px;font:13px system-ui;padding:9px 14px;display:block;width:100%;text-align:center;background:#fff7e0;color:#92400e;border:1px dashed rgba(245,158,11,.55);border-radius:10px;font-weight:700;cursor:pointer';
          bs.onclick = () => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([payloadJson], { type: 'application/json' }));
            a.download = 'drive2-' + nick + '.json';
            document.body.appendChild(a);
            a.click();
            a.remove();
          };
          badgeBtns.appendChild(bs);
          addDumpBtn();
          return;
        }
        let opened = false;
        try { opened = !!window.open(reportUrl, '_blank'); } catch (e) { opened = false; }
        const hint = document.createElement('div');
        hint.textContent = opened
          ? 'Вкладка с отчётом открывается. Если там не отчёт (главная/пустая страница — устарел кэш приложения) — закрой её и нажми кнопку ниже: она откроет отчёт напрямую, данные уже внутри ссылки.'
          : 'Браузер заблокировал автооткрытие вкладки — нажми кнопку ниже, отчёт откроется напрямую, данные уже внутри ссылки.';
        hint.style.cssText = 'font:12px system-ui;color:#8b93a3;margin-top:8px';
        badgeBtns.appendChild(hint);
        const bo = document.createElement('a');
        bo.href = reportUrl; bo.target = '_blank'; bo.rel = 'noopener';
        bo.textContent = '📊 Открыть готовый отчёт';
        bo.style.cssText = 'margin-top:10px;font:15px system-ui;padding:12px 20px;display:block;width:100%;text-align:center;background:#f59e0b;color:#241a04;border:0;border-radius:10px;font-weight:700;cursor:pointer;text-decoration:none';
        badgeBtns.appendChild(bo);
      } else {
        const hint = document.createElement('div');
        hint.textContent = 'Сбор завершён, но данные слишком велики для прямой ссылки. Скачай JSON ниже и загрузи файл на вкладке отчёта (раздел «Запасной вариант»).';
        hint.style.cssText = 'font:12px system-ui;color:#f5a623;margin-top:8px';
        badgeBtns.appendChild(hint);
      }
      const bs = document.createElement('button');
      bs.textContent = 'Скачать JSON';
      bs.style.cssText = 'margin-top:8px;font:13px monospace;padding:6px 14px;display:block;width:100%';
      bs.onclick = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(result)], { type: 'application/json' }));
        a.download = 'drive2-' + nick + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
      badgeBtns.appendChild(bs);
      addDumpBtn();
    };
    phaseTag = 'v' + SCRIPT_VERSION;
    finishOk();
    const finalMsg = DEEP_MODE
      ? (result.deepStopReason === 'limit'
          ? '✅ Проверено ' + (result.deepNewChecked || 0) + ' новых машин (лимит прохода ' + (result.deepLimit || 300) + '). Готовлю прямую ссылку на отчёт...'
          : result.deepStopReason === 'stop'
            ? '⏹ Остановлено — готовлю прямую ссылку на отчёт по собранному. Остальное допроверится при следующем запуске (кэш 14 дней).'
            : '✅ Глубокий анализ завершён. Готовлю прямую ссылку на отчёт...')
      : '✅ Сбор завершён. Готовлю прямую ссылку на отчёт...';
    showOpenButtons(finalMsg);
  } catch (e) {
    logDebug('fatal', { message: e && e.message ? e.message : String(e), stack: e && e.stack ? e.stack : null });
    say('Ошибка: ' + (e && e.message ? e.message : e));
    document.title = '❌ Ошибка сбора';
    release();
    const hint = document.createElement('div');
    hint.textContent = 'Открой страницу СВОЕГО профиля (drive2.ru/users/НИК/), войди в аккаунт и запусти закладку ещё раз. Прогресс сохранён — при повторном запуске сбор продолжится с недособранного этапа.';
    badgeBtns.appendChild(hint);
    const b = document.createElement('button');
    b.textContent = 'Закрыть';
    b.style.cssText = 'margin-top:10px;font:13px monospace;padding:6px 14px';
    b.onclick = () => { release(); badge.remove(); fr.remove(); document.title = origTitle; };
    badgeBtns.appendChild(b);
    addDumpBtn();
  }
};
