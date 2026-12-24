// Everything the gym does: join, renew, pause, resume, extend, exit, bill, collect, cancel, check in.
// Each action saves all of its records together, so a bill can never exist without its membership or the other way round.
import * as S from './store.js';
import * as L from './logic.js';

export const DEFAULTS = {
  id: 'main', ready: false, gym: 'The Sweat House', legal: '', addr: 'Gubhana', city: 'Jhajjar', state: 'Haryana', stateCode: '06', pincode: '', phone: '', email: '',
  gstMode: 'none', gstin: '', rate: 5, sac: '999723', inclusive: true, prefix: 'TSH', upi: '',
  terms: 'Fees once paid are adjusted only as per gym rules.\nPlease carry your member number.',
  rules: 'Carry a clean towel and separate shoes for the gym.\nPut weights back after use.\nPause and exit need notice at the front desk.\nThe gym is not responsible for loss of personal items.\nTell the trainer about any injury or health problem before you train.',
  soon: 7, grace: 3, absent: 7, admission: 0,
  batches: ['Morning', 'Evening', 'Ladies batch'], trainers: [], sources: ['Walk-in', 'Friend or member', 'Instagram', 'Board or banner', 'Other'],
  spends: ['Rent', 'Electricity', 'Salary', 'Equipment', 'Repair', 'Cleaning', 'Marketing', 'Other'],
  reasons: ['Moved away', 'Fees', 'Health', 'No time', 'Not satisfied', 'Other'],
  extras: [{ id: 'x-pt', name: 'Personal training (1 month)', price: 0 }, { id: 'x-locker', name: 'Locker (1 month)', price: 0 }, { id: 'x-day', name: 'Day pass', price: 0 }],
  msg: {
    welcome: 'Namaste {name} ji, {gym} mein aapka swagat hai! Aapka member no. {id} hai.\nPlan: {plan}, {start} se {end} tak.\nKisi bhi madad ke liye: {phone}',
    bill: 'Namaste {name} ji, {gym} ka bill {bill}.\nKul {total}, jama {paid}, baaki {due}.\nMembership {end} tak hai. Dhanyavaad!',
    soon: 'Namaste {name} ji, aapki {gym} membership {end} ko khatam ho rahi hai. Renew karwa lein taaki workout na ruke. {phone}',
    expired: 'Namaste {name} ji, aapki {gym} membership {end} ko khatam ho gayi hai. Renew karke workout jaari rakhein. {phone}',
    due: 'Namaste {name} ji, {gym} ki {due} fees baaki hai. Kripya jama kar dein. {upi}',
    absent: 'Namaste {name} ji, aap {days} din se gym nahi aaye. Sab theek hai? Hum aapka intezaar kar rahe hain. {gym}',
    birthday: 'Janamdin mubarak ho {name} ji! {gym} parivaar ki taraf se dher saari shubhkamnayein.',
    pause: 'Namaste {name} ji, aapki membership {from} se {to} pause hai. Jitne din pause rahegi, utne din aage badh jayegi. {gym}',
    lead: 'Namaste {name} ji, {gym} mein aapki enquiry ke liye dhanyavaad. Aap kab trial ke liye aana chahenge? {phone}',
  },
  logo: { design: 'A', color: '4', img: null }, ownerPin: null, u: 0,
};
export const PLAN_SEED = [['1m', '1 month', 1, 0], ['3m', '3 months', 3, 7], ['6m', '6 months', 6, 15], ['12m', '12 months', 12, 30]]
  .map(([k, name, n, pause], i) => ({ id: 'plan-' + k, name, n, unit: 'month', price: null, pause, on: true, sort: i, u: 1, c: 1 }));

export const cfg = () => { const s = S.get('settings', 'main') || {}; return { ...DEFAULTS, ...s, msg: { ...DEFAULTS.msg, ...(s.msg || {}) }, logo: { ...DEFAULTS.logo, ...(s.logo || {}) } }; };
export const saveCfg = part => S.commit([['settings', { ...DEFAULTS, ...(S.get('settings', 'main') || {}), ...part, id: 'main' }]]);
export const plans = (all = false) => S.all('plans').filter(p => all || p.on).sort((a, b) => a.sort - b.sort);
export let device = { id: 'local', name: 'This device', letter: '' };
export async function loadDevice() {
  let d = await S.getMeta('device');
  if (!d) { d = { id: S.newId(), name: '', letter: null }; await S.setMeta('device', d); }
  device = d; return d;
}
/** Each device gets its own letter in bill numbers (the first has none), so two devices can never give the same number. */
export async function claimLetter(name) {
  const others = S.all('devices').filter(d => d.id !== device.id), mine = S.get('devices', device.id);
  let letter = mine ? mine.letter : device.letter;
  if (letter == null || others.some(o => o.letter === letter)) letter = ['', ...'BCDEFGHJKLMNPQRSTUVWXYZ'].find(l => !others.some(o => o.letter === l));
  device = { ...device, name: name || device.name || (letter ? 'Device ' + letter : 'Main device'), letter };
  await S.setMeta('device', device); await S.commit([['devices', { ...device }]]);
}

// ---------- quick look-ups, rebuilt only when data changes ----------
let ver = 0, seen = -1, ix = null; S.onChange(() => ver++);
export const version = () => ver;
export function idx() {
  if (seen === ver) return ix;
  const by = (c, k) => { const m = new Map(); for (const r of S.mem[c].values()) if (!r.x && r[k]) (m.get(r[k]) || m.set(r[k], []).get(r[k])).push(r); return m; };
  ix = { periods: by('periods', 'memberId'), invoices: by('invoices', 'memberId'), pays: by('payments', 'inv'), notes: by('notes', 'inv'), visits: by('visits', 'memberId'), status: new Map(), day: null };
  seen = ver; return ix;
}
export const periodsOf = id => idx().periods.get(id) || [];
export function statusOf(m, D = L.today()) {
  const i = idx(); if (i.day !== D) { i.status.clear(); i.day = D; }
  if (!i.status.has(m.id)) i.status.set(m.id, L.statusOf(m, periodsOf(m.id), D, cfg().soon));
  return i.status.get(m.id);
}
export const paysOf = inv => idx().pays.get(inv.id) || [];
export const notesOf = inv => idx().notes.get(inv.id) || [];
export const duesOf = inv => L.dues(inv, paysOf(inv), notesOf(inv));
export const billsOf = id => (idx().invoices.get(id) || []).slice().sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1));
export const memberDue = id => L.r2(billsOf(id).reduce((s, i) => s + Math.max(0, duesOf(i).due), 0));
export const visitsOf = id => (idx().visits.get(id) || []).slice().sort((a, b) => (a.date + a.in < b.date + b.in ? 1 : -1));
export const members = () => S.all('members');

// ---------- small builders ----------
const stamp = date => ({ date, time: L.nowTime(), by: device.name });
const logRow = (text, memberId) => ['log', { id: S.newId(), ...stamp(L.today()), text, memberId: memberId || null }];
export const nextCode = () => String(Math.max(1000, ...[...S.mem.members.values()].map(m => +m.code || 0)) + 1);
const nos = c => [...S.mem[c].values()].map(r => r.no);
function invoice({ date, member, cust, items, note }) {
  const s = cfg(), t = L.billTotals(items, s.gstMode, s.inclusive);
  return {
    id: S.newId(), ...stamp(date), no: L.nextNo(nos('invoices'), s.prefix, date, device.letter || ''), memberId: member ? member.id : null,
    cust: cust || { name: member.name, mobile: member.mobile, addr: member.addr || '', gstin: member.gstin || '', code: member.code },
    mode: s.gstMode, inclusive: s.inclusive, items: t.lines, gross: t.gross, disc: t.disc, taxable: t.taxable, cgst: t.cgst, sgst: t.sgst, round: t.round, total: t.total, note: note || '',
    seller: { gym: s.gym, legal: s.legal, addr: [s.addr, s.city, s.state, s.pincode].filter(Boolean).join(', '), phone: s.phone, email: s.email, gstin: s.gstMode === 'none' ? '' : s.gstin, state: s.state, code: s.stateCode },
  };
}
let bump = 0;   // several receipts in one action still get different numbers
const receipt = (inv, amount, mode, date, o = {}) => {
  const list = nos('payments'); let no = L.nextNo(list, 'R', date, device.letter || '');
  for (let i = 0; i < bump; i++) { list.push(no); no = L.nextNo(list, 'R', date, device.letter || ''); }
  bump++; return { id: S.newId(), ...stamp(date), no, inv: inv.id, memberId: inv.memberId, name: inv.cust.name, amount: L.r2(amount), mode, ref: o.ref || '', kind: o.kind || 'in', adj: !!o.adj, note: o.note || '' };
};
const run = async ops => { try { return await S.commit(ops); } finally { bump = 0; } };

// ---------- join, renew, upgrade ----------
/** Bill lines for a plan sale. */
export function saleItems(sale) {
  const s = cfg(), end = L.periodEnd(sale.start, sale.plan.n, sale.plan.unit);
  return [
    { desc: `Gym membership, ${sale.plan.name}`, sub: `${sale.start}|${end}`, sac: s.sac, qty: 1, price: +sale.price || 0, disc: +sale.discount || 0, rate: s.rate, plan: true },
    ...(sale.extras || []).filter(x => x.name && +x.price).map(x => ({ desc: x.name, sac: x.sac || s.sac, qty: +x.qty || 1, price: +x.price, disc: 0, rate: x.rate == null || x.rate === '' ? s.rate : +x.rate })),
  ];
}
function saleOps(member, sale, type) {
  const inv = invoice({ date: sale.date, member, items: saleItems(sale), note: sale.note });
  const period = {
    id: S.newId(), memberId: member.id, planId: sale.plan.id, plan: sale.plan.name, n: sale.plan.n, unit: sale.plan.unit, start: sale.start, after: sale.after || null, type,
    price: +sale.price || 0, disc: +sale.discount || 0, net: inv.items[0].total, inv: inv.id, pauses: [], adj: [], maxPause: sale.plan.pause || 0, ended: null, cancelled: false,
  };
  const ops = [['invoices', inv], ['periods', period]];
  if (+sale.paid > 0) ops.push(['payments', receipt(inv, Math.min(+sale.paid, inv.total), sale.mode || 'Cash', sale.date, { ref: sale.ref })]);
  return { ops, inv, period };
}
export async function join(form, sale, photo, leadId) {
  const m = { ...form, id: S.newId(), code: nextCode(), mobile: L.cleanMobile(form.mobile), joined: sale.start, exit: null };
  const r = saleOps(m, sale, 'new'), lead = leadId && S.get('leads', leadId);
  await run([['members', m], ...r.ops, ...(lead ? [['leads', { ...lead, status: 'Joined', memberId: m.id }]] : []), logRow(`Joined: ${m.name} (${m.code}), ${sale.plan.name}, bill ${r.inv.no}`, m.id)]);
  if (photo) await S.setPhoto(m.id, photo);
  return { member: m, ...r };
}
export async function renew(memberId, sale) {
  const m = S.get('members', memberId), st = statusOf(m), back = st.key === 'left', extra = [];
  if (sale.upgrade && st.cur) {   // stop the running plan yesterday; its unused value is already in the discount
    const p = st.cur.p, stop = L.addDays(sale.start, -1);
    extra.push(['periods', p.start > stop ? { ...p, cancelled: true } : { ...p, ended: stop, pauses: L.resumePauses(p.pauses || [], sale.start) }]);
    for (const r of st.R) if (r.start > st.cur.end) extra.push(['periods', { ...r.p, cancelled: true }]);
  }
  const type = back ? 'rejoin' : sale.upgrade ? 'upgrade' : st.R.length ? 'renewal' : 'new', r = saleOps(m, sale, type);
  if (back) extra.push(['members', { ...m, exit: null, exits: [...(m.exits || []), m.exit] }]);
  await run([...extra, ...r.ops, logRow(`${{ rejoin: 'Rejoined', upgrade: 'Plan changed', renewal: 'Renewed', new: 'Plan added' }[type]}: ${m.name} (${m.code}), ${sale.plan.name}, bill ${r.inv.no}`, m.id)]);
  return { member: S.get('members', m.id), ...r };
}
export async function quickBill({ date, memberId, cust, items, paid, mode, ref, note }) {
  const m = memberId ? S.get('members', memberId) : null, s = cfg();
  const inv = invoice({ date, member: m, cust: m ? null : cust, items: items.map(i => ({ ...i, sac: i.sac || s.sac, rate: i.rate == null || i.rate === '' ? s.rate : +i.rate })), note });
  const ops = [['invoices', inv], logRow(`Bill ${inv.no}: ${inv.cust.name}, ${L.rs(inv.total)}`, inv.memberId)];
  if (+paid > 0) ops.push(['payments', receipt(inv, Math.min(+paid, inv.total), mode, date, { ref })]);
  await run(ops); return inv;
}

// ---------- pause, resume, extend, dates ----------
const who = id => { const m = S.get('members', id); return `${m.name} (${m.code})`; };
export async function pause(periodId, { from, to, reason }) {
  const p = S.get('periods', periodId);
  await run([['periods', { ...p, pauses: [...(p.pauses || []), { id: S.newId(), from, to: to || null, reason: reason || '' }] }], logRow(`Paused: ${who(p.memberId)}, ${L.say(from)} to ${to ? L.say(to) : 'not fixed'}`, p.memberId)]);
}
export async function resume(periodId, on) {
  const p = S.get('periods', periodId);
  await run([['periods', { ...p, pauses: L.resumePauses(p.pauses || [], on) }], logRow(`Resumed: ${who(p.memberId)} from ${L.say(on)}`, p.memberId)]);
}
export async function dropPause(periodId, pauseId) {
  const p = S.get('periods', periodId);
  await run([['periods', { ...p, pauses: p.pauses.filter(z => z.id !== pauseId) }], logRow(`Pause removed: ${who(p.memberId)}`, p.memberId)]);
}
export async function extend(periodIds, days, reason) {
  const ops = periodIds.map(id => { const p = S.get('periods', id); return ['periods', { ...p, adj: [...(p.adj || []), { days, reason, on: L.today() }] }]; });
  const one = periodIds.length === 1 ? S.get('periods', periodIds[0]).memberId : null;
  await run([...ops, logRow(`${days} free day${days > 1 ? 's' : ''} added${one ? ': ' + who(one) : ` to ${periodIds.length} members`}${reason ? ', ' + reason : ''}`, one)]);
}
export async function moveStart(periodId, start) {
  const p = S.get('periods', periodId), inv = S.get('invoices', p.inv), ops = [['periods', { ...p, start, after: null }]];
  if (inv) ops.push(['invoices', { ...inv, items: inv.items.map(i => (i.plan ? { ...i, sub: `${start}|${L.periodEnd(start, p.n, p.unit)}` } : i)) }]);
  await run([...ops, logRow(`Start date changed: ${who(p.memberId)}, ${L.say(p.start)} to ${L.say(start)}`, p.memberId)]);
}

// ---------- money ----------
/** Take money against a member's unpaid bills, oldest first. */
export async function collect(invoices, amount, mode, ref, date = L.today()) {
  const ops = []; let left = L.r2(amount);
  for (const inv of invoices.slice().sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1))) {
    const d = Math.min(left, Math.max(0, duesOf(inv).due)); if (d <= 0) continue;
    ops.push(['payments', receipt(inv, d, mode, date, { ref })]); left = L.r2(left - d);
  }
  if (!ops.length) return [];
  await run([...ops, logRow(`Collected ${L.rs(amount)} (${mode}): ${invoices[0].cust.name}`, invoices[0].memberId)]);
  return ops.map(o => o[1]);
}
export async function voidPayment(id, reason) {
  const p = S.get('payments', id); await run([['payments', { ...p, void: { on: L.today(), reason } }], logRow(`Payment entry ${p.no} removed (${L.rs(p.amount)}): ${reason}`, p.memberId)]);
}
const noteFor = (inv, amount, reason, date, used = []) => ({
  id: S.newId(), ...stamp(date), no: L.nextNo([...nos('notes'), ...used], 'CN', date, device.letter || ''), inv: inv.id, invNo: inv.no, invDate: inv.date, memberId: inv.memberId, name: inv.cust.name, mode: inv.mode, reason, total: L.r2(amount), ...L.splitLike(inv, L.r2(amount)),
});
/** Reduce a bill, and return money if the member has now paid too much. */
export async function creditNote(invId, amount, reason, mode, date = L.today()) {
  const inv = S.get('invoices', invId), n = noteFor(inv, amount, reason, date), ops = [['notes', n]];
  const back = L.r2(amount - duesOf(inv).due);
  if (back > 0) ops.push(['payments', receipt(inv, back, mode, date, { kind: 'refund', note: n.no })]);
  await run([...ops, logRow(`Credit note ${n.no} on ${inv.no}: ${L.rs(amount)}${back > 0 ? `, ${L.rs(back)} returned` : ''}`, inv.memberId)]); return n;
}
export async function cancelBill(invId, reason) {
  const inv = S.get('invoices', invId), ops = [['invoices', { ...inv, cancelled: { on: L.today(), reason } }]];
  for (const p of paysOf(inv)) if (!p.void) ops.push(['payments', { ...p, void: { on: L.today(), reason: 'Bill cancelled' } }]);
  for (const p of S.all('periods')) if (p.inv === inv.id && !p.cancelled) ops.push(['periods', { ...p, cancelled: true }]);
  await run([...ops, logRow(`Bill ${inv.no} cancelled: ${reason}`, inv.memberId)]);
}

// ---------- exit ----------
/** What an exit on `last` means in days and money, before anything is saved. */
export function exitPlan(memberId, last, credit) {
  const m = S.get('members', memberId), st = L.statusOf(m, periodsOf(memberId), last, cfg().soon);
  const unused = L.unusedValue(st.R, last, last), due = memberDue(memberId), give = credit == null ? 0 : Math.max(0, +credit || 0);
  const net = L.r2(due - give);
  return { unused, due, credit: give, net, collect: Math.max(0, net), refund: Math.max(0, -net), max: L.r2(billsOf(memberId).filter(i => !i.cancelled).reduce((s, i) => s + i.total - duesOf(i).credit, 0)) };
}
export async function exit(memberId, { date, reason, note, credit = 0, money = 'later', mode = 'Cash', ref }) {
  const m = S.get('members', memberId), st = L.statusOf(m, periodsOf(memberId), date, cfg().soon), pl = exitPlan(memberId, date, credit), ops = [], used = [];
  for (const r of st.R) {
    if (r.p.ended || r.end < date) continue;
    ops.push(['periods', r.start > date ? { ...r.p, cancelled: true } : { ...r.p, ended: date, pauses: (r.p.pauses || []).map(z => (z.to && z.to <= date ? z : { ...z, to: date })).filter(z => z.from <= date) }]);
  }
  // 1. credit note on the bills whose days are not used
  const bills = billsOf(memberId).filter(i => !i.cancelled), after = new Map(bills.map(b => [b.id, duesOf(b).due])), room = b => L.r2(b.total - duesOf(b).credit);
  let left = L.r2(credit);
  if (left > 0) {
    const lines = pl.unused.lines.map(l => ({ bill: bills.find(b => b.id === S.get('periods', l.id).inv), v: l.value })).filter(l => l.bill);
    const sum = lines.reduce((s, l) => s + l.v, 0), part = new Map();
    lines.forEach((l, i) => { const v = i === lines.length - 1 ? left : Math.min(left, Math.round(credit * l.v / sum)); part.set(l.bill, L.r2((part.get(l.bill) || 0) + v)); left = L.r2(left - v); });
    if (!lines.length && bills.length) { part.set(bills[0], left); left = 0; }
    let over = 0;
    for (const b of [...part.keys(), ...bills.filter(b => !part.has(b))]) {   // never credit more than the bill itself
      const want = L.r2((part.get(b) || 0) + over), v = Math.min(want, room(b)); over = L.r2(want - v);
      if (v > 0) { const n = noteFor(b, v, 'Exit: ' + (reason || 'membership closed'), date, used); used.push(n.no); ops.push(['notes', n]); after.set(b.id, L.r2(after.get(b.id) - v)); }
    }
  }
  // 2. money owed to the member first settles his other unpaid bills
  const owe = bills.filter(b => after.get(b.id) < 0), dueB = bills.filter(b => after.get(b.id) > 0);
  for (const a of owe) for (const b of dueB) {
    const v = L.r2(Math.min(-after.get(a.id), after.get(b.id))); if (v <= 0) continue;
    ops.push(['payments', receipt(a, v, 'Adjusted', date, { kind: 'refund', adj: true, note: 'Moved to ' + b.no })], ['payments', receipt(b, v, 'Adjusted', date, { adj: true, note: 'From ' + a.no })]);
    after.set(a.id, L.r2(after.get(a.id) + v)); after.set(b.id, L.r2(after.get(b.id) - v));
  }
  // 3. the rest is returned, collected, waived or kept as due
  for (const b of bills) {
    const v = after.get(b.id);
    if (v < 0) ops.push(['payments', receipt(b, -v, mode, date, { kind: 'refund', ref, note: 'Exit' })]);
    if (v > 0 && money === 'collect') ops.push(['payments', receipt(b, v, mode, date, { ref, note: 'Exit' })]);
    if (v > 0 && money === 'waive') ops.push(['payments', receipt(b, v, 'Waived', date, { kind: 'waive', note: 'Exit' })]);
  }
  const open = visitsOf(memberId).find(v => v.date === date && !v.out); if (open) ops.push(['visits', { ...open, out: L.nowTime() }]);
  const e = { date, reason, note: note || '', unused: pl.unused.days, credit: L.r2(credit), due: pl.due, refund: pl.refund, collected: money === 'collect' ? pl.collect : 0, waived: money === 'waive' ? pl.collect : 0, open: money === 'later' ? pl.collect : 0, mode };
  await run([...ops, ['members', { ...m, exit: e }], logRow(`Exit: ${m.name} (${m.code})${reason ? ', ' + reason : ''}${pl.refund ? `, ${L.rs(pl.refund)} returned` : ''}`, m.id)]);
  return e;
}
export async function undoExit(memberId) {
  const m = S.get('members', memberId);
  const ops = periodsOf(memberId).filter(p => p.ended === m.exit.date).map(p => ['periods', { ...p, ended: null }]);
  await run([...ops, ['members', { ...m, exit: null, exits: [...(m.exits || []), { ...m.exit, undone: true }] }], logRow(`Exit undone: ${m.name} (${m.code})`, m.id)]);
}

// ---------- daily entry and exit ----------
export const openVisit = (id, D = L.today()) => visitsOf(id).find(v => v.date === D && !v.out) || null;
export async function checkIn(memberId, note) { const v = { id: S.newId(), memberId, date: L.today(), in: L.nowTime(), out: null, by: device.name, note: note || '' }; await S.commit([['visits', v]]); return v; }
export async function checkOut(visitId) { const v = S.get('visits', visitId); await S.commit([['visits', { ...v, out: L.nowTime() }]]); }

// ---------- everything else ----------
export async function saveMember(m) { await run([['members', { ...m, mobile: L.cleanMobile(m.mobile) }], logRow(`Details changed: ${m.name} (${m.code})`, m.id)]); }
export const save = (coll, r) => S.commit([[coll, { ...r, id: r.id || S.newId() }]]);
export const remove = (coll, id, text) => S.commit([[coll, { ...S.get(coll, id), x: 1 }], ...(text ? [logRow(text)] : [])]);
export const reminded = (coll, id, kind) => { const r = S.get(coll, id); return S.commit([[coll, { ...r, sent: { ...(r.sent || {}), [kind]: L.today() } }]]); };

/**
 * Two devices that were offline can give the same member number, or take the same bill letter. After a sync the later one
 * gets the next free number. Every device works this out in the same way, so they all agree. Returns what was changed.
 */
export async function settle() {
  const taken = new Set(), ops = [], out = [], older = (a, b) => a.c - b.c || (a.id < b.id ? -1 : 1); let n = +nextCode();
  for (const m of S.all('members').sort(older)) {
    if (!taken.has(m.code)) { taken.add(m.code); continue; }
    const code = String(n++); out.push({ name: m.name, from: m.code, to: code });
    ops.push(['members', { ...m, code }], ['log', { ...logRow(`Member number changed: ${m.name}, ${m.code} to ${code} (two devices gave the same number)`, m.id)[1], id: `code-${m.id}-${code}` }]);
    for (const i of billsOf(m.id)) if (i.cust.code === m.code) ops.push(['invoices', { ...i, cust: { ...i.cust, code } }]);
  }
  if (ops.length) await S.commit(ops);
  const me = S.get('devices', device.id);
  if (me && S.all('devices').some(d => d.id !== me.id && d.letter === me.letter && older(d, me) < 0)) await claimLetter(me.name);
  return out;
}
/** Bill numbers used twice. It can only happen when two devices made bills before sync was turned on. */
export function sameNumbers() {
  const by = new Map(); for (const i of S.all('invoices')) by.set(i.no, [...(by.get(i.no) || []), i]);
  return [...by.values()].filter(l => l.length > 1);
}
export const words = L.inWords;
/** All money rows between two dates: money in, refunds, expenses. Adjusted and removed entries are left out. */
export function moneyBetween(a, b) {
  const on = r => r.date >= a && r.date <= b, pays = S.all('payments').filter(p => on(p) && !p.void && !p.adj && p.kind !== 'waive');
  const inn = pays.filter(p => p.kind !== 'refund'), out = pays.filter(p => p.kind === 'refund'), spend = S.all('expenses').filter(on), sum = x => L.r2(x.reduce((s, r) => s + r.amount, 0));
  return { inn, out, spend, in: sum(inn), refund: sum(out), spent: sum(spend), net: L.r2(sum(inn) - sum(out) - sum(spend)) };
}
