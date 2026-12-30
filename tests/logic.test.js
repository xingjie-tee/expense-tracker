// Run with: node --test
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../logic.js');
let n = 0;
const row = (date, amount, cat = 'food', note = '') => ({ id: 'r' + ++n, date, amount, cat, note, created: n, updated: n });

test('money and keypad', () => {
  assert.equal(L.money(123456), '1,234.56');
  assert.equal(L.money(150000, true), '1,500');
  assert.equal(L.toSen('19.99'), 1999);
  assert.equal([...'12.345'].reduce(L.pressKey, ''), '12.34');
  assert.equal([...'..5'].reduce(L.pressKey, ''), '0.5');
  assert.equal([...'1234567'].reduce(L.pressKey, ''), '123456');
});
test('dates cross month and year ends', () => {
  assert.equal(L.shiftDay('2026-03-01', -1), '2026-02-28');
  assert.equal(L.shiftMonth('2026-01', -1), '2025-12');
  assert.equal(L.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(L.validDate('2026-02-30'), false);
});
test('groups by day, newest first', () => {
  const g = L.groupByDay([row('2026-12-01', 100), row('2026-12-03', 200), row('2026-12-01', 50)]);
  assert.deepEqual(g.map((x) => [x.date, x.sum]), [['2026-12-03', 200], ['2026-12-01', 150]]);
  assert.equal(g[1].rows[0].amount, 50);
});
test('compares same days or full months', () => {
  const rows = [row('2026-12-05', 1000), row('2026-11-05', 800), row('2026-11-20', 5000, 'shop'), row('2026-07-01', 300)];
  const same = L.compare(rows, '2026-12', '2026-11', 10), full = L.compare(rows, '2026-12', '2026-11');
  assert.equal(same.diff, 200);
  assert.equal(full.diff, -4800);
  assert.equal(full.cats[0].cat.id, 'shop');
  assert.deepEqual(full.months.map((m) => m.total), [300, 0, 0, 0, 5800, 1000]);
});
test('backup round trip, bad files refused', () => {
  const rows = [row('2026-12-05', 1000, 'ride', '去机场')];
  const back = L.readBackup(L.makeBackup(rows, 150000));
  assert.deepEqual(back.expenses, rows);
  assert.equal(back.budget, 150000);
  assert.throws(() => L.readBackup('{}'));
  assert.throws(() => L.readBackup('nope'));
  assert.throws(() => L.readBackup(L.makeBackup([{ ...rows[0], amount: -5 }], 0)));
});
test('restore keeps the newest copy', () => {
  const a = row('2026-12-05', 1000), b = row('2026-12-06', 500);
  assert.deepEqual(L.newerRecords([a], [{ ...a, amount: 1, updated: 0 }, b]), [b]);
  assert.equal(L.newerRecords([a], [{ ...a, amount: 9, updated: a.updated + 1 }])[0].amount, 9);
});
test('csv escapes text and formulas', () => {
  const csv = L.makeCsv([row('2026-12-05', 1050, 'food', 'a "b", c'), row('2026-12-06', 100, 'food', '=1+1')]);
  assert.ok(csv.includes('2026-12-05,Food,"a ""b"", c",10.50'));
  assert.ok(csv.includes("'=1+1"));
});
