import * as S from '../store.js';
import * as L from '../logic.js';
import * as O from '../ops.js';
import { find } from './checkin.js';
import { html, $, btn, link, chip, avatar, hydrate, ds, dt, inr, num, csv, download, empty, icon, LABEL, plural } from '../ui.js';

const f = { k: 'all', q: '', g: '', b: '', sort: 'new' };
const KEYS = [['all', 'All'], ['active', 'Active'], ['soon', 'Ending soon'], ['expired', 'Expired'], ['paused', 'Paused'], ['due', 'Fees due'], ['left', 'Left']];
const inKey = (m, k) => { const s = O.statusOf(m).key; return k === 'all' ? s !== 'left' : k === 'active' ? ['active', 'soon', 'paused'].includes(s) : k === 'due' ? O.memberDue(m.id) > 0 : k === 'expired' ? ['expired', 'none'].includes(s) : s === k; };
function list() {
  let r = f.q ? find(f.q, 500) : O.members(); r = r.filter(m => (f.q && f.k === 'all' ? true : inKey(m, f.k)) && (!f.g || m.gender === f.g) && (!f.b || m.batch === f.b));
  if (!f.q) r.sort(f.k === 'soon' || f.sort === 'end' ? (a, b) => { const x = O.statusOf(a), y = O.statusOf(b), n = s => (s.key === 'left' ? 9e9 : s.till ? L.toN(s.till) : 8e9); return n(x) - n(y); } : f.k === 'expired' ? (a, b) => (O.statusOf(a).since || 0) - (O.statusOf(b).since || 0) : f.k === 'due' ? (a, b) => O.memberDue(b.id) - O.memberDue(a.id) : f.sort === 'name' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => +b.code - +a.code);
  return r;
}
function table() {
  const r = list();
  $('#mcount').textContent = plural(r.length, 'member');
  $('#mlist').innerHTML = String(r.length ? html`<table class="tb"><thead><tr><th>Member</th><th>Plan</th><th>Last day</th><th>Status</th><th class="r">Due</th><th></th></tr></thead><tbody>${r.slice(0, 400).map(m => {
    const s = O.statusOf(m), p = s.tail || s.last, d = O.memberDue(m.id);
    return html`<tr data-href="#/member/${m.id}"><td><a class="who" href="#/member/${m.id}">${avatar(m)}<span><b>${m.name}</b><small>${m.code}, ${m.mobile}</small></span></a></td><td data-l="Plan">${p ? p.p.plan : '–'}</td><td data-l="Last day">${s.key === 'left' ? ds(m.exit.date) : s.pause && !s.pause.to ? 'On resume' : s.till ? ds(s.till) : '–'}</td><td>${chip(s)}</td><td class="r" data-l="Due">${d ? html`<b class="badt">${inr(d)}</b>` : '–'}</td><td class="r">${s.key === 'paused' ? btn('Resume', 'resume', { id: m.id, small: true }) : ['soon', 'expired', 'none', 'left'].includes(s.key) ? link(s.key === 'left' ? 'Join again' : 'Renew', '#/renew/' + m.id, { small: true, kind: s.key === 'left' ? '' : 'pri' }) : btn(O.openVisit(m.id) ? 'Check out' : 'Check in', 'checkin', { id: m.id, small: true })}</td></tr>`;
  })}</tbody></table>${r.length > 400 ? html`<p class="none">Showing the first 400. Search to find others.</p>` : ''}` : empty(f.q ? `Nothing found for "${f.q}"` : 'No members here', f.q ? 'Try the mobile number or only the first name.' : '', f.k === 'all' && !f.q ? link('New member', '#/join', { icon: 'plus', kind: 'pri' }) : ''));
  hydrate($('#mlist'));
}
export default {
  title: 'Members',
  sub: () => html`<span id="mcount"></span>`,
  actions: () => html`<details class="menu"><summary class="btn">${icon('more')}<span>More</span></summary><div>${btn('Excel file of this list', 'mcsv', { icon: 'down' })}${btn('Gym was closed: free days for all', 'extendall', { icon: 'gift' })}</div></details>${link('New member', '#/join', { icon: 'plus', kind: 'pri' })}`,
  render(_, query) {
    if (query.f) { f.k = query.f; f.q = ''; }
    const all = O.members(), b = O.cfg().batches;
    return html`<div class="tools"><label class="find">${icon('search')}<input id="mq" type="search" value="${f.q}" placeholder="Name, mobile or member number" aria-label="Search members"></label>
      <select id="mg" aria-label="Men or women">${[['', 'Men and women'], ['Male', 'Men'], ['Female', 'Women'], ['Other', 'Other']].map(([v, t]) => html`<option value="${v}" ${v === f.g ? html`selected` : ''}>${t}</option>`)}</select>
      ${b.length ? html`<select id="mb" aria-label="Batch"><option value="">All batches</option>${b.map(x => html`<option ${x === f.b ? html`selected` : ''}>${x}</option>`)}</select>` : ''}
      <select id="ms" aria-label="Order">${[['new', 'Newest first'], ['name', 'Name A to Z'], ['end', 'Ending first']].map(([v, t]) => html`<option value="${v}" ${v === f.sort ? html`selected` : ''}>${t}</option>`)}</select></div>
      <nav class="tabsx" aria-label="Show">${KEYS.map(([k, t]) => html`<a href="#/members?f=${k}" class="${k === f.k ? 'on' : ''}" ${k === f.k ? html`aria-current="true"` : ''}>${t} <i>${num(all.filter(m => inKey(m, k)).length)}</i></a>`)}</nav><div class="card flush" id="mlist"></div>`;
  },
  after() { table(); $('#mq').oninput = e => { f.q = e.target.value; table(); }; const on = (id, k) => { const e = $(id); if (e) e.onchange = () => { f[k] = e.value; table(); }; }; on('#mg', 'g'); on('#mb', 'b'); on('#ms', 'sort'); },
  refresh: () => ($('#mq') === document.activeElement ? (table(), true) : false),
  csv() {
    const rows = [['Member no', 'Name', 'Mobile', 'Gender', 'Date of birth', 'Batch', 'Joined', 'Plan', 'Start', 'Last day', 'Status', 'Due', 'Address', 'Emergency contact', 'Emergency mobile']];
    for (const m of list()) { const s = O.statusOf(m), p = s.tail || s.last; rows.push([m.code, m.name, m.mobile, m.gender, dt(m.dob), m.batch, dt(m.joined), p ? p.p.plan : '', p ? dt(p.start) : '', s.key === 'left' ? dt(m.exit.date) : dt(s.till), LABEL[s.key], O.memberDue(m.id), m.addr, m.sosName, m.sosPhone]); }
    download(`Members ${L.today()}.csv`, csv(rows), 'text/csv'); return rows.length - 1;
  },
};
