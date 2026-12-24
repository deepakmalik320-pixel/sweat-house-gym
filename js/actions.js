// The dialogs behind the buttons: pause, resume, extend, exit, collect, edit. The same ones open from every screen.
import * as S from './store.js';
import * as L from './logic.js';
import * as O from './ops.js';
import * as D from './draw.js';
import { encode } from './vendor/uqr.js';
import { html, $, $$, field, pills, ask, sure, toast, owner, inr, dt, plural, MODES, takePhoto, avatar, hydrate, btn, waUrl, message, icon, daysText, setDate } from './ui.js';

export const go = h => { location.hash = h; };
const M = id => S.get('members', id);

/** Fields for a person, used when joining and when editing. */
export function personFields(m = {}, full = true) {
  const s = O.cfg();
  return html`<div class="grid">
    ${field('Full name', 'name', m.name, { req: true, cls: 'w2', attr: 'autocomplete="off" autocapitalize="words" maxlength="60"' })}
    ${field('Mobile', 'mobile', m.mobile, { req: true, type: 'tel', pre: '+91', attr: 'inputmode="numeric" autocomplete="off" maxlength="14"' })}
    ${pills('Gender', 'gender', ['Male', 'Female', 'Other'], m.gender, { req: true, cls: 'w2' })}
    ${field('Date of birth', 'dob', m.dob, { type: 'date', attr: `max="${L.today()}"` })}
    ${field('Batch', 'batch', m.batch, { options: [['', 'Not fixed'], ...s.batches] })}
    ${s.trainers.length ? field('Trainer', 'trainer', m.trainer, { options: [['', 'None'], ...s.trainers] }) : ''}
    <div class="guard w3" ${m.guardian || (m.dob && L.ageOn(m.dob, L.today()) < 18) ? '' : html`hidden`}>${field('Guardian name and mobile', 'guardian', m.guardian, { hint: 'Needed because the member is under 18.' })}</div>
  </div>
  <details class="more" ${full ? '' : html`open`}><summary>More details</summary><div class="grid">
    ${field('Father or husband name', 'father', m.father)}
    ${field('Address', 'addr', m.addr, { cls: 'w2' })}
    ${field('Emergency contact name', 'sosName', m.sosName)}
    ${field('Emergency contact mobile', 'sosPhone', m.sosPhone, { type: 'tel' })}
    ${field('How did they hear of us', 'source', m.source, { options: [['', 'Not asked'], ...s.sources] })}
    ${field('Health note or injury', 'health', m.health, { cls: 'w2', hint: 'For the trainer. Leave blank if none.' })}
    ${s.gstMode !== 'none' ? field('GSTIN (if they need a business bill)', 'gstin', m.gstin, { attr: 'maxlength="15" style="text-transform:uppercase"' }) : ''}
  </div></details>`;
}
/** Shows the guardian box for members under 18. */
export function watchPerson(form) { const d = form.elements.dob, g = $('.guard', form); if (d && g) d.addEventListener('input', () => { g.hidden = !(d.value && L.ageOn(d.value, L.today()) < 18); }); }
export function checkPerson(v, selfId) {
  if (!v.name) throw new Error('Write the name.');
  if (!L.okMobile(v.mobile)) throw new Error('Mobile number should be 10 digits, starting with 6, 7, 8 or 9.');
  if (!v.gender) throw new Error('Choose the gender.');
  if (v.dob && L.ageOn(v.dob, L.today()) < 18 && !v.guardian) throw new Error('The member is under 18. Write the guardian\'s name and mobile.');
  if (v.gstin && !L.okGstin(v.gstin)) throw new Error('This GSTIN is not correct. Check it once more.');
  const same = O.members().filter(m => m.mobile === L.cleanMobile(v.mobile) && m.id !== selfId);
  return { person: { ...v, mobile: L.cleanMobile(v.mobile), gstin: (v.gstin || '').toUpperCase() }, same };
}

export const acts = {
  async checkin(id) {
    const m = M(id), st = O.statusOf(m), open = O.openVisit(id), s = O.cfg();
    if (open) { await O.checkOut(open.id); return toast(`${m.name} checked out.`); }
    const ok = ['active', 'soon'].includes(st.key) || (st.key === 'expired' && st.since <= s.grace);
    if (!ok) { location.hash = '#/checkin/' + id; return; }
    await O.checkIn(id); toast(`${m.name} checked in. ${st.key === 'expired' ? 'Membership has expired.' : daysText(st.left)[0].toUpperCase() + daysText(st.left).slice(1) + '.'}`, st.key === 'expired' ? 'warn' : 'ok');
  },
  async checkout(vid) { await O.checkOut(vid); toast('Checked out.'); },

  async pause(id) {
    const m = M(id), st = O.statusOf(m), r = st.cur || st.next; if (!r) return toast('There is no running membership to pause.', 'bad');
    const D0 = L.today(), from0 = L.maxDate(D0, r.start), used = r.paused;
    await ask({
      title: `Pause ${m.name}`, ok: 'Pause membership',
      body: html`<div class="grid">${field('Pause from', 'from', from0, { type: 'date', req: true, attr: `min="${r.start}" max="${r.end}"` })}
        ${pills('Until', 'open', [['', 'A fixed date'], ['1', 'Not sure yet']], '', { cls: 'w2' })}
        <div class="until">${field('Last paused day', 'to', L.addDays(from0, 6), { type: 'date' })}</div>
        <div class="quick until">${[7, 15, 30].map(n => html`<button type="button" class="btn sm" data-n="${n}">${n} days</button>`)}</div>
        ${field('Reason', 'reason', '', { options: [['', 'Not given'], 'Travel', 'Health', 'Exams', 'Family', 'Work', 'Other'] })}</div>
        <div class="note" id="pv" aria-live="polite"></div>`,
      onOpen: f => {
        const e = f.elements, show = () => {
          const op = e.open.value === '1'; $$('.until', f).forEach(x => (x.hidden = op));
          const c = L.checkPause(r, e.from.value, op ? null : e.to.value, D0, r.p.maxPause || 0);
          $('#pv', f).innerHTML = String(html`${c.errors.length ? html`<b class="badt">${c.errors[0]}</b>` : op ? html`The last day (now <b>${dt(r.end)}</b>) moves forward one day for every paused day. Press Resume when they come back.` : html`<b>${plural(c.days, 'day')}</b> paused. Last day moves from ${dt(r.end)} to <b>${dt(c.newEnd)}</b>.`}${c.warnings.map(w => html`<br><span class="warnt">${w}</span>`)}${used ? html`<br>${plural(used, 'day')} paused earlier in this plan.` : ''}`);
        };
        f.addEventListener('input', show); $$('[data-n]', f).forEach(b => (b.onclick = () => { setDate(e.to, L.addDays(e.from.value, +b.dataset.n - 1)); show(); })); show();
      },
      onSubmit: async v => {
        const to = v.open ? null : v.to; if (!v.open && !to) throw new Error('Choose the last paused day, or choose "Not sure yet".');
        const c = L.checkPause(r, v.from, to, D0, r.p.maxPause || 0); if (c.errors.length) throw new Error(c.errors[0]);
        if (c.warnings.length && !(await owner())) return false;
        await O.pause(r.p.id, { from: v.from, to, reason: v.reason });
        const s2 = O.statusOf(M(id)); toast(to ? `Paused. New last day: ${dt(s2.till || r.end)}.` : 'Paused until you press Resume.', 'ok');
        setTimeout(() => offerMessage(m, 'pause', { from: dt(v.from), to: to ? dt(to) + ' tak' : 'agli soochna tak' }, 'Tell the member on WhatsApp?'), 60);
      },
    });
  },
  async resume(id) {
    const m = M(id), st = O.statusOf(m), r = st.cur, z = st.pause; if (!z) return;
    await ask({
      title: `Resume ${m.name}`, ok: 'Resume membership', body: html`${field('Training again from', 'on', L.today(), { type: 'date', req: true, attr: `min="${z.from}" max="${L.addDays(L.today(), 60)}"` })}<div class="note" id="pv" aria-live="polite"></div>`,
      onOpen: f => { const show = () => { const on = f.elements.on.value; if (!on) return; const p2 = { ...r.p, pauses: L.resumePauses(r.p.pauses, on) }, [r2] = L.resolve([{ ...p2, after: null, start: r.start }], L.maxDate(on, L.today())); const n = Math.max(0, L.diff(z.from, on)); $('#pv', f).innerHTML = String(html`Paused for <b>${plural(n, 'day')}</b>. New last day: <b>${dt(r2.end)}</b>.`); }; f.addEventListener('input', show); show(); },
      onSubmit: async v => { if (v.on < z.from) throw new Error('This date is before the pause started.'); await O.resume(r.p.id, v.on); toast('Membership is running again.', 'ok'); },
    });
  },
  async droppause(pid, z) { if (await sure('Remove this pause?', 'The days it added to the membership will be taken back.', 'Remove pause')) { await O.dropPause(pid, z); toast('Pause removed.'); } },
  async extend(id) {
    const m = M(id), st = O.statusOf(m), r = st.cur || st.last; if (!r) return;
    if (!(await owner())) return;
    await ask({ title: `Free days for ${m.name}`, ok: 'Add days', body: html`<div class="grid">${field('Days to add', 'days', 3, { type: 'number', req: true, attr: 'min="1" max="365" inputmode="numeric"' })}${field('Reason', 'reason', '', { attr: 'placeholder="For example: gym was closed"', cls: 'w2' })}</div>`, onSubmit: async v => { await O.extend([r.p.id], +v.days, v.reason); toast(`Added. New last day: ${dt(O.statusOf(M(id)).till)}.`, 'ok'); } });
  },
  async extendall() {
    const list = O.members().map(m => O.statusOf(m)).filter(s => s.cur).map(s => s.cur.p.id); if (!list.length) return toast('No active members yet.');
    if (!(await owner())) return;
    await ask({ title: 'Gym was closed? Give everyone free days', ok: 'Add days to all', body: html`<p>This adds the same free days to all ${plural(list.length, 'member')} with a running membership.</p><div class="grid">${field('Days to add', 'days', 1, { type: 'number', req: true, attr: 'min="1" max="60" inputmode="numeric"' })}${field('Reason', 'reason', '', { req: true, cls: 'w2', attr: 'placeholder="For example: Holi holiday"' })}</div>`, onSubmit: async v => { await O.extend(list, +v.days, v.reason); toast(`${plural(+v.days, 'day')} added to ${plural(list.length, 'member')}.`, 'ok'); } });
  },
  async movestart(pid) {
    if (!(await owner())) return; const p = S.get('periods', pid);
    await ask({ title: 'Change start date', ok: 'Change', body: html`<p>Use this when the date was typed wrong. The bill shows the new dates too.</p>${field('Start date', 'start', p.start, { type: 'date', req: true })}<div class="note" id="pv"></div>`, onOpen: f => { const show = () => { const v = f.elements.start.value; if (v) $('#pv', f).textContent = `${p.plan}: ${dt(v)} to ${dt(L.periodEnd(v, p.n, p.unit))}`; }; f.oninput = show; show(); }, onSubmit: async v => { await O.moveStart(pid, v.start); toast('Start date changed.', 'ok'); } });
  },

  async exit(id) {
    const m = M(id), D0 = L.today(), s = O.cfg();
    const res = await ask({
      title: `Exit: ${m.name}`, ok: 'Close membership', kind: 'bad', wide: true,
      body: html`<div class="grid">${field('Last day', 'date', D0, { type: 'date', req: true, attr: `max="${D0}" min="${m.joined || ''}"` })}${field('Reason', 'reason', '', { options: [['', 'Choose'], ...s.reasons], req: true })}${field('Note', 'note', '')}</div>
        <div class="settle"><dl><div><dt>Days not used</dt><dd id="xd"></dd></div><div><dt>Value of those days</dt><dd><span id="xv"></span> <button type="button" class="btn sm" id="use">Give this</button></dd></div><div><dt>Old fees due</dt><dd id="xo"></dd></div></dl>
        ${field('Amount to give back or adjust', 'credit', 0, { type: 'number', pre: '₹', attr: 'min="0" step="1" inputmode="numeric"', hint: 'Keep 0 if fees are not refundable.' })}
        <div class="result" id="xr" aria-live="polite"></div>
        <div id="xm">${pills('Returned by', 'mode', MODES, 'Cash')}</div>
        <div id="xc">${pills('What about the due?', 'money', [['collect', 'Collected now'], ['later', 'Keep as due'], ['waive', 'Let it go']], 'collect')}</div></div>`,
      onOpen: f => {
        const e = f.elements, show = () => {
          const p = O.exitPlan(id, e.date.value || D0, e.credit.value); $('#xd', f).textContent = p.unused.days; $('#xv', f).textContent = inr(p.unused.value); $('#xo', f).textContent = inr(p.due); $('#use', f).hidden = !p.unused.value;
          $('#xr', f).innerHTML = String(p.refund ? html`Return <b>${inr(p.refund)}</b> to the member` : p.collect ? html`Member still has to pay <b>${inr(p.collect)}</b>` : html`<b>Nothing to pay or return</b>`); $('#xr', f).className = 'result ' + (p.refund ? 'out' : p.collect ? 'in' : 'ok');
          $('#xm', f).hidden = !p.refund && !(p.collect && e.money.value === 'collect'); $('#xm legend', f).textContent = p.refund ? 'Returned by' : 'Received by'; $('#xc', f).hidden = !p.collect;
        };
        f.addEventListener('input', show); $('#use', f).onclick = () => { e.credit.value = O.exitPlan(id, e.date.value || D0).unused.value; show(); }; show();
      },
      onSubmit: async v => {
        const p = O.exitPlan(id, v.date, v.credit); if (p.credit > p.max) throw new Error(`The bills of this member add up to ${inr(p.max)}. Give that or less.`);
        if ((p.credit > 0 || (p.collect && v.money === 'waive')) && !(await owner())) return false;
        await O.exit(id, { date: v.date, reason: v.reason, note: v.note, credit: p.credit, money: p.collect ? v.money : 'later', mode: v.mode }); return 'done';
      },
    });
    if (res === 'done') { toast(`${m.name}'s membership is closed.`, 'ok'); show(await D.drawExit(M(id)), 'Exit slip', `Exit ${m.name}`, 'A5 landscape', 148); }
  },
  async undoexit(id) { if (!(await owner())) return; if (await sure('Undo this exit?', 'The membership runs again with its old dates. Money already returned or adjusted stays as it is.', 'Undo exit', 'pri')) { await O.undoExit(id); toast('Exit undone.', 'ok'); } },

  async collect(id, invId) {
    const inv = invId && S.get('invoices', invId), bills = (inv ? [inv] : O.billsOf(id)).filter(b => O.duesOf(b).due > 0), due = L.r2(bills.reduce((s, b) => s + O.duesOf(b).due, 0)); if (!due) return toast('Nothing is due.');
    const s = O.cfg(), who = bills[0].cust.name; let got = null;
    await ask({
      title: `Collect fees: ${who}`, ok: 'Save payment',
      body: html`<div class="grid">${field('Amount received', 'amount', due, { type: 'number', req: true, pre: '₹', attr: `min="1" max="${due}" step="0.01" inputmode="decimal"`, hint: `Total due ${inr(due)}` })}${field('Date', 'date', L.today(), { type: 'date', req: true, attr: `max="${L.today()}"` })}${pills('Received by', 'mode', MODES, 'Cash', { cls: 'w2' })}${field('Reference (optional)', 'ref', '', { attr: 'placeholder="UPI or card reference"' })}</div>${s.upi ? html`<div class="upi" hidden><canvas width="360" height="360"></canvas><span>Scan to pay</span></div>` : ''}`,
      onOpen: f => { const e = f.elements, box = $('.upi', f), qr = () => { if (!box) return; box.hidden = e.mode.value !== 'UPI'; if (!box.hidden) drawQr($('canvas', box), +e.amount.value || due, bills[0].no); }; f.addEventListener('input', qr); qr(); },
      onSubmit: async v => { got = await O.collect(bills, Math.min(due, +v.amount), v.mode, v.ref, v.date); },
    });
    if (got && got.length) { const left = L.r2(due - got.reduce((s, p) => s + p.amount, 0)); toast(left ? `Saved. ${inr(left)} still due.` : 'Saved. Nothing due now.', 'ok'); if (got.length === 1) show(await D.drawReceipt(got[0]), 'Receipt', `Receipt ${got[0].no.replaceAll('/', '-')}`, 'A5 landscape', 148, bills[0].cust.mobile); }
  },
  async edit(id) {
    const m = M(id);
    await ask({
      title: 'Edit details', wide: true, body: html`<div class="ph">${avatar(m, 'big')}${btn('Change photo', '', { icon: 'cam', small: true })}</div>${personFields(m, false)}`,
      onOpen: f => { hydrate(f); watchPerson(f); $('.ph button', f).onclick = async () => { const p = await takePhoto(); if (p) { await S.setPhoto(id, p); $('.ph .av', f).innerHTML = `<img src="${p}" alt="">`; } }; },
      onSubmit: async v => { const { person, same } = checkPerson(v, id); if (same.length && same[0].id !== id && !(await sure('Same mobile number', `${same[0].name} (${same[0].code}) also has this number. Save anyway?`, 'Save anyway', 'pri'))) return false; await O.saveMember({ ...M(id), ...person }); toast('Saved.', 'ok'); },
    });
  },
  async photo(id) { const p = await takePhoto(); if (p) { await S.setPhoto(id, p); toast('Photo saved.', 'ok'); } },
  async card(id) { const m = M(id); show(await D.drawCard(m), 'Member card', `Card ${m.code} ${m.name}`, '86mm 54mm', 86, m.mobile); },
  async form(id) { const m = M(id); show(await D.drawForm(m), 'Joining form', `Form ${m.code} ${m.name}`, 'A4', 210); },
  async sent(id, v) { const [coll, kind] = v.split('|'); await O.reminded(coll, id, kind); },
};

/** UPI code that already carries the amount. */
export function drawQr(cv, amount, note) {
  const q = encode(D.upiLink(amount, note), { ecc: 'M', border: 2 }), u = Math.floor(cv.width / q.size), o = Math.floor((cv.width - u * q.size) / 2), x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#000'; q.data.forEach((row, r) => row.forEach((on, c) => { if (on) x.fillRect(o + c * u, o + r * u, u, u); }));
}

/** Show a drawn paper with Print, PDF and WhatsApp. */
export async function show(canvas, title, name, size, mm, mobile) {
  const coarse = matchMedia('(pointer:coarse)').matches; canvas.className = 'paper'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', title);
  return ask({
    title, ok: null, cancel: 'Close', wide: true, body: html`<div class="sheet"></div><div class="row">${btn('Print', 'x', { icon: 'print', kind: 'pri' })}${btn(coarse ? 'Share PDF' : 'Download PDF', 'x', { icon: coarse ? 'share' : 'down' })}${mobile ? html`<a class="btn wa" target="_blank" rel="noopener" href="${waUrl(mobile, '')}">${icon('wa')}<span>Open WhatsApp chat</span></a>` : ''}</div>`,
    onOpen: f => { $('.sheet', f).append(canvas); const [a, b] = $$('.row button', f); a.removeAttribute('data-act'); b.removeAttribute('data-act'); a.onclick = () => D.printCanvas(canvas, size); b.onclick = async () => { if (await D.sharePdf(canvas, mm, name.replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '') + '.pdf', title) === 'saved') toast('PDF saved in Downloads.', 'ok'); }; a.focus(); },
  });
}
export async function offerMessage(m, kind, extra, title) {
  const text = message(kind, m, extra);
  await ask({ title, ok: null, cancel: 'Not now', body: html`<p class="msgbox">${text}</p><a class="btn wa big" target="_blank" rel="noopener" href="${waUrl(m.mobile, text)}">${icon('wa')}<span>Send on WhatsApp</span></a>`, onOpen: (f, close) => { $('a.wa', f).onclick = () => setTimeout(() => close(true), 100); } });
}
