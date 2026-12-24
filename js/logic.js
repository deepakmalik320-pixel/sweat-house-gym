// Membership, pause, exit and billing rules. No screen or storage code here, so every rule can be tested on its own.
// Dates are 'YYYY-MM-DD' text. A membership's end date is the last day the member can train.

// ---------- dates ----------
export const toN = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
export const fromN = n => new Date(n * 864e5).toISOString().slice(0, 10);
export const addDays = (s, n) => fromN(toN(s) + n);
export const diff = (a, b) => toN(b) - toN(a);
export const maxDate = (a, b) => (a > b ? a : b);
const pad = n => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 24 Dec 2026, and ₹1,986, for sentences. */
export const say = d => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
export const rs = n => '₹' + (+n || 0).toLocaleString('en-IN');
export const clock = { now: () => new Date() };   // the sample data moves this clock; the real app never does
export const today = () => { const d = clock.now(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const nowTime = () => { const d = clock.now(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** Last day of a plan. 24 Dec + 1 month = 23 Jan. 31 Jan + 1 month = 28 Feb (no 31 Feb, so the month's last day). */
export function periodEnd(start, n, unit = 'month') {
  if (unit === 'day') return addDays(start, n - 1);
  const [y, m, d] = start.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const ty = first.getUTCFullYear(), tm = first.getUTCMonth();
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return d > last ? `${ty}-${pad(tm + 1)}-${pad(last)}` : addDays(`${ty}-${pad(tm + 1)}-${pad(d)}`, -1);
}
export function ageOn(dob, on) {
  if (!dob) return null;
  const a = dob.split('-').map(Number), b = on.split('-').map(Number);
  return b[0] - a[0] - (b[1] < a[1] || (b[1] === a[1] && b[2] < a[2]) ? 1 : 0);
}
/** Indian financial year of a date: '2026-12-24' gives '26-27'. */
export function fy(date) {
  const y = +date.slice(0, 4), m = +date.slice(5, 7), a = m >= 4 ? y : y - 1;
  return `${pad(a % 100)}-${pad((a + 1) % 100)}`;
}
export const fyStart = date => `${+date.slice(5, 7) >= 4 ? +date.slice(0, 4) : +date.slice(0, 4) - 1}-04-01`;

// ---------- memberships ----------
export const pauseDays = (z, D) => (z.to ? diff(z.from, z.to) + 1 : D >= z.from ? diff(z.from, D) + 1 : 0);

/**
 * Work out the real dates of a member's memberships on day D.
 * Paused days and free extra days push the end forward. A renewal taken in advance (p.after) starts the day after
 * the earlier one really ends, so it moves too when the earlier one is paused.
 */
export function resolve(periods, D) {
  const seen = {};
  return periods.filter(p => !p.cancelled && !p.x)
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : (a.c || 0) - (b.c || 0)))
    .map(p => {
      const prev = p.after && seen[p.after];
      const start = prev && !prev.p.ended ? addDays(prev.end, 1) : p.start;
      const base = addDays(periodEnd(p.start, p.n, p.unit), diff(p.start, start));   // keep the days that were sold, moved as a whole
      const paused = (p.pauses || []).reduce((s, z) => s + pauseDays(z, D), 0);
      const extra = (p.adj || []).reduce((s, a) => s + a.days, 0);
      const full = addDays(base, paused + extra);
      const end = p.ended && p.ended < full ? p.ended : full;
      return (seen[p.id] = { p, start, base, end, full, paused, extra, days: diff(start, base) + 1, open: (p.pauses || []).find(z => !z.to) || null });
    });
}

/** Where a member stands on day D: active, soon, paused, expired, upcoming, left or none. */
export function statusOf(member, periods, D, soon = 7) {
  const R = resolve(periods, D);
  const past = R.filter(r => r.start <= D);
  const last = past.at(-1) || null, next = R.find(r => r.start > D && !r.p.ended) || null;
  const cur = past.filter(r => D <= r.end).at(-1) || null;
  const s = { key: 'none', R, cur, last, next, till: null, left: null, since: null, pause: null, tail: null };
  if (member && member.exit) return { ...s, key: 'left', since: diff(member.exit.date, D) };
  if (!R.length) return s;
  if (cur) {
    let tail = cur;
    for (const r of R) if (r.start === addDays(tail.end, 1)) tail = r;
    s.tail = tail; s.till = tail.end; s.left = diff(D, tail.end);
    s.pause = (cur.p.pauses || []).find(z => z.from <= D && (!z.to || D <= z.to)) || null;
    s.key = s.pause ? 'paused' : s.left <= soon ? 'soon' : 'active';
    return s;
  }
  if (next && !last) return { ...s, key: 'upcoming', till: next.end, left: diff(D, next.start), tail: R.at(-1) };
  if (next) return { ...s, key: 'upcoming', till: next.end, left: diff(D, next.start), tail: R.at(-1) };
  return { ...s, key: 'expired', till: last.end, since: diff(last.end, D), tail: last };
}

/** Can this membership be paused for these days? Errors stop it; warnings can be accepted. */
export function checkPause(r, from, to, D, allowed) {
  const errors = [], warnings = [];
  if (!from) errors.push('Choose the first day of the pause.');
  if (to && from && to < from) errors.push('The last day is before the first day.');
  if (from && from < r.start) errors.push('The pause starts before this membership starts.');
  if (from && from > r.end) errors.push('The pause starts after this membership ends.');
  for (const z of r.p.pauses || []) {
    const a = z.from, b = z.to || '9999-12-31', e = to || '9999-12-31';
    if (from && from <= b && e >= a) { errors.push('These days overlap another pause.'); break; }
  }
  const days = from && to && to >= from ? diff(from, to) + 1 : null;
  if (allowed != null && days != null) {
    const used = (r.p.pauses || []).reduce((s, z) => s + pauseDays(z, D), 0);
    if (used + days > allowed) warnings.push(allowed ? `This plan allows ${allowed} pause days. ${used} used already, so this goes ${used + days - allowed} over.` : 'This plan does not include pause days.');
  }
  return { errors, warnings, days, newEnd: days != null ? addDays(r.end, days) : null };
}
/** End an open pause: the member trains again from day `on`. */
export function resumePauses(pauses, on) {
  return pauses.map(z => {
    const running = !z.to || (z.from <= on && on <= z.to);
    if (!running) return z;
    return on <= z.from ? null : { ...z, to: addDays(on, -1) };
  }).filter(Boolean);
}
/** When can a renewal start? */
export function renewStart(st, D, grace = 0) {
  if (st.key === 'left' || !st.tail) return { date: D, after: null, why: 'today' };
  if (st.cur || st.key === 'upcoming') return { date: addDays(st.tail.end, 1), after: st.tail.p.id, why: 'after' };
  if (st.since <= grace) return { date: addDays(st.till, 1), after: null, why: 'continue' };
  return { date: D, after: null, why: 'today' };
}
/** Value of the days a member will not use if `last` is the last day. */
export function unusedValue(R, last, D) {
  let days = 0, value = 0; const lines = [];
  for (const r of R) {
    if (r.p.ended) continue;
    const u = r.start > last ? r.days : Math.min(r.days, Math.max(0, diff(last, r.end)));
    if (!u) continue;
    const v = Math.round((r.p.net || 0) * u / r.days);
    days += u; value += v; lines.push({ id: r.p.id, days: u, value: v });
  }
  return { days, value, lines };
}

// ---------- money ----------
export const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Bill totals. items: [{desc, sub, sac, qty, price, disc, rate}]
 * mode: 'none' (not registered), 'regular' (CGST + SGST), 'composition' (bill of supply, no tax shown).
 * A gym's place of supply is where the gym is, so tax is always CGST + SGST and never IGST.
 */
export function billTotals(items, mode, inclusive) {
  let taxable = 0, cgst = 0, sgst = 0, gross = 0, disc = 0;
  const lines = items.map(i => {
    const list = r2((+i.price || 0) * (+i.qty || 1)), d = Math.min(list, r2(+i.disc || 0)), amt = r2(list - d);
    let half = 0, base = amt; const rate = mode === 'regular' ? +i.rate || 0 : 0;
    if (rate) {
      half = r2((inclusive ? amt * 100 / (100 + rate) : amt) * rate / 200);
      base = inclusive ? r2(amt - 2 * half) : amt;
    }
    const total = r2(base + 2 * half);
    gross += list; disc += d; taxable += base; cgst += half; sgst += half;
    return { ...i, qty: +i.qty || 1, price: +i.price || 0, disc: d, rate, taxable: base, cgst: half, sgst: half, total };
  });
  const exact = r2(taxable + cgst + sgst), total = Math.round(exact);
  return { lines, gross: r2(gross), disc: r2(disc), taxable: r2(taxable), cgst: r2(cgst), sgst: r2(sgst), round: r2(total - exact), total };
}
/** Split an amount that includes tax in the same proportion as the bill it came from. */
export function splitLike(inv, amount) {
  if (!inv || !inv.total || !(inv.cgst + inv.sgst)) return { taxable: amount, cgst: 0, sgst: 0 };
  const half = r2(inv.cgst * amount / inv.total);
  return { taxable: r2(amount - 2 * half), cgst: half, sgst: half };
}
/** Next number in a series such as TSH/26-27/0001. Cancelled numbers stay used, as GST rules need. */
export function nextNo(existing, prefix, date, letter = '') {
  const head = `${prefix}/${fy(date)}/${letter}`; let max = 0;
  for (const no of existing) if (no && no.startsWith(head)) { const t = no.slice(head.length); if (/^\d+$/.test(t)) max = Math.max(max, +t); }
  return head + String(max + 1).padStart(4, '0');
}
/** What is paid, returned, waived and still due on a bill. */
export function dues(inv, payments, notes) {
  let paid = 0, refunded = 0, waived = 0, credit = 0;
  for (const p of payments) { if (p.x || p.void) continue; if (p.kind === 'refund') refunded += p.amount; else if (p.kind === 'waive') waived += p.amount; else paid += p.amount; }
  for (const n of notes) if (!n.x) credit += n.total;
  const due = inv.cancelled ? 0 : r2(inv.total - credit - waived - (paid - refunded));
  return { paid: r2(paid), refunded: r2(refunded), waived: r2(waived), credit: r2(credit), due };
}
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = n => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
export function inWords(n) {
  n = Math.round(n); if (!n) return 'Zero';
  const parts = [[1e7, 'Crore'], [1e5, 'Lakh'], [1e3, 'Thousand'], [100, 'Hundred']], out = [];
  for (const [v, name] of parts) { const q = Math.floor(n / v); if (q) { out.push((q > 99 ? inWords(q) : two(q)) + ' ' + name); n %= v; } }
  if (n) out.push(two(n));
  return out.join(' ');
}

// ---------- checks ----------
export const cleanMobile = s => { const d = String(s || '').replace(/\D/g, ''); return d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d; };
export const okMobile = s => /^[6-9]\d{9}$/.test(cleanMobile(s));
export function okGstin(g) {
  g = String(g || '').toUpperCase().trim();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  const C = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; let sum = 0;
  for (let i = 0; i < 14; i++) { const v = C.indexOf(g[i]) * (i % 2 ? 2 : 1); sum += Math.floor(v / 36) + (v % 36); }
  return C[(36 - (sum % 36)) % 36] === g[14];
}
export const fillText = (t, v) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (v[k] == null ? '' : v[k])).replace(/[ \t]+\n/g, '\n').trim();
