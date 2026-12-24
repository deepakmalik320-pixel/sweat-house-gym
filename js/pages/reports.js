import * as S from '../store.js';
import * as L from '../logic.js';
import * as O from '../ops.js';
import { html, $, link, btn, icon, dt, ds, tm, inr, num, plural, csv, download, monthName, empty } from '../ui.js';

const r = { p: 'month', a: '', b: '', day: '' };
function range() {
  const D = L.today(), m = D.slice(0, 7) + '-01', lm = L.addDays(m, -1);
  return { today: [D, D], month: [m, D], last: [lm.slice(0, 7) + '-01', lm], year: [L.fyStart(D), D], custom: [r.a || m, r.b || D] }[r.p];
}
const TABS = [['', 'Overview'], ['day', 'Day book'], ['gst', 'GST'], ['log', 'Activity']];
const nav = t => html`<nav class="tabsx" aria-label="Reports">${TABS.map(([k, n]) => html`<a href="#/reports${k ? '/' + k : ''}" class="${k === t ? 'on' : ''}">${n}</a>`)}</nav>`;
const picker = () => html`<div class="tools"><select data-chg="rp" aria-label="Period">${[['today', 'Today'], ['month', 'This month'], ['last', 'Last month'], ['year', 'This financial year'], ['custom', 'Choose dates']].map(([k, t]) => html`<option value="${k}" ${k === r.p ? html`selected` : ''}>${t}</option>`)}</select>${r.p === 'custom' ? html`<label class="dates">From <input type="date" data-chg="ra" value="${range()[0]}"></label><label class="dates">To <input type="date" data-chg="rb" value="${range()[1]}"></label>` : html`<span class="meta">${dt(range()[0])} to ${dt(range()[1])}</span>`}</div>`;
const stat = (n, t, s, k) => html`<div class="tile ${k || ''}"><b>${n}</b><span>${t}</span><small>${s || ''}</small></div>`;
const count = (list, k) => { const o = {}; list.forEach(x => (o[k(x)] = (o[k(x)] || 0) + 1)); return Object.entries(o).sort((a, b) => b[1] - a[1]); };

/** Bars, one colour, one measure. Hover or tab to a bar for its numbers; the table below holds the same data. */
function bars(rows, title, fmt) {
  const max = Math.max(1, ...rows.map(x => x.v));
  return html`<figure class="chart"><figcaption>${title}</figcaption><div class="bars" style="--n:${rows.length}">${rows.map(x => html`<div class="bc" tabindex="0" aria-label="${`${x.long || x.l}: ${fmt(x.v)}`}"><i style="height:${(x.v / max * 100).toFixed(1)}%"></i>${x.v === max && x.v ? html`<em>${fmt(x.v)}</em>` : ''}<span class="tip">${x.long || x.l}<b>${fmt(x.v)}</b></span></div>`)}</div><div class="bl" style="--n:${rows.length}">${rows.map((x, i) => html`<span>${rows.length > 14 && i % 2 ? '' : x.l}</span>`)}</div></figure>`;
}
const table = (head, rows, cls = '') => html`<table class="tb plain ${cls}"><thead><tr>${head.map((h, i) => html`<th class="${i ? 'r' : ''}">${h}</th>`)}</tr></thead><tbody>${rows.map(x => html`<tr>${x.map((c, i) => html`<td class="${i ? 'r' : ''}">${c}</td>`)}</tr>`)}</tbody></table>`;

function overview() {
  const [a, b] = range(), on = d => d >= a && d <= b, m = O.moneyBetween(a, b), bills = S.all('invoices').filter(i => !i.cancelled && on(i.date)), ps = S.all('periods').filter(p => !p.cancelled), sold = ps.filter(p => { const i = S.get('invoices', p.inv); return i && on(i.date); });
  const left = O.members().filter(x => x.exit && on(x.exit.date)), due = O.members().reduce((s, x) => s + O.memberDue(x.id), 0), joined = sold.filter(p => ['new', 'rejoin'].includes(p.type)).length, ren = sold.filter(p => ['renewal', 'upgrade'].includes(p.type)).length;
  const ended = O.members().filter(x => { const R = L.resolve(O.periodsOf(x.id), L.today()); return R.some(p => !p.p.ended && on(p.end) && p.end < L.today()); }).length, back = O.members().filter(x => { const R = L.resolve(O.periodsOf(x.id), L.today()), e = R.filter(p => !p.p.ended && on(p.end) && p.end < L.today()).at(-1); return e && R.some(p => p.start > e.end); }).length;
  const D = L.today(), months = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(+D.slice(0, 4), +D.slice(5, 7) - 12 + i, 1)).toISOString().slice(0, 7); return { l: monthName(d).slice(0, 3), long: monthName(d), k: d, v: 0, s: 0 }; });
  for (const p of S.all('payments')) if (!p.void && !p.adj && p.kind !== 'waive') { const x = months.find(q => p.date.startsWith(q.k)); if (x) x.v += p.kind === 'refund' ? -p.amount : p.amount; } for (const e of S.all('expenses')) { const x = months.find(q => e.date.startsWith(q.k)); if (x) x.s += e.amount; }
  const vis = S.all('visits').filter(v => on(v.date)), days = new Set(vis.map(v => v.date)).size, hrs = Array.from({ length: 19 }, (_, i) => ({ l: tm(`${i + 4}:00`).replace(':00', '').replace(' ', ''), long: `${tm(`${i + 4}:00`)} to ${tm(`${i + 5}:00`)}`, v: 0 })); vis.forEach(v => { const h = +v.in.slice(0, 2) - 4; if (hrs[h]) hrs[h].v++; });
  const plan = {}; sold.forEach(p => { const x = (plan[p.plan] = plan[p.plan] || [0, 0]); x[0]++; x[1] += p.net; }); const mode = {}; m.inn.forEach(p => (mode[p.mode] = (mode[p.mode] || 0) + p.amount));
  return html`${picker()}<div class="tiles">${stat(inr(m.in), 'Collected', Object.entries(mode).map(([k, v]) => `${k} ${inr(v)}`).join(', '))}${stat(inr(m.spent), 'Expenses', plural(m.spend.length, 'entry', 'entries'))}${stat(inr(m.net), 'Left after expenses', m.refund ? `${inr(m.refund)} returned to members` : '', m.net < 0 ? 'bad' : '')}${stat(inr(bills.reduce((s, i) => s + i.total, 0)), 'Billed', plural(bills.length, 'bill'))}${stat(inr(due), 'Fees due now', 'All dates', due ? 'warn' : '')}</div>
    <div class="cols"><section class="card wide">${bars(months, 'Collected in each month, after refunds', inr)}<details class="more"><summary>See as a table</summary>${table(['Month', 'Collected', 'Expenses', 'Left'], months.slice().reverse().map(x => [x.long, inr(x.v), inr(x.s), inr(x.v - x.s)]))}</details></section>
    <section class="card"><h2>Members</h2><dl class="info"><div><dt>Joined</dt><dd>${num(joined)}</dd></div><div><dt>Renewed</dt><dd>${num(ren)}</dd></div><div><dt>Left</dt><dd>${num(left.length)}</dd></div><div><dt>Plans that ended</dt><dd>${num(ended)}</dd></div><div><dt>Of these, renewed</dt><dd>${num(back)}${ended ? ` (${Math.round(back / ended * 100)}%)` : ''}</dd></div></dl>${left.length ? html`<h3 class="subh">Why they left</h3>${table(['Reason', 'Members'], count(left, x => x.exit.reason || 'Not given').map(([k, v]) => [k, num(v)]))}` : ''}</section>
    <section class="card"><h2>Plans sold</h2>${Object.keys(plan).length ? table(['Plan', 'Sold', 'Amount'], Object.entries(plan).sort((x, y) => y[1][1] - x[1][1]).map(([k, v]) => [k, num(v[0]), inr(v[1])])) : html`<p class="none">Nothing sold in these dates.</p>`}</section>
    <section class="card wide">${vis.length ? html`${bars(hrs, `When members come: ${num(vis.length)} visits on ${plural(days, 'day')}`, num)}` : html`<h2>When members come</h2><p class="none">No check-ins in these dates.</p>`}</section></div>`;
}
function daybook() {
  const D = r.day || L.today(), m = O.moneyBetween(D, D), sum = (l, k) => l.filter(x => x.mode === k).reduce((s, x) => s + x.amount, 0), modes = ['Cash', 'UPI', 'Card', 'Bank'];
  const all = [...m.inn.map(p => ({ t: p.time, a: p.name, b: `${(S.get('invoices', p.inv) || {}).no || ''}`, m: p.mode, v: p.amount })), ...m.out.map(p => ({ t: p.time, a: p.name, b: 'Returned', m: p.mode, v: -p.amount })), ...m.spend.map(e => ({ t: '', a: e.cat + (e.to ? `, ${e.to}` : ''), b: 'Expense', m: e.mode, v: -e.amount }))];
  return html`<div class="tools"><button type="button" class="btn sm" data-act="dshift" data-v="-1" aria-label="Day before">${icon('back')}</button><input type="date" data-chg="rday" value="${D}" max="${L.today()}" aria-label="Day"><button type="button" class="btn sm flip" data-act="dshift" data-v="1" aria-label="Day after">${icon('back')}</button><p class="big">Cash that should be in the drawer from this day <b>${inr(sum(m.inn, 'Cash') - sum(m.out, 'Cash') - sum(m.spend, 'Cash'))}</b></p></div>
    <section class="card">${table(['', ...modes, 'Total'], [['Received', ...modes.map(k => inr(sum(m.inn, k))), html`<b>${inr(m.in)}</b>`], ['Returned', ...modes.map(k => inr(sum(m.out, k))), html`<b>${inr(m.refund)}</b>`], ['Expenses', ...modes.map(k => inr(sum(m.spend, k))), html`<b>${inr(m.spent)}</b>`]])}</section>
    <div class="card flush">${all.length ? html`<table class="tb"><thead><tr><th>Time</th><th>Name</th><th>Bill</th><th>By</th><th class="r">Amount</th></tr></thead><tbody>${all.map(x => html`<tr><td>${tm(x.t) || '–'}</td><td><b>${x.a}</b></td><td data-l="Bill">${x.b}</td><td data-l="By">${x.m}</td><td class="r ${x.v < 0 ? 'badt' : ''}">${inr(x.v)}</td></tr>`)}</tbody></table>` : empty('No money entries on this day', '')}</div>`;
}
function gst() {
  const s = O.cfg(), [a, b] = range(), on = i => i.date >= a && i.date <= b, all = S.all('invoices').filter(on), good = all.filter(i => !i.cancelled), fyA = L.fyStart(L.today()), turn = S.all('invoices').filter(i => !i.cancelled && i.date >= fyA).reduce((x, i) => x + (i.mode === 'regular' ? i.taxable : i.total), 0) - S.all('notes').filter(n => n.date >= fyA).reduce((x, n) => x + n.taxable, 0), LIM = 2000000;
  const meter = html`<section class="card"><h2>Turnover this financial year</h2><p class="big"><b>${inr(Math.round(turn))}</b> of ${inr(LIM)}</p><span class="bar meter"><i class="u" style="width:${Math.min(100, turn / LIM * 100).toFixed(1)}%"></i></span><p class="none">${s.gstMode === 'none' ? 'GST registration is needed when yearly turnover of all your businesses on the same PAN crosses ₹20 lakh (services).' : 'Turnover from this app only. Add other businesses on the same PAN.'}</p></section>`;
  const two = O.sameNumbers(), twice = two.length ? html`<section class="card"><h2 class="badt">Same bill number twice</h2><p>${two.map(l => `${l[0].no}: ${l.map(i => i.cust.name).join(' and ')}`).join('; ')}. Two devices made bills before sync was turned on. Cancel one of each and make it again.</p></section>` : '';
  if (s.gstMode === 'none') return html`${twice}${meter}<section class="card"><h2>GST is off</h2><p>Bills are made without GST. When you register, choose it in Settings and new bills will carry GST.</p>${link('Billing and GST settings', '#/settings/billing', { icon: 'gear' })}</section>`;
  const reg = good.filter(i => i.mode === 'regular'), notes = S.all('notes').filter(n => on(n)), sum = (l, k) => L.r2(l.reduce((x, i) => x + i[k], 0)), b2b = reg.filter(i => i.cust.gstin), items = reg.flatMap(i => i.items), group = (l, key) => { const o = {}; l.forEach(i => { const k = key(i), x = (o[k] = o[k] || { k, n: 0, taxable: 0, cgst: 0, sgst: 0, total: 0 }); x.n++; for (const f of ['taxable', 'cgst', 'sgst', 'total']) x[f] = L.r2(x[f] + i[f]); }); return Object.values(o).sort((x, y) => (x.k < y.k ? -1 : 1)); };
  const row = x => [x.k, num(x.n), inr(x.taxable), inr(x.cgst), inr(x.sgst), inr(x.total)], H = t => [t, 'Lines', 'Taxable', 'CGST', 'SGST', 'Total'], b2c = reg.filter(i => !i.cust.gstin).flatMap(i => i.items);
  const series = (l, t) => { const o = {}; l.forEach(i => { const k = i.no.replace(/\d+$/, ''); (o[k] = o[k] || []).push(i); }); return Object.values(o).map(x => { x.sort((p, q) => (p.no < q.no ? -1 : 1)); const c = x.filter(i => i.cancelled).length; return [t, x[0].no, x.at(-1).no, num(x.length), num(c), num(x.length - c)]; }); };
  return html`${picker()}${twice}<div class="tiles">${stat(inr(sum(reg, 'taxable')), 'Taxable value', plural(reg.length, 'bill'))}${stat(inr(sum(reg, 'cgst')), 'CGST', '')}${stat(inr(sum(reg, 'sgst')), 'SGST', '')}${stat(inr(L.r2(sum(notes, 'cgst') + sum(notes, 'sgst'))), 'Tax in credit notes', plural(notes.length, 'note'))}${stat(inr(L.r2(sum(reg, 'cgst') + sum(reg, 'sgst') - sum(notes, 'cgst') - sum(notes, 'sgst'))), 'Net tax to pay', 'Before any other credit')}</div>
    <div class="row">${btn('GST register (Excel)', 'gstcsv', { icon: 'down' })}</div>
    <section class="card"><h2>Business customers (B2B)</h2>${b2b.length ? table(['Bill', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'Total'], b2b.map(i => [`${i.no}, ${ds(i.date)}, ${i.cust.name}`, i.cust.gstin, inr(i.taxable), inr(i.cgst), inr(i.sgst), inr(i.total)])) : html`<p class="none">None in these dates.</p>`}</section>
    <section class="card"><h2>Other customers (B2C), by rate</h2>${b2c.length ? table(H('Rate'), group(b2c, i => `${i.rate}%`).map(row)) : html`<p class="none">None in these dates.</p>`}</section>
    <section class="card"><h2>By HSN or SAC</h2>${items.length ? table(H('Code'), group(items, i => `${i.sac || 'No code'}, ${i.rate}%`).map(row)) : html`<p class="none">None in these dates.</p>`}</section>
    <section class="card"><h2>Credit notes</h2>${notes.length ? table(['Note', 'Bill', 'Taxable', 'CGST', 'SGST', 'Total'], notes.map(n => [`${n.no}, ${ds(n.date)}`, n.invNo, inr(n.taxable), inr(n.cgst), inr(n.sgst), inr(n.total)])) : html`<p class="none">None in these dates.</p>`}</section>
    <section class="card"><h2>Documents issued</h2>${table(['Type', 'From', 'To', 'Total', 'Cancelled', 'Net'], [...series(all, 'Bills'), ...series(notes, 'Credit notes')])}</section>${meter}`;
}
function log() {
  const l = S.all('log').sort((a, b) => b.c - a.c).slice(0, 300);
  return html`<div class="card flush">${l.length ? html`<table class="tb"><thead><tr><th>When</th><th>What</th><th>Device</th></tr></thead><tbody>${l.map(x => html`<tr><td>${ds(x.date)}, ${tm(x.time)}</td><td>${x.memberId && S.get('members', x.memberId) ? html`<a href="#/member/${x.memberId}">${x.text}</a>` : x.text}</td><td data-l="Device">${x.by || '–'}</td></tr>`)}</tbody></table>` : empty('Nothing here yet', '')}</div>`;
}
export default {
  title: 'Reports', owner: true,
  render: t => html`${nav(t || '')}${{ day: daybook, gst, log }[t] ? { day: daybook, gst, log }[t]() : overview()}`,
  set(k, v) { if (k === 'rp') r.p = v; if (k === 'ra') r.a = v; if (k === 'rb') r.b = v; if (k === 'rday') r.day = v; },
  shift(n) { const d = L.addDays(r.day || L.today(), n); if (d <= L.today()) r.day = d; },
  gstcsv() {
    const [a, b] = range(), on = i => i.date >= a && i.date <= b, out = [['Document', 'No', 'Date', 'Customer', 'GSTIN', 'Against bill', 'HSN/SAC', 'Rate %', 'Taxable', 'CGST', 'SGST', 'Total', 'Status']];
    for (const i of S.all('invoices').filter(on).sort((x, y) => (x.no < y.no ? -1 : 1))) for (const l of i.items) out.push(['Bill', i.no, dt(i.date), i.cust.name, i.cust.gstin, '', l.sac, l.rate, l.taxable, l.cgst, l.sgst, l.total, i.cancelled ? 'Cancelled' : '']);
    for (const n of S.all('notes').filter(on)) out.push(['Credit note', n.no, dt(n.date), n.name, (S.get('invoices', n.inv) || { cust: {} }).cust.gstin, n.invNo, '', '', -n.taxable, -n.cgst, -n.sgst, -n.total, '']);
    download(`GST register ${a} to ${b}.csv`, csv(out), 'text/csv'); return out.length - 1;
  },
};
