// Whole flows on the in-memory store: join, part payment, renew, pause, upgrade, exit, cancel.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/store.js';
import * as O from '../js/ops.js';
import * as L from '../js/logic.js';

const eq = assert.deepEqual;
const day = d => mock.timers.setTime(new Date(d + 'T10:00:00').getTime());
mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-24T10:00:00') });
await S.open('test');
const M1 = { id: 'plan-1m', name: '1 month', n: 1, unit: 'month', pause: 0 }, M3 = { id: 'plan-3m', name: '3 months', n: 3, unit: 'month', pause: 7 };
const person = (name, mobile) => ({ name, mobile, gender: 'Male' });
const sale = (plan, price, o = {}) => ({ plan, price, date: L.today(), start: L.today(), mode: 'Cash', paid: 0, ...o });
const st = id => O.statusOf(S.get('members', id));
const books = () => { for (const i of S.all('invoices')) { const d = O.duesOf(i); assert.ok(d.due >= 0 || i.cancelled, `${i.no} owes ${d.due}`); } };

test('join with admission fee and part payment', async () => {
  const r = await O.join(person('Test One', '98765 43210'), sale(M3, 4000, { discount: 200, extras: [{ name: 'Admission fee', price: 500 }], paid: 2300 }));
  eq(r.member.code, '1001'); eq(r.member.mobile, '9876543210'); eq(r.inv.no, 'TSH/26-27/0001'); eq(r.inv.total, 4300); eq(r.period.net, 3800);
  eq(O.memberDue(r.member.id), 2000); eq(st(r.member.id).till, '2027-03-23');
  const p = await O.collect(O.billsOf(r.member.id), 2000, 'UPI', 'x1'); eq(p.length, 1); eq(p[0].no, 'R/26-27/0002'); eq(O.memberDue(r.member.id), 0);
});
test('advance renewal, then a pause moves both', async () => {
  const id = O.members()[0].id; day('2027-03-10');
  const s = L.renewStart(st(id), L.today()); eq(s.date, '2027-03-24');
  await O.renew(id, sale(M1, 1500, { start: s.date, after: s.after, paid: 1500 })); eq(st(id).till, '2027-04-23');
  await O.pause(st(id).cur.p.id, { from: '2027-03-11', to: '2027-03-15', reason: 'Exam' }); day('2027-03-16'); eq(st(id).till, '2027-04-28'); eq(st(id).key, 'active');
});
test('open pause, check status, resume', async () => {
  const r = await O.join(person('Test Two', '9876500002'), sale(M1, 1500, { paid: 1500 })), id = r.member.id;
  await O.pause(r.period.id, { from: '2027-03-20', to: null, reason: '' }); day('2027-04-19'); eq(st(id).key, 'paused');
  await O.resume(r.period.id, '2027-04-19'); eq(st(id).key, 'active'); eq(st(id).till, L.addDays('2027-04-15', 30));
});
test('change to a longer plan today', async () => {
  const id = O.members()[1].id, c = st(id).cur, un = L.unusedValue([c], L.addDays(L.today(), -1), L.today());
  const r = await O.renew(id, sale(M3, 4000, { upgrade: true, discount: un.value, paid: 4000 - un.value }));
  eq(st(id).R.length, 2); eq(st(id).cur.start, L.today()); eq(st(id).till, L.periodEnd(L.today(), 3)); eq(O.duesOf(r.inv).due, 0); eq(r.period.type, 'upgrade');
});
test('exit with refund gives a credit note and closes the books', async () => {
  const id = O.members()[1].id; day('2027-04-30'); const pl = O.exitPlan(id, L.today());
  assert.ok(pl.unused.days > 0); const credit = pl.unused.value; await O.exit(id, { date: L.today(), reason: 'Moved away', credit, mode: 'Cash' });
  eq(st(id).key, 'left'); eq(L.r2(S.all('notes').reduce((s, n) => s + n.total, 0)), credit); eq(O.memberDue(id), 0); books();
  eq(O.moneyBetween(L.today(), L.today()).refund, credit); eq(S.all('notes')[0].no, 'CN/27-28/0001');
});
test('exit when part of the fees is unpaid', async () => {
  const r = await O.join(person('Test Three', '9876500003'), sale(M1, 3000, { paid: 1000 })), id = r.member.id; day('2027-05-10');
  const pl = O.exitPlan(id, L.today(), 2000); eq(pl.due, 2000); eq(pl.net, 0); await O.exit(id, { date: L.today(), credit: 2000 }); eq(O.memberDue(id), 0); books();
  eq(S.all('payments').filter(p => p.memberId === id && p.kind === 'refund').length, 0);
});
test('exit moves money between bills before returning it', async () => {
  const a = await O.join(person('Test Four', '9876500004'), sale(M3, 4500, { paid: 4500 })), id = a.member.id;
  await O.quickBill({ date: L.today(), memberId: id, items: [{ desc: 'Shaker', qty: 1, price: 400 }], paid: 0 }); eq(O.memberDue(id), 400);
  const un = O.exitPlan(id, L.today()).unused.value, pl = O.exitPlan(id, L.today(), un); eq(pl.refund, L.r2(un - 400));
  await O.exit(id, { date: L.today(), credit: un, mode: 'UPI' }); eq(O.memberDue(id), 0); books();
  eq(S.all('payments').filter(p => p.memberId === id && p.kind === 'refund' && !p.adj)[0].amount, pl.refund);
});
test('exit can waive a due, and can be undone', async () => {
  const r = await O.join(person('Test Five', '9876500005'), sale(M1, 1500, { paid: 500 })), id = r.member.id;
  await O.exit(id, { date: L.today(), money: 'waive' }); eq(O.memberDue(id), 0); eq(O.moneyBetween(L.today(), L.today()).inn.some(p => p.kind === 'waive'), false);
  await O.undoExit(id); eq(st(id).key, 'active');
  await O.exit(id, { date: L.today() }); const back = await O.renew(id, sale(M1, 1500, { paid: 1500 })); eq(back.period.type, 'rejoin'); eq(st(id).key, 'active');
});
test('cancelled bill removes its membership but keeps its number', async () => {
  const r = await O.join(person('Test Six', '9876500006'), sale(M1, 1500, { paid: 1500 })); await O.cancelBill(r.inv.id, 'Wrong entry');
  eq(st(r.member.id).key, 'none'); eq(O.memberDue(r.member.id), 0);
  const n = await O.quickBill({ date: L.today(), cust: { name: 'Walk-in' }, items: [{ desc: 'Day pass', price: 100 }], paid: 100, mode: 'Cash' });
  eq(+n.no.slice(-4), +r.inv.no.slice(-4) + 1);
});
test('GST gym: tax is split and the credit note carries tax', async () => {
  await O.saveCfg({ gstMode: 'regular', gstin: '06AAAAA0000A1Z5' }); const r = await O.join(person('Test Seven', '9876500007'), sale(M1, 2100, { paid: 2100 }));
  eq([r.inv.taxable, r.inv.cgst, r.inv.sgst, r.inv.total], [2000, 50, 50, 2100]);
  const n = await O.creditNote(r.inv.id, 1050, 'Goodwill', 'Cash'); eq([n.taxable, n.cgst, n.sgst], [1000, 25, 25]); eq(O.duesOf(r.inv).due, 0); books();
});
test('two devices never share a bill number, and member numbers are repaired', async () => {
  await S.commit([['devices', { id: 'other', name: 'Desk', letter: '' }]]); await O.loadDevice(); await O.claimLetter('Phone'); eq(O.device.letter, 'B');
  const r = await O.join(person('Test Eight', '9876500008'), sale(M1, 1500)); assert.match(r.inv.no, /^TSH\/27-28\/B0001$/); assert.ok(r.inv.no.length <= 16);
  await S.commit([['members', { ...person('Copy', '9876500009'), id: 'zz', code: r.member.code, exit: null }]]); eq((await O.settle()).length, 1); assert.notEqual(S.get('members', 'zz').code, r.member.code); eq(S.get('members', r.member.id).code, r.member.code);
});
test('backup and restore', async () => {
  const b = JSON.parse(JSON.stringify(await S.exportAll())), n = b.data.members.length; for (const c of S.COLLS) S.mem[c].clear();
  await S.importAll(b); eq(S.all('members').length, n); await assert.rejects(S.importAll({ a: 1 }));
});
