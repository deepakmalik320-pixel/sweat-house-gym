import * as S from '../store.js';
import * as L from '../logic.js';
import * as O from '../ops.js';
import * as D from '../draw.js';
import { acts, show, go, drawQr } from '../actions.js';
import { html, $, $$, field, pills, btn, link, icon, dt, inr, num, plural, ask, toast, owner, empty, MODES, vals, csv, download, waUrl, message, chip } from '../ui.js';

const f = { k: 'all', q: '', from: '', to: '' };
const TITLE = { none: 'Invoice', regular: 'Tax invoice', composition: 'Bill of supply' };
const state = i => { const d = O.duesOf(i); return i.cancelled ? html`<span class="chip left">Cancelled</span>` : d.due > 0 ? html`<span class="chip ${d.paid ? 'soon' : 'expired'}">${inr(d.due)} due</span>` : html`<span class="chip active">Paid</span>`; };
function rows() {
  const q = f.q.toLowerCase();
  return S.all(f.k === 'notes' ? 'notes' : 'invoices').filter(i => (!f.from || i.date >= f.from) && (!f.to || i.date <= f.to) && (f.k === 'due' ? O.duesOf(i).due > 0 : f.k === 'cancelled' ? i.cancelled : true) && (!q || [i.no, i.name || i.cust.name, i.cust ? i.cust.mobile : '', i.invNo].some(x => String(x || '').toLowerCase().includes(q)))).sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1));
}
function table() {
  const r = rows(), note = f.k === 'notes'; $('#bcount').textContent = `${plural(r.length, note ? 'credit note' : 'bill')}, ${inr(r.filter(x => !x.cancelled).reduce((s, x) => s + x.total, 0))}`;
  $('#blist').innerHTML = String(!r.length ? empty('No bills here', f.q || f.from ? 'Change the search or the dates.' : 'A bill is made by itself when a member joins or renews.') : html`<table class="tb"><thead><tr><th>No.</th><th>Date</th><th>Name</th><th>For</th><th class="r">Total</th><th>${note ? '' : 'Status'}</th></tr></thead><tbody>${r.slice(0, 400).map(i => note ? html`<tr data-act="note" data-id="${i.id}"><td><b>${i.no}</b></td><td data-l="Date">${dt(i.date)}</td><td>${i.name}</td><td data-l="For">${i.invNo}: ${i.reason}</td><td class="r">${inr(i.total)}</td><td>${btn('', 'note', { id: i.id, icon: 'print', small: true, title: 'Open credit note' })}</td></tr>` : html`<tr data-href="#/bill/${i.id}" class="${i.cancelled ? 'void' : ''}"><td><a href="#/bill/${i.id}"><b>${i.no}</b></a></td><td data-l="Date">${dt(i.date)}</td><td>${i.cust.name}</td><td data-l="For">${i.items.map(x => x.desc.replace('Gym membership, ', '')).join(', ')}</td><td class="r"><b>${inr(i.total)}</b></td><td>${state(i)}</td></tr>`)}</tbody></table>`);
}
export const bills = {
  title: 'Bills', sub: () => html`<span id="bcount"></span>`, actions: () => html`${btn('Excel file', 'bcsv', { icon: 'down' })}${link('Other bill', '#/bill-new', { icon: 'plus', kind: 'pri' })}`,
  render(_, q) {
    if (q.f) f.k = q.f; const n = k => S.all('invoices').filter(i => (k === 'due' ? O.duesOf(i).due > 0 : k === 'cancelled' ? i.cancelled : true)).length;
    return html`<div class="tools"><label class="find">${icon('search')}<input id="bq" type="search" value="${f.q}" placeholder="Bill number, name or mobile" aria-label="Search bills"></label><label class="dates">From <input id="b1" type="date" value="${f.from}"></label><label class="dates">To <input id="b2" type="date" value="${f.to}"></label></div>
    <nav class="tabsx" aria-label="Show">${[['all', 'All', n('all')], ['due', 'Unpaid', n('due')], ['cancelled', 'Cancelled', n('cancelled')], ['notes', 'Credit notes', S.all('notes').length]].map(([k, t, c]) => html`<a href="#/bills?f=${k}" class="${k === f.k ? 'on' : ''}">${t} <i>${num(c)}</i></a>`)}</nav><div class="card flush" id="blist"></div>`;
  },
  after() { table(); $('#bq').oninput = e => { f.q = e.target.value; table(); }; $('#b1').onchange = e => { f.from = e.target.value; table(); }; $('#b2').onchange = e => { f.to = e.target.value; table(); }; },
  refresh: () => ($('#bq') === document.activeElement ? (table(), true) : false),
  csv() {
    const r = S.all('invoices').filter(i => (!f.from || i.date >= f.from) && (!f.to || i.date <= f.to)).sort((a, b) => (a.no < b.no ? -1 : 1)), out = [['Bill no', 'Date', 'Name', 'Mobile', 'GSTIN', 'For', 'Taxable', 'CGST', 'SGST', 'Round off', 'Total', 'Paid', 'Due', 'Status']];
    for (const i of r) { const d = O.duesOf(i); out.push([i.no, dt(i.date), i.cust.name, i.cust.mobile, i.cust.gstin, i.items.map(x => x.desc).join('; '), i.taxable, i.cgst, i.sgst, i.round, i.total, L.r2(d.paid - d.refunded), Math.max(0, d.due), i.cancelled ? 'Cancelled' : d.due > 0 ? 'Due' : 'Paid']); }
    download(`Bills ${L.today()}.csv`, csv(out), 'text/csv'); return r.length;
  },
};
export const bill = {
  title: 'Bill',
  render(id, q) {
    const i = S.get('invoices', id); if (!i) return empty('This bill was not found', '', link('All bills', '#/bills'));
    const d = O.duesOf(i), m = i.memberId && S.get('members', i.memberId), pays = O.paysOf(i).filter(p => !p.adj || true).sort((a, b) => (a.date < b.date ? -1 : 1)), notes = O.notesOf(i), st = m && O.statusOf(m), fresh = q.new && !i.cancelled, kind = fresh && m && O.billsOf(m.id).length === 1 ? 'welcome' : 'bill';
    const text = m ? message(kind, m, { bill: i.no, total: inr(i.total), paid: inr(L.r2(d.paid - d.refunded)), due: inr(Math.max(0, d.due)) }) : `${O.cfg().gym}: bill ${i.no}, total ${inr(i.total)}, paid ${inr(d.paid)}. Dhanyavaad!`;
    return html`${fresh ? html`<div class="banner good">${icon('check')}<p><b>Saved.</b> ${m ? html`${m.name}, member no. ${m.code}.${st.till ? ` Last day ${dt(st.till)}.` : ''}` : `Bill ${i.no} is ready.`}</p>${m ? html`${btn('Member card', 'card', { id: m.id, small: true, icon: 'card' })}${btn('Joining form', 'form', { id: m.id, small: true, icon: 'print' })}${link('Next member', '#/join', { small: true, icon: 'plus' })}` : ''}</div>` : ''}
    <div class="billv"><div class="sheet" id="sheet" aria-busy="true"></div><aside>
      <section class="card"><h2>${TITLE[i.mode]} ${i.no}</h2><p class="meta">${dt(i.date)}, ${m ? html`<a href="#/member/${m.id}">${i.cust.name}</a>` : i.cust.name}</p><p class="tot"><span>Total</span><b>${inr(i.total)}</b></p><dl><div><dt>Paid</dt><dd>${inr(L.r2(d.paid - d.refunded))}</dd></div>${d.credit ? html`<div><dt>Credit note</dt><dd>${inr(d.credit)}</dd></div>` : ''}${d.due > 0 ? html`<div class="badt"><dt>Balance due</dt><dd><b>${inr(d.due)}</b></dd></div>` : ''}</dl>
        ${i.cancelled ? html`<p class="badt"><b>Cancelled</b> on ${dt(i.cancelled.on)}: ${i.cancelled.reason}</p>` : ''}
        <div class="stack">${d.due > 0 ? btn('Collect balance', 'collectbill', { id: i.id, icon: 'wallet', kind: 'pri' }) : ''}${btn('Print', 'printbill', { id: i.id, icon: 'print', kind: d.due > 0 ? '' : 'pri' })}${btn(matchMedia('(pointer:coarse)').matches ? 'Share PDF' : 'Download PDF', 'pdfbill', { id: i.id, icon: 'down' })}${i.cust.mobile && !i.cancelled ? html`<a class="btn wa" target="_blank" rel="noopener" href="${waUrl(i.cust.mobile, text)}">${icon('wa')}<span>${kind === 'welcome' ? 'Welcome message' : 'Send on WhatsApp'}</span></a>` : ''}</div></section>
      ${pays.length || notes.length ? html`<section class="card list"><h2>Payments</h2><ul class="hist">${pays.map(p => html`<li class="${p.void ? 'void' : ''}"><div>${dt(p.date)}<br><small>${p.kind === 'refund' ? 'Returned by ' : p.kind === 'waive' ? 'Let go' : ''}${p.kind === 'waive' ? '' : p.mode}${p.ref ? `, ${p.ref}` : ''}${p.note ? `, ${p.note}` : ''}${p.void ? `, removed: ${p.void.reason}` : ''}</small></div><span class="do"><b>${p.kind === 'refund' ? '−' : ''}${inr(p.amount)}</b>${p.void || p.adj || p.kind === 'waive' ? '' : html`${btn('', 'receipt', { id: p.id, small: true, icon: 'print', title: 'Receipt' })}${i.cancelled ? '' : btn('', 'voidpay', { id: p.id, small: true, icon: 'trash', title: 'Remove wrong entry' })}`}</span></li>`)}${notes.map(n => html`<li><div>${n.no}<br><small>${n.reason}</small></div><span class="do"><b>${inr(n.total)}</b>${btn('', 'note', { id: n.id, small: true, icon: 'print', title: 'Open credit note' })}</span></li>`)}</ul></section>` : ''}
      ${i.cancelled ? '' : html`<section class="card quiet"><h2>Corrections</h2><div class="stack">${btn('Credit note or refund', 'credit', { id: i.id })}${btn('Cancel this bill', 'cancelbill', { id: i.id })}</div></section>`}</aside></div>`;
  },
  async after(id) { const i = S.get('invoices', id), box = $('#sheet'); if (!i) return; const c = await D.drawInvoice(i); c.className = 'paper'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${TITLE[i.mode]} ${i.no}, total ${inr(i.total)}`); if (box.isConnected) { box.replaceChildren(c); box.removeAttribute('aria-busy'); } },
};
Object.assign(acts, {
  async printbill(id) { D.printCanvas(await D.drawInvoice(S.get('invoices', id)), 'A5 portrait'); },
  async pdfbill(id) { const i = S.get('invoices', id); if (await D.sharePdf(await D.drawInvoice(i), 148, `Bill ${i.no.replaceAll('/', '-')}.pdf`, `Bill ${i.no}`) === 'saved') toast('PDF saved in Downloads.', 'ok'); },
  collectbill: id => acts.collect(S.get('invoices', id).memberId, id),
  async receipt(id) { const p = S.get('payments', id), m = p.memberId && S.get('members', p.memberId); await show(await D.drawReceipt(p), p.kind === 'refund' ? 'Refund slip' : 'Receipt', `Receipt ${p.no.replaceAll('/', '-')}`, 'A5 landscape', 148, m && m.mobile); },
  async note(id) { const n = S.get('notes', id); await show(await D.drawNote(n), 'Credit note', `Credit note ${n.no.replaceAll('/', '-')}`, 'A5 landscape', 148); },
  async exitslip(id) { const m = S.get('members', id); await show(await D.drawExit(m), 'Exit slip', `Exit ${m.name}`, 'A5 landscape', 148, m.mobile); },
  async voidpay(id) { if (!(await owner())) return; const p = S.get('payments', id); await ask({ title: 'Remove this payment entry?', ok: 'Remove', kind: 'bad', body: html`<p>${inr(p.amount)} on ${dt(p.date)}. Use this only when the entry was a mistake. The bill becomes unpaid again.</p>${field('Reason', 'reason', '', { req: true })}`, onSubmit: async v => { await O.voidPayment(id, v.reason); toast('Payment entry removed.', 'ok'); } }); },
  async cancelbill(id) { if (!(await owner())) return; const i = S.get('invoices', id); await ask({ title: `Cancel bill ${i.no}?`, ok: 'Cancel bill', cancel: 'Go back', kind: 'bad', body: html`<p>Use this for a wrong entry. The membership made by this bill and its payment entries are removed too. The number ${i.no} stays in the list as cancelled.</p>${field('Reason', 'reason', '', { req: true })}`, onSubmit: async v => { await O.cancelBill(id, v.reason); toast('Bill cancelled.', 'ok'); } }); },
  async credit(id) {
    if (!(await owner())) return; const i = S.get('invoices', id), d = O.duesOf(i), room = L.r2(i.total - d.credit); if (room <= 0) return toast('This bill is already fully credited.');
    await ask({ title: `Credit note on ${i.no}`, ok: 'Make credit note', body: html`<div class="grid">${field('Reduce the bill by', 'amount', '', { type: 'number', pre: '₹', req: true, attr: `min="1" max="${room}" step="0.01" inputmode="decimal"`, hint: `Up to ${inr(room)}` })}${field('Reason', 'reason', '', { req: true, cls: 'w2' })}${pills('If money goes back, by', 'mode', MODES, 'Cash', { cls: 'w2' })}</div><div class="note" id="pv"></div>`, onOpen: x => { const sh = () => { const a = +x.elements.amount.value || 0, b = L.r2(a - d.due); $('#pv', x).textContent = !a ? 'The membership dates do not change. To close a membership, use Exit.' : b > 0 ? `${inr(b)} goes back to the member.` : `The balance due becomes ${inr(-b)}.`; }; x.oninput = sh; sh(); }, onSubmit: async v => { await O.creditNote(id, +v.amount, v.reason, v.mode); toast('Credit note saved.', 'ok'); } });
  },
});

// ---------- any other bill: day pass, supplement, T-shirt ----------
let n = 0;
const line = (x = {}) => html`<div class="iline"><input name="d${++n}" list="xl" value="${x.name || ''}" placeholder="Item or service" aria-label="Item"><input name="q${n}" type="number" min="1" value="1" inputmode="numeric" aria-label="Quantity"><span class="pre"><i>₹</i><input name="p${n}" type="number" min="0" step="0.01" value="${x.price || ''}" inputmode="decimal" aria-label="Price"></span>${O.cfg().gstMode === 'regular' ? html`<span class="pre post"><input name="r${n}" type="number" min="0" max="40" step="0.01" value="${x.rate ?? O.cfg().rate}" aria-label="GST percent"><i>% GST</i></span><input name="s${n}" value="${x.sac || O.cfg().sac}" aria-label="SAC or HSN code" placeholder="HSN">` : ''}<button type="button" class="btn sm" data-rm aria-label="Remove">${icon('x')}</button></div>`;
export const billNew = {
  title: 'Other bill', keep: true, sub: () => 'Day pass, supplement, T-shirt or any other sale',
  render(id) {
    const m = id && S.get('members', id), s = O.cfg();
    return html`<form id="obill" class="sale" novalidate autocomplete="off"><div><section class="card step"><h2>Customer</h2>${m ? html`<p><b>${m.name}</b>, member no. ${m.code}</p>` : html`<div class="grid">${field('Name', 'name', '', { req: true, cls: 'w2' })}${field('Mobile', 'mobile', '', { type: 'tel', pre: '+91' })}${s.gstMode !== 'none' ? field('GSTIN (optional)', 'gstin', '', { attr: 'maxlength="15"' }) : ''}</div>`}</section>
      <section class="card step"><h2>Items</h2><datalist id="xl">${s.extras.map(x => html`<option value="${x.name}">`)}</datalist><div id="il">${line()}</div><button type="button" class="btn sm" id="iadd">${icon('plus')}<span>Add item</span></button></section>
      <section class="card step"><h2>Payment</h2><div class="grid">${pills('Paid now', 'pay', [['full', 'Full amount'], ['none', 'Nothing yet']], 'full', { cls: 'w2' })}${pills('Received by', 'mode', MODES, 'Cash', { cls: 'w2' })}${field('Reference (optional)', 'ref', '')}${field('Bill date', 'date', L.today(), { type: 'date', req: true, attr: `max="${L.today()}"` })}</div>${s.upi ? html`<div class="upi" hidden><canvas width="360" height="360"></canvas><span>Scan to pay</span></div>` : ''}</section></div>
      <aside><div class="card sum"><div id="sum" aria-live="polite"></div><p class="err" role="alert" hidden></p><button class="btn pri big" type="submit">${icon('check')}<span>Save bill</span></button></div></aside></form>`;
  },
  after(id) {
    const form = $('#obill'), s = O.cfg(), items = () => $$('.iline', form).map(r => { const v = k => { const e = $(`[name^=${k}]`, r); return e ? e.value.trim() : ''; }; return { desc: v('d'), qty: +v('q') || 1, price: +v('p') || 0, rate: v('r'), sac: v('s') }; }).filter(i => i.desc && i.price);
    const paint = ev => {
      if (ev && ev.target && ev.target.name && ev.target.name[0] === 'd' && ev.target.closest('.iline')) { const x = s.extras.find(y => y.name === ev.target.value), p = $('[name^=p]', ev.target.closest('.iline')); if (x && x.price && !p.value) p.value = x.price; }
      const t = L.billTotals(items().map(i => ({ ...i, rate: i.rate === '' ? s.rate : +i.rate })), s.gstMode, s.inclusive), full = form.elements.pay.value === 'full';
      $('#sum').innerHTML = String(html`<h2>Bill</h2><dl>${t.lines.map(l => html`<div><dt>${l.desc}${l.qty > 1 ? ` x ${l.qty}` : ''}</dt><dd>${inr(L.r2(l.price * l.qty))}</dd></div>`)}${s.gstMode === 'regular' ? html`<div class="m"><dt>${s.inclusive ? 'GST included' : 'GST'}</dt><dd>${inr(L.r2(t.cgst + t.sgst))}</dd></div>` : ''}</dl><p class="tot"><span>Total</span><b>${inr(t.total)}</b></p>`); form.dataset.total = t.total;
      const q = $('.upi', form); if (q) { q.hidden = !(full && form.elements.mode.value === 'UPI' && t.total); if (!q.hidden) drawQr($('canvas', q), t.total, s.gym); }
    };
    form.addEventListener('input', paint); $('#iadd').onclick = () => { $('#il').insertAdjacentHTML('beforeend', String(line())); $$('.iline input[list]', form).at(-1).focus(); }; form.addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (r && $$('.iline', form).length > 1) { r.closest('.iline').remove(); paint(); } }); paint(); (form.elements.name || $('.iline input', form)).focus();
    form.onsubmit = async ev => {
      ev.preventDefault(); const err = $('.err', form); err.hidden = true;
      try {
        const v = vals(form), it = items(); if (!id && !v.name) throw new Error('Write the customer name.'); if (v.mobile && !L.okMobile(v.mobile)) throw new Error('Mobile number should be 10 digits.'); if (v.gstin && !L.okGstin(v.gstin)) throw new Error('This GSTIN is not correct.'); if (!it.length) throw new Error('Add at least one item with a price.');
        const inv = await O.quickBill({ date: v.date || L.today(), memberId: id || null, cust: { name: v.name, mobile: L.cleanMobile(v.mobile), addr: '', gstin: (v.gstin || '').toUpperCase() }, items: it, paid: v.pay === 'full' ? +form.dataset.total : 0, mode: v.mode, ref: v.ref }); go(`#/bill/${inv.id}?new=1`);
      } catch (x) { err.textContent = x.message; err.hidden = false; }
    };
  },
};
export { chip };
