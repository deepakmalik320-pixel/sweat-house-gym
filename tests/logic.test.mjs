// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

const eq = assert.deepEqual;
const P = (o = {}) => ({ id: 'p1', n: 3, unit: 'month', start: '2026-12-24', net: 4000, ...o });

test('plan end dates', () => {
  eq(L.periodEnd('2026-12-24', 1), '2027-01-23');
  eq(L.periodEnd('2026-12-24', 12), '2027-12-23');
  eq(L.periodEnd('2027-01-01', 1), '2027-01-31');
  eq(L.periodEnd('2027-01-31', 1), '2027-02-28');
  eq(L.periodEnd('2027-01-30', 1), '2027-02-28');
  eq(L.periodEnd('2027-01-28', 1), '2027-02-27');
  eq(L.periodEnd('2028-01-31', 1), '2028-02-29');
  eq(L.periodEnd('2028-02-29', 12), '2029-02-28');
  eq(L.periodEnd('2026-12-24', 1, 'day'), '2026-12-24');
  eq(L.periodEnd('2026-12-24', 15, 'day'), '2027-01-07');
});
test('financial year', () => { eq(L.fy('2026-12-24'), '26-27'); eq(L.fy('2027-03-31'), '26-27'); eq(L.fy('2027-04-01'), '27-28'); eq(L.fyStart('2027-02-01'), '2026-04-01'); });

test('a pause moves the end date by the paused days', () => {
  const [r] = L.resolve([P({ pauses: [{ id: 'z', from: '2027-01-01', to: '2027-01-10' }] })], '2027-02-01');
  eq(r.base, '2027-03-23'); eq(r.paused, 10); eq(r.end, '2027-04-02');
});
test('an open pause grows every day and the days left stay the same', () => {
  const ps = [P({ n: 1, pauses: [{ id: 'z', from: '2027-01-05' }] })];
  const a = L.statusOf({}, ps, '2027-01-05'), b = L.statusOf({}, ps, '2027-01-25');
  eq(a.key, 'paused'); eq(b.key, 'paused'); eq(a.left, b.left);
  eq(b.cur.end, L.addDays('2027-01-23', 21));
});
test('resume gives back exactly the paused days', () => {
  const z = L.resumePauses([{ id: 'z', from: '2027-01-05' }], '2027-01-15');
  eq(z, [{ id: 'z', from: '2027-01-05', to: '2027-01-14' }]);
  const [r] = L.resolve([P({ n: 1, pauses: z })], '2027-01-15'); eq(r.end, L.addDays('2027-01-23', 10));
  eq(L.resumePauses([{ id: 'z', from: '2027-01-05' }], '2027-01-05'), []);
  eq(L.resumePauses([{ id: 'z', from: '2027-01-05', to: '2027-01-31' }], '2027-01-10')[0].to, '2027-01-09');
});
test('an advance renewal moves when the running plan is paused', () => {
  const ps = [P({ n: 1 }), P({ id: 'p2', n: 3, start: '2027-01-24', after: 'p1' })];
  let R = L.resolve(ps, '2027-01-01'); eq(R[1].start, '2027-01-24'); eq(R[1].end, '2027-04-23');
  ps[0].pauses = [{ id: 'z', from: '2027-01-02', to: '2027-01-08' }];
  R = L.resolve(ps, '2027-01-10'); eq(R[0].end, '2027-01-30'); eq(R[1].start, '2027-01-31'); eq(R[1].end, '2027-04-30');
  const s = L.statusOf({}, ps, '2027-01-28'); eq(s.key, 'active'); eq(s.till, '2027-04-30');
});
test('a renewal keeps the days that were sold when it moves', () => {
  const R = L.resolve([P({ n: 1, start: '2026-12-28', pauses: [{ id: 'z', from: '2026-12-29', to: '2027-01-07' }] }), P({ id: 'p2', n: 3, start: '2027-01-28', after: 'p1' })], '2027-01-10');
  eq(R[1].start, '2027-02-07'); eq(R[1].end, L.addDays('2027-04-27', 10)); eq(R[1].days, 90);
});
test('status through the life of a membership', () => {
  const ps = [P({ n: 1 })], k = d => L.statusOf({}, ps, d).key;
  eq(k('2026-12-20'), 'upcoming'); eq(k('2026-12-24'), 'active'); eq(k('2027-01-16'), 'soon'); eq(k('2027-01-23'), 'soon'); eq(k('2027-01-24'), 'expired');
  eq(L.statusOf({}, ps, '2027-01-23').left, 0); eq(L.statusOf({}, ps, '2027-02-02').since, 10);
  eq(L.statusOf({}, [], '2027-01-01').key, 'none'); eq(L.statusOf({ exit: { date: '2027-01-02' } }, ps, '2027-01-03').key, 'left');
});
test('free extra days', () => { const [r] = L.resolve([P({ n: 1, adj: [{ days: 3 }] })], '2027-01-01'); eq(r.end, '2027-01-26'); });
test('when a renewal starts', () => {
  const ps = [P({ n: 1 })];
  eq(L.renewStart(L.statusOf({}, ps, '2027-01-10'), '2027-01-10'), { date: '2027-01-24', after: 'p1', why: 'after' });
  eq(L.renewStart(L.statusOf({}, ps, '2027-01-26'), '2027-01-26', 5).date, '2027-01-24');
  eq(L.renewStart(L.statusOf({}, ps, '2027-02-20'), '2027-02-20', 5), { date: '2027-02-20', after: null, why: 'today' });
});
test('pause checks', () => {
  const [r] = L.resolve([P({ pauses: [{ id: 'z', from: '2027-01-01', to: '2027-01-05' }] })], '2027-01-10');
  eq(L.checkPause(r, '2027-01-04', '2027-01-12', '2027-01-10', 7).errors.length, 1);
  eq(L.checkPause(r, '2027-06-01', '', '2027-01-10', 7).errors.length, 1);
  const ok = L.checkPause(r, '2027-01-10', '2027-01-11', '2027-01-10', 7); eq(ok.errors, []); eq(ok.warnings, []); eq(ok.newEnd, L.addDays(r.end, 2));
  eq(L.checkPause(r, '2027-01-10', '2027-01-20', '2027-01-10', 7).warnings.length, 1);
});
test('unused days at exit', () => {
  const R = L.resolve([P({ n: 1, net: 1500 })], '2027-01-08');            // 31 days, last day 8 Jan, 15 left
  eq(L.unusedValue(R, '2027-01-08', '2027-01-08'), { days: 15, value: 726, lines: [{ id: 'p1', days: 15, value: 726 }] });
  const R2 = L.resolve([P({ n: 1, net: 1500 }), P({ id: 'p2', n: 1, net: 1200, start: '2027-01-24', after: 'p1' })], '2027-01-08');
  eq(L.unusedValue(R2, '2027-01-08', '2027-01-08').value, 1926);
});
test('GST inside the price', () => {
  const b = L.billTotals([{ price: 4000, disc: 200, rate: 5 }], 'regular', true);
  eq([b.taxable, b.cgst, b.sgst, b.total, b.round], [3619.04, 90.48, 90.48, 3800, 0]);
});
test('GST on top of the price, with round off', () => {
  const b = L.billTotals([{ price: 1499, rate: 5 }, { price: 333, qty: 2, rate: 18 }], 'regular', false);
  eq(b.taxable, 2165); eq(b.cgst, r(37.48 + 59.94)); eq(b.total, Math.round(2165 + 2 * b.cgst)); eq(L.r2(b.taxable + b.cgst + b.sgst + b.round), b.total);
  function r(x) { return L.r2(x); }
});
test('no tax for an unregistered or composition gym', () => { for (const m of ['none', 'composition']) { const b = L.billTotals([{ price: 1500, rate: 5 }], m, true); eq([b.taxable, b.cgst, b.total], [1500, 0, 1500]); } });
test('bill always adds up', () => {
  for (let p = 1; p < 6000; p += 37) for (const rate of [5, 12, 18]) for (const inc of [true, false]) {
    const b = L.billTotals([{ price: p, disc: p % 50, rate }], 'regular', inc);
    eq(L.r2(b.taxable + b.cgst + b.sgst + b.round), b.total); eq(b.cgst, b.sgst); if (inc) eq(b.total, Math.round(p - (p % 50 > p ? p : p % 50)));
  }
});
test('invoice numbers', () => {
  eq(L.nextNo([], 'TSH', '2026-12-24'), 'TSH/26-27/0001');
  eq(L.nextNo(['TSH/26-27/0001', 'TSH/26-27/0009', 'TSH/25-26/0400', 'TSH/26-27/B0050'], 'TSH', '2026-12-24'), 'TSH/26-27/0010');
  eq(L.nextNo(['TSH/26-27/0009', 'TSH/26-27/B0002'], 'TSH', '2026-12-24', 'B'), 'TSH/26-27/B0003');
  assert.ok(L.nextNo([], 'ABCD', '2026-12-24', 'B').length <= 16);
});
test('dues with part payment, waiver and refund', () => {
  const inv = { total: 4000 };
  eq(L.dues(inv, [{ amount: 2500 }], []).due, 1500);
  eq(L.dues(inv, [{ amount: 2500 }, { amount: 500, kind: 'refund' }], [{ total: 2000 }]).due, 0);
  eq(L.dues(inv, [{ amount: 2500 }, { amount: 1500, kind: 'waive' }], []).due, 0);
  eq(L.dues({ total: 4000, cancelled: true }, [], []).due, 0);
  eq(L.dues(inv, [{ amount: 4000, void: true }], []).due, 4000);
});
test('credit note splits tax like the bill', () => {
  const b = L.billTotals([{ price: 4000, rate: 5 }], 'regular', true), s = L.splitLike(b, 1000);
  eq(L.r2(s.taxable + s.cgst + s.sgst), 1000); eq(s.cgst, 23.81);
});
test('amount in words', () => { eq(L.inWords(1500), 'One Thousand Five Hundred'); eq(L.inWords(125430), 'One Lakh Twenty Five Thousand Four Hundred Thirty'); eq(L.inWords(21000000), 'Two Crore Ten Lakh'); });
test('mobile and GSTIN', () => {
  eq(L.cleanMobile('+91 98765-43210'), '9876543210'); assert.ok(L.okMobile('09876543210')); assert.ok(!L.okMobile('12345'));
  assert.ok(L.okGstin('27AAPFU0939F1ZV')); assert.ok(!L.okGstin('27AAPFU0939F1ZW'));
});
test('message text', () => eq(L.fillText('Namaste {name} ji, {due} baaki. {nope}', { name: 'Test', due: '₹500' }), 'Namaste Test ji, ₹500 baaki.'));
