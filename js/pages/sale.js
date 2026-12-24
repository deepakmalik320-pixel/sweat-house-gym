// Joining and renewal: person, plan, money, all on one page with a live bill on the side.
import * as S from '../store.js';
import * as L from '../logic.js';
import * as O from '../ops.js';
import { personFields, watchPerson, checkPerson, drawQr, go } from '../actions.js';
import { html, $, $$, field, pills, btn, link, avatar, chip, icon, hydrate, dt, inr, vals, toast, sure, MODES, takePhoto, empty, plural, owner, setDate } from '../ui.js';

let photo = null, more = 0;
const planCard = (p, on) => html`<label class="plan"><input type="radio" name="planId" value="${p.id}" ${on ? html`checked` : ''}><span><b>${p.name}</b><i>${p.price == null ? 'Price not set' : inr(p.price)}</i>${p.pause ? html`<small>${p.pause} pause days</small>` : ''}</span></label>`;
const extraRow = (x = {}) => html`<div class="xrow"><input name="xn${++more}" value="${x.name || ''}" placeholder="For example: T-shirt" aria-label="Charge name"><span class="pre"><i>₹</i><input name="xp${more}" type="number" min="0" inputmode="decimal" value="${x.price || ''}" aria-label="Amount"></span><button type="button" class="btn sm" data-rm aria-label="Remove">${icon('x')}</button></div>`;

function money(m, starts, ready) {
  const s = O.cfg(), ps = O.plans(), last = m && O.periodsOf(m.id).slice().sort((a, b) => (a.start < b.start ? 1 : -1))[0], pre = (last && ps.find(p => p.id === last.planId)) || ps.find(p => p.price != null) || ps[0];
  const ex = [...(!m && s.admission ? [{ name: 'Admission fee', price: s.admission, on: true }] : []), ...s.extras.filter(x => x.price > 0)];
  return html`<section class="card step"><h2>Plan</h2><div class="plans">${ps.map(p => planCard(p, pre && p.id === pre.id))}<label class="plan"><input type="radio" name="planId" value="other"><span><b>Other</b><i>Any days or months</i></span></label></div>
      <div class="grid other" hidden>${field('How many', 'on', 15, { type: 'number', attr: 'min="1" max="999" inputmode="numeric"' })}${field('Days or months', 'ou', 'day', { options: [['day', 'Days'], ['month', 'Months']] })}</div>
      ${starts ? pills('Start', 'how', starts.map(x => [x.k, x.t]), starts[0].k) : ''}
      <div class="grid"><div class="pricebox" hidden>${field('Fees for this plan', 'price', '', { type: 'number', pre: '₹', attr: 'min="0" inputmode="decimal"', hint: 'Set prices once in Settings, Plans.' })}</div>${field('Start date', 'start', L.today(), { type: 'date', req: true })}<div class="f"><span class="lab">Last day</span><output id="end"></output></div>${field('Discount', 'discount', '', { attr: 'inputmode="decimal" placeholder="₹ or 10%"', hint: 'Type an amount, or a percent like 10%' })}</div></section>
    <section class="card step"><h2>Other charges</h2>${ex.length ? html`<div class="checks">${ex.map((x, i) => html`<label><input type="checkbox" name="ck${i}" data-n="${x.name}" data-p="${x.price}" data-r="${x.rate ?? ''}" data-s="${x.sac ?? ''}" ${x.on ? html`checked` : ''}><span>${x.name}</span><b>${inr(x.price)}</b></label>`)}</div>` : ''}<div id="xr"></div><button type="button" class="btn sm" id="xadd">${icon('plus')}<span>Add a charge</span></button></section>
    <section class="card step"><h2>Payment</h2>${pills('Paid now', 'pay', [['full', 'Full amount'], ['part', 'Part'], ['none', 'Nothing yet']], 'full')}<div class="grid"><div class="partbox" hidden>${field('Amount received', 'part', '', { type: 'number', pre: '₹', attr: 'min="0" inputmode="decimal"' })}</div></div>
      <div class="modebox">${pills('Received by', 'mode', MODES, 'Cash')}<div class="refbox" hidden>${field('Reference (optional)', 'ref', '', { attr: 'placeholder="UPI or card reference"' })}</div>${s.upi ? html`<div class="upi" hidden><canvas width="360" height="360"></canvas><span>Scan to pay</span></div>` : ''}</div>
      ${field('Bill date', 'date', L.today(), { type: 'date', req: true, attr: `max="${L.today()}"` })}</section>`;
}
/** Read the form into a sale. */
function read(form, starts) {
  const e = form.elements, v = vals(form), other = v.planId === 'other', p = other ? { id: 'other', name: `${v.on} ${v.ou}${+v.on === 1 ? '' : 's'}`, n: Math.max(1, +v.on || 1), unit: v.ou, pause: 0, price: null } : S.get('plans', v.planId);
  const ask = !p || p.price == null, price = ask ? +v.price || 0 : p.price, h = starts && starts.find(x => x.k === v.how), up = h && h.k === 'swap';
  let disc = /%\s*$/.test(v.discount) ? Math.round(price * Math.min(100, parseFloat(v.discount) || 0) / 100) : Math.max(0, +v.discount || 0);
  disc = Math.min(price, disc + (up ? h.credit : 0));
  const extras = $$('.checks input:checked', form).map(c => ({ name: c.dataset.n, price: +c.dataset.p, rate: c.dataset.r, sac: c.dataset.s }));
  $$('.xrow', form).forEach(r => { const [n, a] = $$('input', r); if (n.value.trim() && +a.value) extras.push({ name: n.value.trim(), price: +a.value }); });
  return { sale: { plan: p, price, start: v.start || L.today(), after: h && h.k === 'after' && v.start === h.date ? h.after : null, upgrade: up, discount: disc, extras, mode: v.mode, ref: v.mode === 'Cash' ? '' : v.ref, date: v.date || L.today(), pay: v.pay, part: +v.part || 0 }, ask, other };
}
function wire(form, starts) {
  const s = O.cfg(), e = form.elements, box = $('#sum');
  const paint = ev => {
    if (ev && ev.target && ev.target.name === 'how' && starts) setDate(e.start, starts.find(x => x.k === e.how.value).date);
    const { sale, ask, other } = read(form, starts), t = L.billTotals(O.saleItems(sale), s.gstMode, s.inclusive), end = L.periodEnd(sale.start, sale.plan.n, sale.plan.unit);
    $('.other', form).hidden = !other; $('.pricebox', form).hidden = !ask; $('#end', form).textContent = dt(end);
    $('.partbox', form).hidden = sale.pay !== 'part'; $('.modebox', form).hidden = sale.pay === 'none'; $('.refbox', form).hidden = sale.mode === 'Cash';
    const paid = sale.pay === 'full' ? t.total : sale.pay === 'part' ? Math.min(sale.part, t.total) : 0, up = starts && sale.upgrade ? starts.find(x => x.k === 'swap').credit : 0;
    const q = $('.upi', form); if (q) { q.hidden = !(sale.mode === 'UPI' && paid > 0); if (!q.hidden) drawQr($('canvas', q), paid, s.gym); }
    box.innerHTML = String(html`<h2>Bill</h2><dl>${t.lines.map(l => html`<div><dt>${l.desc}${l.plan ? html`<small>${dt(sale.start)} to ${dt(end)}</small>` : ''}</dt><dd>${inr(L.r2(l.price * l.qty))}</dd></div>`)}${t.disc ? html`<div class="m"><dt>Discount${up ? html`<small>with ${inr(Math.min(up, t.disc))} for unused days</small>` : ''}</dt><dd>−${inr(t.disc)}</dd></div>` : ''}${s.gstMode === 'regular' ? html`<div class="m"><dt>${s.inclusive ? 'GST included' : 'GST'}</dt><dd>${inr(L.r2(t.cgst + t.sgst))}</dd></div>` : ''}${t.round ? html`<div class="m"><dt>Round off</dt><dd>${inr(t.round)}</dd></div>` : ''}</dl><p class="tot"><span>Total</span><b>${inr(t.total)}</b></p><dl><div><dt>Paid now</dt><dd>${inr(paid)}</dd></div>${t.total - paid > 0 ? html`<div class="badt"><dt>Balance due</dt><dd><b>${inr(L.r2(t.total - paid))}</b></dd></div>` : ''}</dl>`);
    form.dataset.total = t.total; form.dataset.paid = paid;
  };
  form.addEventListener('input', paint); form.addEventListener('change', paint);
  $('#xadd', form).onclick = () => { $('#xr', form).insertAdjacentHTML('beforeend', String(extraRow())); $$('.xrow input', form).at(-2).focus(); };
  form.addEventListener('click', ev => { const r = ev.target.closest('[data-rm]'); if (r) { r.closest('.xrow').remove(); paint(); } });
  paint();
}
/** Final checks shared by joining and renewal. Returns the sale with the amount paid. */
function finish(form, starts) {
  const { sale, ask } = read(form, starts), far = Math.abs(L.diff(L.today(), sale.start));
  if (far > 366) throw new Error(`Check the start date: ${dt(sale.start)}.`); if (sale.date > L.today()) throw new Error('The bill date cannot be after today.');
  if (ask && !sale.price && !form.elements.price.value) throw new Error('Write the fees for this plan. Write 0 if it is free.');
  if (sale.pay === 'part' && !(sale.part > 0)) throw new Error('Write the amount received, or choose "Nothing yet".');
  if (sale.pay === 'part' && sale.part > +form.dataset.total) throw new Error(`The bill is ${form.dataset.total}. The amount received is more than that.`);
  return { ...sale, paid: +form.dataset.paid };
}
const shell = (left, ok) => html`<form id="sale" class="sale" novalidate autocomplete="off"><div>${left}</div><aside><div class="card sum"><div id="sum" aria-live="polite"></div><p class="err" role="alert" hidden></p><button class="btn pri big" type="submit">${icon('check')}<span>${ok}</span></button></div></aside></form>`;
function submit(form, fn) {
  form.onsubmit = async ev => { ev.preventDefault(); const err = $('.err', form), b = $('[type=submit]', form); err.hidden = true; b.disabled = true; try { await fn(); } catch (x) { err.textContent = x.message; err.hidden = false; err.scrollIntoView({ block: 'center', behavior: 'smooth' }); } finally { b.disabled = false; } };
}

export const join = {
  title: 'New member', keep: true, sub: () => `Member no. ${O.nextCode()}`,
  render(_, q) {
    photo = null; const l = q.lead && S.get('leads', q.lead);
    return shell(html`<section class="card step"><div class="ph"><h2>Details</h2><button type="button" class="phb" id="shot" aria-label="Take photo"><span class="av big">${icon('cam')}</span><small>Photo</small></button></div>${personFields(l ? { name: l.name, mobile: l.mobile, gender: l.gender, source: l.source, batch: '' } : {})}</section>${money(null, null)}`, 'Save and make bill');
  },
  after(_, q) {
    const form = $('#sale'); wire(form, null); watchPerson(form); $('#shot').onclick = async () => { const p = await takePhoto(); if (p) { photo = p; $('#shot .av').innerHTML = `<img src="${p}" alt="Photo taken">`; } }; form.elements.name.focus();
    submit(form, async () => {
      const { person, same } = checkPerson(pick(vals(form)));
      if (same.length && !(await sure('This mobile number is already here', `${same[0].name} (member no. ${same[0].code}) has the same number. Add this person as a new member anyway?`, 'Add new member', 'pri'))) return;
      const r = await O.join(person, finish(form, null), photo, q.lead); go(`#/bill/${r.inv.id}?new=1`);
    });
  },
};
const KEEP = ['name', 'mobile', 'gender', 'dob', 'batch', 'trainer', 'guardian', 'father', 'addr', 'sosName', 'sosPhone', 'source', 'health', 'gstin'];
const pick = v => Object.fromEntries(KEEP.filter(k => k in v).map(k => [k, v[k]]));

function startsFor(m) {
  const D = L.today(), s = O.cfg(), st = O.statusOf(m), a = L.renewStart(st, D, s.grace), out = [];
  if (a.why === 'after') out.push({ k: 'after', t: `After the current plan (${dt(a.date)})`, date: a.date, after: a.after });
  if (st.key === 'expired') { out.push({ k: 'today', t: 'From today', date: D }); out.push({ k: 'cont', t: `Join on from ${dt(L.addDays(st.till, 1))}`, date: L.addDays(st.till, 1) }); if (a.why === 'continue') out.reverse(); }
  if (st.cur && st.key !== 'paused') { const u = L.unusedValue(st.R.filter(r => r.start >= st.cur.start), L.addDays(D, -1), D); out.push({ k: 'swap', t: `Change plan today (${inr(u.value)} back for ${plural(u.days, 'unused day')})`, date: D, credit: u.value }); }
  return out.length ? out : [{ k: 'today', t: 'From today', date: D }];
}
const headOf = id => { const m = S.get('members', id), st = O.statusOf(m), due = O.memberDue(id); return html`<a class="who" href="#/member/${id}">${avatar(m, 'big')}<span><b>${m.name}</b><small>${m.code}, ${m.mobile}</small></span></a>${chip(st)}${st.till && st.key !== 'left' ? html`<span class="meta">Last day ${dt(st.till)}</span>` : ''}${due ? html`<span class="badt">Old due ${inr(due)}</span> ${btn('Collect', 'collect', { id, small: true })}` : ''}`; };
addEventListener('dialog-closed', () => { const h = $('.whohead[data-m]'); if (h) { h.innerHTML = String(headOf(h.dataset.m)); hydrate(h); } });
export const renew = {
  title: 'Renew membership', keep: true,
  render(id) {
    const m = S.get('members', id); if (!m) return empty('This member was not found', '', link('All members', '#/members')); const starts = startsFor(m);
    return shell(html`<section class="card whohead" data-m="${id}">${headOf(id)}</section>${money(m, starts.length > 1 || starts[0].k === 'after' ? starts : null)}`, 'Save and make bill');
  },
  after(id) {
    const m = S.get('members', id); if (!m) return; const form = $('#sale'), starts = startsFor(m); setDate(form.elements.start, starts[0].date); wire(form, starts); hydrate(form);
    submit(form, async () => { const sale = finish(form, starts); if (sale.upgrade && !(await owner())) return; const r = await O.renew(id, sale); toast(`${m.name}: ${sale.plan.name}, last day ${dt(O.statusOf(S.get('members', id)).till)}.`, 'ok'); go(`#/bill/${r.inv.id}?new=1`); });
  },
};
