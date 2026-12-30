// Pure calculations: no page, no storage. Amounts are whole sen (RM 8.50 = 850).
(function (root) {
  const CATS = [
    { id: 'food', icon: '🍜', en: 'Food', zh: '吃喝', bg: '#FFB8D2' },
    { id: 'ride', icon: '🚗', en: 'Ride', zh: '交通', bg: '#A9DAFF' },
    { id: 'shop', icon: '🛍️', en: 'Shop', zh: '购物', bg: '#CDB6FF' },
    { id: 'fun', icon: '🎮', en: 'Fun', zh: '玩乐', bg: '#FFE07A' },
    { id: 'bill', icon: '💡', en: 'Bills', zh: '账单', bg: '#FFC49C' },
    { id: 'health', icon: '💊', en: 'Health', zh: '健康', bg: '#A4EBCF' },
    { id: 'home', icon: '🏠', en: 'Home', zh: '家居', bg: '#F7C6F2' },
    { id: 'other', icon: '🎁', en: 'Other', zh: '其他', bg: '#D5E8A0' }
  ];
  const catById = (id) => CATS.find((c) => c.id === id) || CATS[CATS.length - 1];
  const pad = (n) => String(n).padStart(2, '0');

  // Dates are local 'YYYY-MM-DD', months 'YYYY-MM'.
  const dateKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  function shiftDay(key, n) {
    const [y, m, d] = key.split('-').map(Number);
    return dateKey(new Date(y, m - 1, d + n));
  }
  function shiftMonth(ym, n) {
    const [y, m] = ym.split('-').map(Number);
    return dateKey(new Date(y, m - 1 + n, 1)).slice(0, 7);
  }
  function validDate(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    return shiftDay(key, 0) === key;
  }

  function money(sen, trim) {
    const s = (Math.abs(sen) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (sen < 0 ? '-' : '') + (trim ? s.replace(/\.00$/, '') : s);
  }
  const toSen = (text) => Math.round((parseFloat(text) || 0) * 100);
  function pressKey(text, key) {
    if (key === '⌫') return text.slice(0, -1);
    if (key === '.') return text.includes('.') ? text : (text || '0') + '.';
    const next = text === '0' ? key : text + key;
    return /^\d{1,6}(\.\d{0,2})?$/.test(next) ? next : text;
  }

  const sum = (rows) => rows.reduce((a, r) => a + r.amount, 0);
  // maxDay limits the month to its first N days (for a fair comparison).
  const inMonth = (rows, ym, maxDay) => rows.filter((r) => r.date.slice(0, 7) === ym && (!maxDay || Number(r.date.slice(8)) <= maxDay));
  const byCat = (rows) => CATS.map((c) => sum(rows.filter((r) => catById(r.cat).id === c.id)));

  function groupByDay(rows) {
    const days = new Map();
    [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created)
      .forEach((r) => days.set(r.date, [...(days.get(r.date) || []), r]));
    return [...days].map(([date, list]) => ({ date, rows: list, sum: sum(list) }));
  }

  function compare(rows, base, vs, maxDay) {
    const months = [-5, -4, -3, -2, -1, 0].map((n) => {
      const ym = shiftMonth(base, n);
      return { ym, total: sum(inMonth(rows, ym, maxDay)) };
    });
    const now = byCat(inMonth(rows, base, maxDay)), then = byCat(inMonth(rows, vs, maxDay));
    const cats = CATS.map((cat, i) => ({ cat, now: now[i], then: then[i], diff: now[i] - then[i] }))
      .filter((x) => x.now || x.then)
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
    const total = (list) => list.reduce((a, b) => a + b, 0);
    return { months, cats, now: total(now), then: total(then), diff: total(now) - total(then) };
  }

  function makeBackup(expenses, budget) {
    return JSON.stringify({ app: 'mushy-expenses', version: 1, exported: new Date().toISOString(), budget, expenses }, null, 1);
  }
  // Throws unless every record is usable, so a bad file never half-restores.
  function readBackup(text) {
    const data = JSON.parse(text);
    if (!data || data.app !== 'mushy-expenses' || !Array.isArray(data.expenses)) throw new Error('Not a backup');
    const expenses = data.expenses.map((r) => {
      if (!r || typeof r.id !== 'string' || !r.id || !validDate(r.date) || !Number.isSafeInteger(r.amount) || r.amount <= 0) throw new Error('Bad record');
      return { id: r.id, date: r.date, amount: r.amount, cat: catById(r.cat).id, note: String(r.note || '').slice(0, 60), created: Number(r.created) || 0, updated: Number(r.updated) || 0 };
    });
    return { expenses, budget: Number.isSafeInteger(data.budget) && data.budget >= 0 ? data.budget : null };
  }
  // Records to write: ones we lack, or where the backup copy is newer.
  function newerRecords(current, incoming) {
    const have = new Map(current.map((r) => [r.id, r]));
    return incoming.filter((r) => !have.has(r.id) || r.updated > have.get(r.id).updated);
  }

  function makeCsv(expenses) {
    const cell = (v) => {
      let s = String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheets running notes as formulas
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const rows = [...expenses].sort((a, b) => a.date.localeCompare(b.date) || a.created - b.created)
      .map((r) => [r.date, catById(r.cat).en, r.note, (r.amount / 100).toFixed(2)].map(cell).join(','));
    return '\uFEFF' + ['Date,Category,Note,Amount (MYR)', ...rows].join('\r\n') + '\r\n';
  }

  const Logic = { CATS, catById, dateKey, shiftDay, shiftMonth, validDate, money, toSen, pressKey, sum, inMonth, byCat, groupByDay, compare, makeBackup, readBackup, newerRecords, makeCsv };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  else root.Logic = Logic;
})(typeof self !== 'undefined' ? self : this);
