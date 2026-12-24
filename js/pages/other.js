// Enquiries and expenses.
import * as S from '../store.js';
import * as L from '../logic.js';
import * as O from '../ops.js';
import { acts, go } from '../actions.js';
import { html, $, field, pills, btn, link, icon, ds, dt, inr, num, plural, ask, sure, toast, empty, MODES, waBtn, monthName, csv, download } from '../ui.js';

const ST = ['New', 'Follow up', 'Joined', 'Not interested']; let lk = 'open';
const leadForm = l => ask({
  title: l.id ? 'Edit enquiry' : 'New enquiry',
  body: html`<div class="grid">${field('Name', 'name', l.name, { req: true, cls: 'w2' })}${field('Mobile', 'mobile', l.mobile, { req: true, type: 'tel', pre: '+91', attr: 'inputmode="numeric"' })}${pills('Gender', 'gender', ['Male', 'Female', 'Other'], l.gender)}${field('Interested in', 'interest', l.interest, { options: [['', 'Not sure'], ...O.plans().map(p => p.name), 'Personal training'] })}${field('Heard from', 'source', l.source, { options: [['', 'Not asked'], ...O.cfg().sources] })}${field('Call again on', 'next', l.next || L.addDays(L.today(), 2), { type: 'date' })}${field('Status', 'status', l.status || 'New', { options: ST })}${field('Note', 'note', l.note, { type: 'area', cls: 'w3' })}</div>`,
  onSubmit: async v => { if (!L.okMobile(v.mobile)) throw new Error('Mobile number should be 10 digits, starting with 6, 7, 8 or 9.'); await O.save('leads', { date: L.today(), ...l, ...v, mobile: L.cleanMobile(v.mobile) }); toast('Saved.', 'ok'); },
});
export const leads = {
  title: 'Enquiries', sub: () => 'People who asked but have not joined yet', actions: () => btn('New enquiry', 'lead', { icon: 'plus', kind: 'pri' }),
  render(_, q) {
    if (q.f) lk = q.f; const all = S.all('leads'), open = l => ['New', 'Follow up'].includes(l.status), D = L.today(), r = all.filter(l => (lk === 'open' ? open(l) : lk === 'joined' ? l.status === 'Joined' : lk === 'no' ? l.status === 'Not interested' : true)).sort((a, b) => ((a.next || '9') < (b.next || '9') ? -1 : 1));
    return html`<nav class="tabsx">${[['open', 'To follow up', all.filter(open).length], ['joined', 'Joined', all.filter(l => l.status === 'Joined').length], ['no', 'Not interested', all.filter(l => l.status === 'Not interested').length]].map(([k, t, n]) => html`<a href="#/leads?f=${k}" class="${k === lk ? 'on' : ''}">${t} <i>${num(n)}</i></a>`)}</nav>
    <div class="card flush">${r.length ? html`<table class="tb"><thead><tr><th>Name</th><th>Interested in</th><th>Call on</th><th>Note</th><th></th></tr></thead><tbody>${r.map(l => html`<tr><td><b>${l.name}</b><br><small>${l.mobile}${l.source ? `, ${l.source}` : ''}</small></td><td data-l="Wants">${l.interest || '–'}</td><td data-l="Call on">${l.next ? html`<span class="${open(l) && l.next <= D ? 'badt' : ''}">${ds(l.next)}</span>` : '–'}</td><td data-l="Note">${l.note || '–'}</td><td class="r">${open(l) ? html`${waBtn('lead', l, { coll: 'leads' })}${link('Join', '#/join?lead=' + l.id, { small: true, kind: 'pri' })}` : l.memberId ? link('Profile', '#/member/' + l.memberId, { small: true }) : ''}${btn('', 'lead', { id: l.id, small: true, icon: 'edit', title: 'Edit enquiry' })}</td></tr>`)}</tbody></table>` : empty('No enquiries here', 'Save the name and mobile of everyone who asks about fees, and call them back.', btn('New enquiry', 'lead', { icon: 'plus', kind: 'pri' }))}</div>`;
  },
};
let em = '';
const spendForm = x => ask({
  title: x.id ? 'Edit expense' : 'New expense',
  body: html`<div class="grid">${field('Amount', 'amount', x.amount, { type: 'number', pre: '₹', req: true, attr: 'min="1" step="0.01" inputmode="decimal"' })}${field('Date', 'date', x.date || L.today(), { type: 'date', req: true })}${field('For', 'cat', x.cat, { options: O.cfg().spends, req: true })}${pills('Paid by', 'mode', MODES, x.mode || 'Cash', { cls: 'w2' })}${field('Paid to', 'to', x.to)}${field('Note', 'note', x.note, { cls: 'w2' })}</div>`,
  onSubmit: async v => { await O.save('expenses', { ...x, ...v, amount: L.r2(+v.amount) }); toast('Saved.', 'ok'); },
});
export const expenses = {
  title: 'Expenses', owner: true, actions: () => html`${btn('Excel file', 'ecsv', { icon: 'down' })}${btn('New expense', 'spend', { icon: 'plus', kind: 'pri' })}`,
  render() {
    const now = L.today().slice(0, 7); em = em || now; const all = S.all('expenses'), ms = [...new Set([now, ...all.map(e => e.date.slice(0, 7))])].sort().reverse(), r = all.filter(e => e.date.startsWith(em)).sort((a, b) => (a.date < b.date ? 1 : -1)), by = {}; r.forEach(e => (by[e.cat] = (by[e.cat] || 0) + e.amount)); const tot = r.reduce((s, e) => s + e.amount, 0);
    return html`<div class="tools"><select data-chg="emonth" aria-label="Month">${ms.map(m => html`<option value="${m}" ${m === em ? html`selected` : ''}>${monthName(m)}</option>`)}</select><p class="big">Total <b>${inr(tot)}</b></p></div>${Object.keys(by).length ? html`<div class="split">${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => html`<div><span>${k}</span><b>${inr(v)}</b></div>`)}</div>` : ''}
    <div class="card flush">${r.length ? html`<table class="tb"><thead><tr><th>Date</th><th>For</th><th>Paid to</th><th>By</th><th class="r">Amount</th><th></th></tr></thead><tbody>${r.map(e => html`<tr><td>${ds(e.date)}</td><td><b>${e.cat}</b>${e.note ? html`<br><small>${e.note}</small>` : ''}</td><td data-l="Paid to">${e.to || '–'}</td><td data-l="By">${e.mode}</td><td class="r"><b>${inr(e.amount)}</b></td><td class="r">${btn('', 'spend', { id: e.id, small: true, icon: 'edit', title: 'Edit' })}${btn('', 'delspend', { id: e.id, small: true, icon: 'trash', title: 'Delete' })}</td></tr>`)}</tbody></table>` : empty('No expenses in this month', 'Add rent, salary, electricity and repairs to see the real profit in Reports.', btn('New expense', 'spend', { icon: 'plus', kind: 'pri' }))}</div>`;
  },
  csv() { const r = S.all('expenses').sort((a, b) => (a.date < b.date ? -1 : 1)); download(`Expenses ${L.today()}.csv`, csv([['Date', 'For', 'Paid to', 'By', 'Amount', 'Note'], ...r.map(e => [dt(e.date), e.cat, e.to, e.mode, e.amount, e.note])]), 'text/csv'); return r.length; },
};
export const setMonth = v => { em = v; };
Object.assign(acts, {
  lead: id => leadForm(id ? S.get('leads', id) : {}), spend: id => spendForm(id ? S.get('expenses', id) : {}),
  async delspend(id) { const e = S.get('expenses', id); if (await sure('Delete this expense?', `${e.cat}, ${inr(e.amount)} on ${dt(e.date)}.`, 'Delete')) { await O.remove('expenses', id, `Expense deleted: ${e.cat} ₹${e.amount}`); toast('Deleted.'); } },
});
export { go, icon, plural };
