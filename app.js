(function () {
  'use strict';
  const L = window.Logic;
  const $ = (sel) => document.querySelector(sel);
  const app = $('#app'), toastBox = $('#toast'), fileBox = $('#file');
  const wide = matchMedia('(min-width: 1000px)'), darkMode = matchMedia('(prefers-color-scheme: dark)');

  const TEXT = {
    en: {
      hi: 'Hello', other: '中文', search: 'Search', hint: 'Note, category, RM', left: 'Left to spend', over: 'Over budget', spent: 'Spent', budget: 'Budget',
      none: 'Nothing here', first: 'Tap + to start', stats: 'Stats', me: 'Me', home: 'Home', lang: 'Language', look: 'Look',
      auto: 'Auto', light: 'Light', dark: 'Dark', backup: 'Backup', restore: 'Restore', safe: 'Stays on your phone', last: 'Last backup',
      never: 'No backup yet', close: 'Close', del: 'Delete', note: 'Note', date: 'Date', save: 'Feed Mushy', add: 'Add', edit: 'Edit',
      yum: 'Yum! 🎉', bye: 'Bye-bye 👋', undo: 'Undo', zero: 'Amount first 🍄', poke: 'Poke Mushy', boing: 'Boing! 🍄',
      happy: 'Mushy is happy!', slow: 'Slow down!', today: 'Today', yesterday: 'Yesterday', one: 'Month', compare: 'Compare',
      tap: 'Tap a month', same: 'Same days', full: 'Full month', less: 'less 🎉', more: 'more 😬', equal: 'Same 😌', prev: 'Previous month', next: 'Next month',
      noBudget: '0 = no budget', saved: 'Saved! 💾', restored: 'Restored:', bad: 'Wrong file 😵', fail: 'Not saved 😢', empty: 'Nothing to save',
      install: 'Tap Share → Add to Home Screen, then use that icon.'
    },
    zh: {
      hi: '你好', other: 'EN', search: '搜索', hint: '备注、类别、金额', left: '还能花', over: '超支了', spent: '已花', budget: '预算',
      none: '没有记录', first: '点 + 开始记', stats: '统计', me: '我的', home: '首页', lang: '语言', look: '外观',
      auto: '自动', light: '浅色', dark: '深色', backup: '备份', restore: '恢复', safe: '只存在手机里', last: '上次备份',
      never: '还没备份', close: '关闭', del: '删除', note: '备注', date: '日期', save: '喂小菇', add: '记一笔', edit: '修改',
      yum: '好吃！🎉', bye: '删掉啦 👋', undo: '撤销', zero: '先填金额 🍄', poke: '戳小菇', boing: '蹦！🍄',
      happy: '小菇很开心！', slow: '省一点嘛！', today: '今天', yesterday: '昨天', one: '本月', compare: '对比',
      tap: '点月份来比', same: '同天数', full: '整个月', less: '省下了 🎉', more: '多花了 😬', equal: '一样 😌', prev: '上个月', next: '下个月',
      noBudget: '0 = 不设预算', saved: '存好了！💾', restored: '已恢复：', bad: '文件不对 😵', fail: '没存到 😢', empty: '没有可存的',
      install: '点「分享」→「添加到主屏幕」，再用图标打开。'
    }
  };
  const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ---------- storage: settings in localStorage, expenses in IndexedDB ---------- */
  const settings = { lang: 'en', theme: 'auto', budget: 150000, backup: '' };
  try { Object.assign(settings, JSON.parse(localStorage.getItem('mushy-settings')) || {}); } catch (e) { /* use defaults */ }
  function saveSettings(change) {
    Object.assign(settings, change);
    try { localStorage.setItem('mushy-settings', JSON.stringify(settings)); } catch (e) { toast(t().fail); }
  }
  let dbPromise;
  function openDb() {
    dbPromise = dbPromise || new Promise((done, fail) => {
      const req = indexedDB.open('mushy', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('expenses', { keyPath: 'id' });
      req.onsuccess = () => {
        req.result.onclose = () => { dbPromise = null; };
        req.result.onversionchange = () => { req.result.close(); dbPromise = null; };
        done(req.result);
      };
      req.onerror = () => { dbPromise = null; fail(req.error); };
    });
    return dbPromise;
  }
  async function useStore(mode, work) {
    const db = await openDb();
    return new Promise((done, fail) => {
      const tx = db.transaction('expenses', mode), req = work(tx.objectStore('expenses'));
      tx.oncomplete = () => done(req && req.result);
      tx.onerror = tx.onabort = () => fail(tx.error);
    });
  }
  const loadAll = () => useStore('readonly', (s) => s.getAll());
  const putAll = (rows) => useStore('readwrite', (s) => { rows.forEach((r) => s.put(r)); });
  const removeOne = (id) => useStore('readwrite', (s) => { s.delete(id); });

  /* ---------- state ---------- */
  let today = L.dateKey(new Date());
  let rows = [];
  const state = { screen: 'home', month: today.slice(0, 7), view: 'month', back: 1, sameDays: true, searching: false, q: '', form: null };

  const t = () => TEXT[settings.lang] || TEXT.en;
  const isZh = () => settings.lang === 'zh';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const catName = (c) => (isZh() ? c.zh : c.en);
  const rowName = (r) => r.note || catName(L.catById(r.cat));
  const monthShort = (ym) => (isZh() ? Number(ym.slice(5)) + '月' : EN_MONTHS[ym.slice(5) - 1]);
  const monthLong = (ym) => (isZh() ? ym.slice(0, 4) + '年' + monthShort(ym) : monthShort(ym) + ' ' + ym.slice(0, 4));
  function dayLabel(key) {
    if (key === today) return t().today;
    if (key === L.shiftDay(today, -1)) return t().yesterday;
    const day = Number(key.slice(8)), year = key.slice(0, 4) === today.slice(0, 4) ? '' : key.slice(0, 4);
    return isZh() ? (year && year + '年') + monthShort(key.slice(0, 7)) + day + '日' : day + ' ' + monthShort(key.slice(0, 7)) + (year && ' ' + year);
  }

  /* ---------- pieces of the page ---------- */
  const btn = (act, label, attrs = '', arg = '') => `<button type="button" data-act="${act}" data-arg="${esc(arg)}" ${attrs}>${label}</button>`;
  // Drawn, not typed: fonts place + and − below the middle.
  const sign = (plus) => `<svg class="sign" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12H20${plus ? 'M12 4V20' : ''}"/></svg>`;
  const seg = (act, options, chosen) => `<div class="seg">${options.map(([v, label]) => btn(act, label, `aria-pressed="${v === chosen}"`, v)).join('')}</div>`;

  function mushy(happy) {
    return btn('poke', `<svg viewBox="0 0 112 104" aria-hidden="true"><g class="m">
      <ellipse class="l" cx="36" cy="96" rx="17" ry="7" fill="#5CC79C"/><ellipse class="r" cx="75" cy="96" rx="17" ry="7" fill="#5CC79C"/>
      <path d="M27 44 L85 44 Q98 66 93 82 Q88 95 56 95 Q22 95 18 80 Q15 64 27 44 Z" fill="#F1E4FF"/>
      <path d="M40 -1 Q36 -12 26 -12" fill="none" stroke="#3E9C78" stroke-width="4" stroke-linecap="round"/><path d="M28 -12 Q14 -18 10 -4 Q22 0 28 -12 Z" fill="#7FDDB5"/>
      <path d="M40 -3 Q66 -8 80 14 Q88 28 105 34 Q113 42 104 50 Q95 56 84 47 Q72 54 60 45 Q46 54 34 46 Q24 56 12 50 Q2 44 10 34 Q20 26 22 12 Q26 0 40 -3 Z" fill="#8E6BD8"/>
      <circle cx="37" cy="17" r="8" fill="#FFE79A"/><circle cx="62" cy="10" r="4.5" fill="#FFB8D2"/><circle cx="72" cy="31" r="6.5" fill="#B9F0DC"/><circle cx="22" cy="40" r="3.5" fill="#FFB8D2"/>
      <g class="e"><circle cx="41" cy="65" r="10" fill="#FFF"/><circle cx="71" cy="65" r="10" fill="#FFF"/><circle cx="38" cy="68" r="5" fill="#4A2C4F"/><circle cx="68" cy="68" r="5" fill="#4A2C4F"/><circle cx="36.5" cy="67.5" r="1.4" fill="#FFF"/><circle cx="66.5" cy="67.5" r="1.4" fill="#FFF"/><path d="M30 64 A11 11 0 0 1 52 64 Z M60 64 A11 11 0 0 1 82 64 Z" fill="#CDB6FF"/><path d="M29 64 L53 64 M59 64 L83 64" stroke="#4A2C4F" stroke-width="3" stroke-linecap="round"/></g>
      ${happy ? '' : '<path d="M33 53 L46 49 M79 53 L66 49" stroke="#4A2C4F" stroke-width="3.5" stroke-linecap="round"/>'}
      <ellipse cx="28" cy="80" rx="7" ry="5" fill="#FFB8D2"/><ellipse cx="84" cy="80" rx="7" ry="5" fill="#FFB8D2"/>
      <path d="${happy ? 'M49 82 Q57 86 64 79' : 'M49 85 Q56 79 63 85'}" fill="none" stroke="#4A2C4F" stroke-width="3" stroke-linecap="round"/>
      </g><circle class="coin" cx="56" cy="80" r="9" fill="#FFD23F" stroke="#B57900" stroke-width="2"/></svg>`,
      `class="mushy${happy ? '' : ' low'}" aria-label="${t().poke}"`);
  }
  function monthPicker() {
    return `<div class="month">${btn('month', '‹', `aria-label="${t().prev}"`, -1)}<span>${monthLong(state.month)}</span>${btn('month', '›', `aria-label="${t().next}" ${state.month >= today.slice(0, 7) ? 'disabled' : ''}`, 1)}</div>`;
  }
  function hero() {
    const spent = L.sum(L.inMonth(rows, state.month)), budget = settings.budget, left = budget - spent;
    const happy = !budget || left > budget * 0.2;
    return `<section class="hero"><div class="row"><div>
        <div>${!budget ? t().spent : left < 0 ? t().over : t().left}</div>
        <div class="amount"><small>RM</small> ${L.money(budget ? Math.abs(left) : spent)}</div>
        <div class="bubble">${happy ? t().happy : t().slow}</div></div>${mushy(happy)}</div>
      ${budget ? `<div class="meter"><i style="width:${Math.min(100, spent / budget * 100)}%"></i></div>
      <div class="row small"><span>${t().spent} RM ${L.money(spent)}</span><span>${t().budget} RM ${L.money(budget, true)}</span></div>` : ''}</section>`;
  }
  function list() {
    const q = state.q.trim().toLowerCase();
    // Search looks through every month; otherwise show the chosen one.
    const shown = q ? rows.filter((r) => { const c = L.catById(r.cat); return [r.note, c.en, c.zh, L.money(r.amount)].join(' ').toLowerCase().includes(q); }) : L.inMonth(rows, state.month);
    if (!shown.length) return `<div class="empty">🫧 ${rows.length ? t().none : t().first}</div>`;
    return L.groupByDay(shown).map((g) => `<section class="day"><div class="row"><span>${dayLabel(g.date)}</span><span class="muted">RM ${L.money(g.sum)}</span></div>
      ${g.rows.map((r) => { const c = L.catById(r.cat); return btn('edit', `<span class="tile" style="background:${c.bg}">${c.icon}</span><span class="name">${esc(rowName(r))}</span><b>${L.money(r.amount)}</b>`, 'class="item"', r.id); }).join('')}</section>`).join('');
  }
  function monthStats() {
    const sums = L.byCat(L.inMonth(rows, state.month)), total = sums.reduce((a, b) => a + b, 0), len = 2 * Math.PI * 86;
    if (!total) return `<div class="card empty">🫧 ${t().none}</div>`;
    const used = L.CATS.map((c, i) => ({ c, n: sums[i] })).filter((x) => x.n).sort((a, b) => b.n - a.n);
    let at = 0;
    const arcs = used.map(({ c, n }) => {
      const part = n / total * len, cut = used.length > 1 ? Math.max(part - 4, 1) : part;
      const arc = `<circle cx="105" cy="105" r="86" fill="none" stroke="${c.bg}" stroke-width="32" stroke-dasharray="${cut} ${len}" stroke-dashoffset="${-at}"/>`;
      at += part;
      return arc;
    }).join('');
    return `<div class="card"><div class="donut"><svg viewBox="0 0 210 210" aria-hidden="true">${arcs}</svg><div><span>${t().spent}</span><b>RM ${L.money(total)}</b></div></div></div>
      <div class="card col">${used.map(({ c, n }) => `<div class="stat"><span>${c.icon}</span><div><div class="row"><span>${catName(c)}</span><span>RM ${L.money(n)}</span></div><div class="track"><i style="width:${n / used[0].n * 100}%;background:${c.bg}"></i></div></div></div>`).join('')}</div>`;
  }
  function compareStats() {
    const current = state.month === today.slice(0, 7), vs = L.shiftMonth(state.month, -state.back);
    // The running month is only part done, so compare the same number of days by default.
    const maxDay = current && state.sameDays ? Number(today.slice(8)) : 0;
    const c = L.compare(rows, state.month, vs, maxDay), top = Math.max(...c.months.map((m) => m.total), 1), big = Math.max(...c.cats.map((x) => Math.max(x.now, x.then)), 1);
    const range = maxDay ? ` · ${isZh() ? `1–${maxDay}日` : `1–${maxDay}`}` : '';
    return `${current ? seg('days', [['same', t().same], ['full', t().full]], state.sameDays ? 'same' : 'full') : ''}
      <div class="panel" style="gap:0;background:var(${c.diff > 0 ? '--peach' : '--mint'})"><div style="font-size:24px" class="bold">${c.diff ? `RM ${L.money(Math.abs(c.diff), true)} ${c.diff > 0 ? t().more : t().less}` : t().equal}</div><div>${isZh() ? `和${monthShort(vs)}比` : `vs ${monthShort(vs)}`}${range}</div></div>
      <div class="card" style="padding:16px 12px 12px"><div class="bars">${c.months.map((m, i) => btn('vs', `<span>${Math.round(m.total / 100)}</span><i style="height:${m.total / top * 120}px;${i === 5 ? 'background:var(--purple)' : m.ym === vs ? 'background:var(--then)' : ''}"></i><span>${monthShort(m.ym)}</span>`,
        `aria-label="${monthLong(m.ym)} RM ${L.money(m.total)}" aria-pressed="${m.ym === vs}" ${i === 5 ? 'disabled' : ''}`, 5 - i)).join('')}</div><div class="center small" style="padding-top:8px">👆 ${t().tap}</div></div>
      ${c.cats.length ? `<div class="card col"><div class="small bold"><span class="key" style="background:var(--purple)"></span>${monthShort(state.month)} &nbsp; <span class="key" style="background:var(--then)"></span>${monthShort(vs)}</div>
      ${c.cats.map((x) => `<div class="stat"><span>${x.cat.icon}</span><div><div class="row"><span>${catName(x.cat)}</span><span style="color:var(${x.diff > 0 ? '--up' : x.diff < 0 ? '--down' : '--text'})">${x.diff ? `${x.diff > 0 ? '▲' : '▼'} RM ${L.money(Math.abs(x.diff), true)}` : '='}</span></div>
        <i class="pair" style="width:${x.now / big * 100}%;background:var(--purple)"></i><i class="pair" style="width:${x.then / big * 100}%;background:var(--then)"></i></div></div>`).join('')}</div>` : ''}`;
  }

  /* ---------- screens ---------- */
  const isIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  function homeScreen() {
    const main = `<div class="row">${state.q.trim() ? '<span></span>' : monthPicker()}</div><div class="col" id="list">${list()}</div>`;
    return `<main class="screen${wide.matches ? ' wide' : ''}">
      <div class="row"><h1>${t().hi} 👋</h1><div class="row">${btn('search', '🔍', `class="round" aria-label="${t().search}" aria-pressed="${state.searching}"`)}${btn('lang', t().other, 'class="chip"', isZh() ? 'en' : 'zh')}</div></div>
      ${isIphone && !installed ? `<div class="panel" style="background:var(--sky)">📲 ${t().install}</div>` : ''}
      ${state.searching ? `<input id="q" class="search" type="search" enterkeyhint="search" autocomplete="off" aria-label="${t().search}" placeholder="${t().hint}" value="${esc(state.q)}">` : ''}
      ${hero()}
      ${wide.matches ? `<div class="grid"><div class="col">${main}</div><div class="col"><h2>${t().stats} 🍭</h2>${monthStats()}</div><div class="col"><h2>${t().compare} 📊</h2>${compareStats()}</div></div>` : main}</main>`;
  }
  function statsScreen() {
    return `<main class="screen"><div class="row"><h1>${t().stats} 🍭</h1>${monthPicker()}</div>
      ${seg('view', [['month', t().one], ['compare', t().compare]], state.view)}${state.view === 'month' ? monthStats() : compareStats()}</main>`;
  }
  function meScreen() {
    return `<main class="screen"><div class="row" style="min-height:44px"><h1>${t().me} 🍄</h1></div>
      <div class="panel" style="background:var(--lilac)"><b>🌏 ${t().lang}</b>${seg('lang', [['en', 'English'], ['zh', '中文']], settings.lang)}</div>
      <div class="panel" style="background:var(--lemon)"><b>🎯 ${t().budget} (RM)</b><div class="row">${btn('budget', sign(false), 'class="round" aria-label="-100"', -10000)}<input id="budget" class="budget" inputmode="numeric" autocomplete="off" aria-label="${t().budget}" value="${settings.budget / 100}">${btn('budget', sign(true), 'class="round" aria-label="+100"', 10000)}</div><div class="center small">${t().noBudget}</div></div>
      <div class="panel" style="background:var(--sky)"><b>🌙 ${t().look}</b>${seg('theme', [['auto', t().auto], ['light', t().light], ['dark', t().dark]], settings.theme)}</div>
      <div class="tools">${btn('backup', `<span>💾</span>${t().backup}`, 'style="background:var(--mint)"')}${btn('restore', `<span>📂</span>${t().restore}`, 'style="background:var(--pink)"')}${btn('csv', '<span>📄</span>CSV', 'style="background:var(--peach)"')}</div>
      <div class="center">🔒 ${t().safe}<div class="small muted">${settings.backup ? `${t().last}: ${dayLabel(settings.backup)}` : t().never}</div></div></main>`;
  }
  function formSheet() {
    const f = state.form;
    return `<div class="sheet"><div class="form" role="dialog" aria-modal="true" aria-label="${f.id ? t().edit : t().add}">
      <div class="row">${btn('close', '✕', `class="round" aria-label="${t().close}"`)}<h1>${f.id ? t().edit : t().add}</h1>${f.id ? btn('delete', '🗑️', `class="round" style="background:var(--pink)" aria-label="${t().del}"`) : '<span style="width:44px"></span>'}</div>
      <div class="typed"><small>RM</small> <span id="typed">${f.text || '0'}</span></div>
      <div class="cats">${L.CATS.map((c) => btn('cat', `<span>${c.icon}</span>${catName(c)}`, `style="background:${c.bg}" aria-pressed="${c.id === f.cat}"`, c.id)).join('')}</div>
      <div class="row"><label class="date"><span>📅 <span id="day">${dayLabel(f.date)}</span></span><input id="date" type="date" max="${today}" value="${f.date}" aria-label="${t().date}"></label>
      <input id="note" class="note" maxlength="60" autocomplete="off" enterkeyhint="done" aria-label="${t().note}" placeholder="✏️ ${t().note}" value="${esc(f.note)}"></div>
      <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => btn('key', k, k === '⌫' ? `aria-label="${t().del}"` : '', k)).join('')}</div>
      ${btn('save', `${t().save} 🪙`, 'class="save"')}</div></div>`;
  }
  function render(toTop) {
    const y = scrollY, on = document.activeElement, act = on && on.dataset && on.dataset.act, arg = act && on.dataset.arg;
    const tabs = [['home', '🏠', t().home], ['stats', '🍩', t().stats], ['me', '🍄', t().me]];
    app.innerHTML = `<div ${state.form ? 'inert' : ''}>${{ home: homeScreen, stats: statsScreen, me: meScreen }[state.screen]()}
      <nav class="nav"><div class="tabs">${tabs.map(([id, icon, name]) => btn('go', `<span>${icon}</span>${name}`, id === state.screen ? 'aria-current="page"' : '', id)).join('')}</div>${btn('add', `${sign(true)}<b>${t().add}</b>`, `class="plus" aria-label="${t().add}"`)}</nav></div>${state.form ? formSheet() : ''}`;
    document.body.style.overflow = state.form ? 'hidden' : '';
    document.documentElement.lang = isZh() ? 'zh-Hans' : 'en';
    scrollTo(0, toTop ? 0 : y);
    if (act) { const again = [...app.querySelectorAll(`[data-act="${act}"]`)].find((b) => b.dataset.arg === arg); if (again) again.focus({ preventScroll: true }); }
  }
  function applyTheme() {
    const dark = settings.theme === 'dark' || (settings.theme === 'auto' && darkMode.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('meta[name="theme-color"]').content = dark ? '#26192C' : '#FFF3F8';
  }

  let toastTimer;
  function toast(text, undo) {
    clearTimeout(toastTimer);
    toastBox.textContent = text;
    if (undo) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = t().undo;
      b.onclick = () => { toastBox.textContent = ''; undo(); };
      toastBox.append(b);
    }
    toastTimer = setTimeout(() => { toastBox.textContent = ''; }, undo ? 5000 : 1700);
  }
  let hopTimer;
  function hop(eat) {
    const m = $('.mushy');
    if (!m) return;
    m.classList.remove('hop', 'eat');
    void m.offsetWidth; // restart the animation
    m.classList.add('hop'); m.classList.toggle('eat', !!eat);
    clearTimeout(hopTimer);
    hopTimer = setTimeout(() => m.classList.remove('hop', 'eat'), 1600);
  }

  /* ---------- actions ---------- */
  const newId = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  async function store(list) {
    await putAll(list);
    const ids = new Set(list.map((r) => r.id));
    rows = rows.filter((r) => !ids.has(r.id)).concat(list);
  }
  function openForm(r) {
    state.form = r ? { id: r.id, text: L.money(r.amount, true).replace(/,/g, ''), cat: r.cat, date: r.date, note: r.note } : { id: null, text: '', cat: 'food', date: today, note: '' };
    render();
    const first = $('[data-act="close"]');
    if (first) first.focus({ preventScroll: true });
  }
  function press(k) {
    state.form.text = L.pressKey(state.form.text, k);
    $('#typed').textContent = state.form.text || '0';
  }
  let busy = false;
  async function saveForm() {
    const f = state.form, amount = L.toSen(f.text);
    if (!amount) return toast(t().zero);
    if (busy) return;
    busy = true;
    try {
      const old = rows.find((r) => r.id === f.id), now = Date.now();
      await store([{ id: f.id || newId(), date: f.date, amount, cat: f.cat, note: f.note.trim(), created: old ? old.created : now, updated: now }]);
      state.form = null; state.screen = 'home'; state.month = f.date.slice(0, 7);
      if (!old) { state.q = ''; state.searching = false; }
      render(true); toast(t().yum); hop(true);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch (e) { toast(t().fail); } finally { busy = false; }
  }
  async function deleteForm() {
    const gone = rows.find((r) => r.id === state.form.id);
    if (!gone || busy) return;
    busy = true;
    try {
      await removeOne(gone.id);
      rows = rows.filter((r) => r.id !== gone.id);
      state.form = null; render();
      toast(t().bye, async () => {
        try { await store([{ ...gone, updated: Date.now() }]); render(); } catch (e) { toast(t().fail); }
      });
    } catch (e) { toast(t().fail); } finally { busy = false; }
  }
  // iPhone apps save files through the Share sheet; elsewhere, download.
  async function giveFile(name, type, text) {
    const file = new File([text], name, { type });
    if ((isIphone || /Android/.test(navigator.userAgent)) && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return true;
  }
  async function exportFile(csv) {
    if (!rows.length) return toast(t().empty);
    const done = csv ? await giveFile(`mushy-${today}.csv`, 'text/csv', L.makeCsv(rows)) : await giveFile(`mushy-backup-${today}.json`, 'application/json', L.makeBackup(rows, settings.budget));
    if (!done) return;
    if (!csv) { saveSettings({ backup: today }); render(); }
    toast(t().saved);
  }
  async function restore(file) {
    let data;
    try { data = L.readBackup(await file.text()); } catch (e) { return toast(t().bad); }
    const wasEmpty = !rows.length, fresh = L.newerRecords(rows, data.expenses);
    try { await store(fresh); } catch (e) { return toast(t().fail); }
    if (wasEmpty && data.budget !== null) saveSettings({ budget: data.budget });
    render(); toast(`${t().restored} ${fresh.length} 🎉`);
  }
  const setBudget = (sen) => { saveSettings({ budget: Math.min(99999900, Math.max(0, sen)) }); render(); };

  const ACTIONS = {
    go: (id) => { state.screen = id; render(true); },
    add: () => openForm(), edit: (id) => openForm(rows.find((r) => r.id === id)),
    close: () => { state.form = null; render(); },
    save: saveForm, delete: deleteForm, key: press,
    cat: (id) => { state.form.cat = id; render(); },
    search: () => { state.searching = !state.searching; state.q = ''; render(); if (state.searching) $('#q').focus(); },
    lang: (v) => { saveSettings({ lang: v }); render(); },
    theme: (v) => { saveSettings({ theme: v }); applyTheme(); render(); },
    month: (n) => { state.month = L.shiftMonth(state.month, Number(n)); render(); },
    view: (v) => { state.view = v; render(); },
    days: (v) => { state.sameDays = v === 'same'; render(); },
    vs: (n) => { state.back = Number(n); render(); },
    budget: (n) => setBudget(settings.budget + Number(n)),
    poke: () => { hop(); toast(t().boing); },
    backup: () => exportFile(false), csv: () => exportFile(true),
    restore: () => { fileBox.value = ''; fileBox.click(); }
  };
  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b) return ACTIONS[b.dataset.act](b.dataset.arg);
    if (e.target.id === 'date' && e.target.showPicker) { try { e.target.showPicker(); } catch (err) { /* opens by itself */ } }
    if (e.target.classList.contains('sheet') && wide.matches) ACTIONS.close();
  });
  app.addEventListener('input', (e) => {
    if (e.target.id === 'q') { state.q = e.target.value; $('#list').innerHTML = list(); }
    if (e.target.id === 'note') state.form.note = e.target.value;
  });
  app.addEventListener('change', (e) => {
    if (e.target.id === 'budget') setBudget(L.toSen(e.target.value.replace(/[^\d.]/g, '')));
    if (e.target.id === 'date') {
      const v = e.target.value;
      if (L.validDate(v) && v <= today) state.form.date = v; else e.target.value = state.form.date;
      $('#day').textContent = dayLabel(state.form.date);
    }
  });
  fileBox.addEventListener('change', () => { if (fileBox.files[0]) restore(fileBox.files[0]); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && /^(note|budget|q)$/.test(e.target.id)) return e.target.blur();
    if (!state.form || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return ACTIONS.close();
    if (e.target.tagName === 'INPUT') return;
    if (/^[\d.]$/.test(e.key)) press(e.key);
    if (e.key === 'Backspace') press('⌫');
  });
  // The app can stay open overnight, so refresh "today" when it comes back.
  document.addEventListener('visibilitychange', () => {
    const now = L.dateKey(new Date());
    if (document.hidden || now === today) return;
    if (state.month === today.slice(0, 7)) state.month = now.slice(0, 7);
    today = now;
    if (!state.form) render();
  });
  wide.addEventListener('change', () => render());
  darkMode.addEventListener('change', applyTheme);

  applyTheme();
  loadAll().then((all) => { rows = all; render(); }, () => { render(); toast(t().fail); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
