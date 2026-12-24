// Daily entry and exit at the desk. Type a number, a mobile or a name and press Enter.
import * as S from '../store.js';
import * as L from '../logic.js';
import * as O from '../ops.js';
import { html, $, $$, btn, link, chip, avatar, icon, hydrate, dt, tm, plural, inr, num, daysText, empty } from '../ui.js';

let result = null;
/** Members matching what was typed: exact member number first, then mobile, then name. */
export function find(q, max = 8) {
  q = q.trim().toLowerCase(); if (!q) return [];
  const digits = q.replace(/\D/g, ''), out = [];
  for (const m of O.members()) {
    let s = 0; const n = m.name.toLowerCase();
    if (digits && digits === q) { if (m.code === digits) s = 100; else if (digits.length >= 4 && m.mobile.endsWith(digits)) s = 80; else if (digits.length >= 4 && m.mobile.includes(digits)) s = 60; else if (m.code.startsWith(digits)) s = 50; }
    else if (n === q) s = 90; else if (n.startsWith(q)) s = 70; else if (n.split(/\s+/).some(w => w.startsWith(q))) s = 65; else if (q.length > 2 && n.includes(q)) s = 40;
    if (s) out.push([s - (m.exit ? 30 : 0), m]);
  }
  return out.sort((a, b) => b[0] - a[0] || (a[1].name < b[1].name ? -1 : 1)).slice(0, max).map(x => x[1]);
}
async function enter(id, force) {
  const m = S.get('members', id), st = O.statusOf(m), open = O.openVisit(id), s = O.cfg();
  if (open && !force) { await O.checkOut(open.id); result = { m, kind: 'out', v: open }; }
  else if (force || ['active', 'soon'].includes(st.key) || (st.key === 'expired' && st.since <= s.grace)) { await O.checkIn(id, force ? 'Allowed by the desk' : ''); result = { m, kind: 'in' }; }
  else result = { m, kind: 'stop' };
  paint(); const q = $('#ci'); if (q) { q.value = ''; q.focus(); suggest(); }
}
function panel() {
  if (!result) return html`<div class="ci-idle">${icon('door')}<p>Type the member number, mobile or name.</p></div>`;
  const m = S.get('members', result.m.id), st = O.statusOf(m), due = O.memberDue(m.id), k = result.kind;
  if (k === 'out') return html`<div class="ci-res out">${avatar(m, 'big')}<div><h2>Bye, ${m.name}</h2><p>In at ${tm(result.v.in)}, out at ${tm(L.nowTime())}.</p></div></div>`;
  const late = st.key === 'expired', msg = { expired: `Membership ended on ${dt(st.till)}.`, paused: `Membership is paused since ${st.pause ? dt(st.pause.from) : ''}.`, left: `Left the gym on ${m.exit ? dt(m.exit.date) : ''}.`, upcoming: st.next ? `Plan starts on ${dt(st.next.start)}.` : '', none: 'No plan has been taken yet.' }[st.key];
  return html`<div class="ci-res ${k === 'in' && !late ? (st.key === 'soon' ? 'soon' : 'in') : 'stop'}">${avatar(m, 'big')}<div>
    <h2>${k === 'in' ? `Welcome, ${m.name}` : m.name}</h2><p>${k === 'in' && !late ? html`${st.tail.p.plan}, last day ${dt(st.till)}: <b>${daysText(st.left)}</b>` : html`<b>${msg}</b>${k === 'in' ? ' Entry is saved. Ask for renewal.' : ' Entry is not saved.'}`}</p>${due ? html`<p class="badt">Fees due: <b>${inr(due)}</b></p>` : ''}
    <div class="row">${st.key === 'paused' ? btn('Resume membership', 'resume', { id: m.id, icon: 'play', kind: 'pri' }) : ''}${['expired', 'none', 'soon'].includes(st.key) ? link('Renew', '#/renew/' + m.id, { icon: 'renew', kind: st.key === 'soon' ? '' : 'pri' }) : ''}${st.key === 'left' ? link('Join again', '#/renew/' + m.id, { icon: 'renew', kind: 'pri' }) : ''}${due ? btn('Collect fees', 'collect', { id: m.id, icon: 'wallet' }) : ''}${k === 'stop' ? btn('Let in this time', 'letin', { id: m.id }) : ''}${link('Open profile', '#/member/' + m.id)}</div></div></div>`;
}
function today() {
  const D = L.today(), v = S.all('visits').filter(x => x.date === D).sort((a, b) => (a.in < b.in ? 1 : -1)), inside = v.filter(x => !x.out).length;
  return html`<header><h2>Today <i>${num(v.length)}</i></h2><span>${num(inside)} inside now</span></header>${v.length ? html`<ul>${v.slice(0, 60).map(x => { const m = S.get('members', x.memberId); return m ? html`<li><a class="who" href="#/member/${m.id}">${avatar(m)}<span><b>${m.name}</b><small>${m.code}, in ${tm(x.in)}${x.out ? `, out ${tm(x.out)}` : ''}${x.note ? `, ${x.note.toLowerCase()}` : ''}</small></span></a><span class="do">${x.out ? '' : btn('Out', 'checkout', { id: x.id, small: true, icon: 'exit' })}</span></li>` : ''; })}</ul>` : empty('No one has come yet today', '')}`;
}
const paint = () => { const r = $('#cires'), t = $('#citoday'); if (r) { r.innerHTML = String(panel()); t.innerHTML = String(today()); hydrate($('#main')); } };
let pick = 0;
function suggest() {
  const q = $('#ci').value, list = find(q); pick = Math.min(pick, Math.max(0, list.length - 1));
  $('#cilist').innerHTML = String(q.trim() ? (list.length ? html`${list.map((m, i) => { const open = O.openVisit(m.id); return html`<button type="button" class="ci-opt ${i === pick ? 'on' : ''}" data-cid="${m.id}">${avatar(m)}<span><b>${m.name}</b><small>${m.code}, ${m.mobile}</small></span>${open ? html`<span class="chip left">Inside, press for out</span>` : chip(O.statusOf(m))}</button>`; })}` : html`<p class="none">No member found. ${link('Add new member', '#/join', { small: true, icon: 'plus' })}</p>`) : '');
  hydrate($('#cilist')); $$('[data-cid]').forEach(b => (b.onclick = () => enter(b.dataset.cid)));
}
export default {
  title: 'Check in', sub: () => 'Daily entry and exit',
  render: () => html`<div class="ci"><section class="card"><label class="ci-in" for="ci">${icon('search')}<input id="ci" type="text" inputmode="search" autocomplete="off" placeholder="Number, mobile or name" aria-label="Member number, mobile or name"></label><div id="cilist"></div><div id="cires"></div></section><section class="card list" id="citoday"></section></div>`,
  after(arg) {
    const q = $('#ci'); if (arg) result = { m: S.get('members', arg), kind: 'stop' }; if (result && !S.get('members', result.m.id)) result = null; paint(); q.focus();
    q.oninput = () => { pick = 0; suggest(); };
    q.onkeydown = e => { const list = find(q.value); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); pick = (pick + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % (list.length || 1); suggest(); } if (e.key === 'Enter' && list[pick]) enter(list[pick].id); if (e.key === 'Escape') { q.value = ''; suggest(); } };
  },
  refresh: () => paint(), letin: id => enter(id, true), leave: () => { result = null; },
};
