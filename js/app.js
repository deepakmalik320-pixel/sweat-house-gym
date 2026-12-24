import * as S from './store.js';
import * as L from './logic.js';
import * as O from './ops.js';
import { start as startSync, sync, onSync, onMerged, soon } from './sync.js';
import { acts, go } from './actions.js';
import { html, $, $$, esc, icon, hydrate, toast, applyTheme, brandLogo, chip, avatar, isOwner, tryPin, field, vals, empty, link } from './ui.js';
import home from './pages/home.js';
import checkin, { find } from './pages/checkin.js';
import members from './pages/members.js';
import member from './pages/member.js';
import { join, renew } from './pages/sale.js';
import { bills, bill, billNew } from './pages/bills.js';
import { leads, expenses, setMonth } from './pages/other.js';
import reports from './pages/reports.js';
import settings from './pages/settings.js';
import setup from './pages/setup.js';

const PAGES = { '': home, checkin, members, member, join, renew, bills, bill, 'bill-new': billNew, leads, expenses, reports, settings, setup };
const NAV = [['', 'Home', 'home'], ['checkin', 'Check in', 'door'], ['members', 'Members', 'users'], ['bills', 'Bills', 'bill'], ['leads', 'Enquiries', 'phone'], ['expenses', 'Expenses', 'wallet'], ['reports', 'Reports', 'chart'], ['settings', 'Settings', 'gear']];
const ON = { member: 'members', join: 'members', renew: 'members', bill: 'bills', 'bill-new': 'bills' };
let cur = null, stale = false, day = L.today();

const where = () => { const [path, qs] = (location.hash.slice(1) || '/').split('?'), [, name = '', arg = ''] = path.split('/'); return { name, arg: decodeURIComponent(arg), q: Object.fromEntries(new URLSearchParams(qs || '')), page: PAGES[name] || home }; };
function shell(w) {
  document.body.classList.toggle('bare', !!w.page.bare); const n = ON[w.name] || w.name;
  $('#side').innerHTML = String(html`<a href="#/" class="brand">${brandLogo('blogo')}</a><nav aria-label="Main">${NAV.map(([k, t, i]) => html`<a href="#/${k}" class="${k === n ? 'on' : ''}" ${k === n ? html`aria-current="page"` : ''}>${icon(i)}<span>${t}</span>${(k === 'expenses' || k === 'reports' || k === 'settings') && !isOwner() ? icon('lock', 'lk') : ''}</a>`)}</nav><div id="sync"></div>`);
  $('#tabs').innerHTML = String(html`${NAV.slice(0, 4).map(([k, t, i]) => html`<a href="#/${k}" class="${k === n ? 'on' : ''}" ${k === n ? html`aria-current="page"` : ''}>${icon(i)}<span>${t}</span></a>`)}<details class="menu up"><summary class="${NAV.slice(4).some(x => x[0] === n) ? 'on' : ''}">${icon('more')}<span>More</span></summary><div>${NAV.slice(4).map(([k, t, i]) => html`<a class="btn" href="#/${k}">${icon(i)}<span>${t}</span></a>`)}</div></details>`);
  paintSync();
}
function paintSync() {
  const e = $('#sync'); if (!e) return; const t = sync.at ? new Date(sync.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
  const [c, x] = S.state.name !== 'gym' ? ['demo', 'Sample data'] : { off: ['off', 'Only on this device'], busy: ['busy', 'Saving online'], ok: ['ok', `Saved online ${t}`], offline: ['offline', 'No internet, saved here'], wait: ['busy', 'GitHub is busy, will send soon'], error: ['error', 'Sync needs attention'] }[sync.status];
  e.innerHTML = String(S.state.name !== 'gym' ? (window.GYM_DEMO ? html`<a class="demo" href="#/"><b>Sample data</b></a>` : html`<a class="demo" href="${location.pathname}">Sample data. <b>Go to real app</b></a>`) : html`<a href="#/settings/sync" class="${c}"><i></i>${x}</a>`);
}
function draw(keepScroll) {
  const w = where(), p = w.page, main = $('#main'), y = keepScroll ? scrollY : 0;
  if (cur && cur.page !== p && cur.page.leave) cur.page.leave(); cur = w; stale = false; shell(w); document.title = `${p.title}, ${O.cfg().gym}`;
  const lock = p.owner && !isOwner(), sub = p.sub ? p.sub() : '', act = p.actions && !lock ? p.actions() : '';
  main.innerHTML = String(html`${p.bare ? '' : html`<header class="ptop"><div><h1>${p.title}</h1>${sub ? html`<p>${sub}</p>` : ''}</div><div class="pacts">${act}</div></header>`}<div class="page p-${w.name || 'home'}">${lock ? html`<form class="card step pinbox" id="pinf"><h2>${icon('lock')} Owner PIN</h2><p>This screen is for the owner.</p>${field('PIN', 'pin', '', { type: 'password', req: true, attr: 'inputmode="numeric" autocomplete="off"' })}<p class="err" role="alert" hidden></p><button class="btn pri" type="submit">Open</button></form>` : p.render(w.arg, w.q)}</div>`);
  if (lock) { const f = $('#pinf'); f.elements.pin.focus(); f.onsubmit = async e => { e.preventDefault(); if (await tryPin(vals(f).pin)) draw(); else { const x = $('.err', f); x.textContent = 'Wrong PIN.'; x.hidden = false; f.elements.pin.select(); } }; }
  else if (p.after) Promise.resolve(p.after(w.arg, w.q)).catch(fail);
  hydrate(main); scrollTo(0, y); if (!keepScroll && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
}
const fail = e => { console.error(e); toast(e && e.message ? e.message : 'Something went wrong. Try again.', 'bad'); };
/** Data changed: redraw, unless someone is typing in a form or a dialog is open. */
function refresh() {
  if (!cur) return; paintSync(); const p = cur.page;
  if ($('#dlg').open || $('#dlg2').open || p.keep) { stale = true; return; }
  if (p.refresh && p.refresh() !== false) return;
  draw(true);
}
let rt; S.onChange(() => { clearTimeout(rt); rt = setTimeout(refresh, 30); });
addEventListener('dialog-closed', () => setTimeout(() => { if (stale && cur && !cur.page.keep) refresh(); }, 20));
addEventListener('look', () => draw(true));
addEventListener('hashchange', () => { $$('dialog[open]').forEach(d => d.close()); draw(); });
onMerged(async () => { for (const x of await O.settle()) toast(`${x.name} is now member no. ${x.to}. Two devices had given ${x.from}.`); });
onSync(() => { paintSync(); if (cur && cur.name === 'settings' && cur.arg === 'sync' && !$('#s-sync') && !$('#dlg').open) draw(true); });

const special = {
  letin: id => checkin.letin(id), mcsv: () => toast(`${members.csv()} members saved in Downloads.`, 'ok'), bcsv: () => toast(`${bills.csv()} bills saved in Downloads.`, 'ok'), ecsv: () => toast(`${expenses.csv()} expenses saved in Downloads.`, 'ok'), gstcsv: () => toast(`${reports.gstcsv()} lines saved in Downloads.`, 'ok'),
  dshift: (_, v) => { reports.shift(+v); draw(true); },
};
document.addEventListener('click', e => {
  for (const d of $$('details.menu[open]')) if (!d.contains(e.target) || e.target.closest('.menu > div a, .menu > div button')) d.open = false;
  const b = e.target.closest('[data-act]');
  if (b) { const f = special[b.dataset.act] || acts[b.dataset.act]; if (!f) return; if (b.tagName !== 'A') e.preventDefault(); Promise.resolve(f(b.dataset.id, b.dataset.v)).catch(fail); return; }
  const r = e.target.closest('tr[data-href]'); if (r && !e.target.closest('a,button') && !String(getSelection())) go(r.dataset.href);
});
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.chg; if (!k) return; if (k === 'emonth') setMonth(e.target.value); else reports.set(k, e.target.value); draw(true); });
document.addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !$('dialog[open]')) { e.preventDefault(); $('#gs').focus(); } });

// search from anywhere
const gs = $('#gs'), gl = $('#gsl'); let gp = 0;
const paintSearch = () => { const l = find(gs.value, 7); gp = Math.min(gp, Math.max(0, l.length - 1)); gl.hidden = !gs.value.trim(); gl.innerHTML = String(l.length ? html`${l.map((m, i) => html`<a href="#/member/${m.id}" class="${i === gp ? 'on' : ''}">${avatar(m)}<span><b>${m.name}</b><small>${m.code}, ${m.mobile}</small></span>${chip(O.statusOf(m))}</a>`)}` : html`<p class="none">No member found.</p>`); hydrate(gl); return l; };
gs.addEventListener('input', () => { gp = 0; paintSearch(); }); gs.addEventListener('keydown', e => { const l = find(gs.value, 7); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); gp = (gp + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % (l.length || 1); paintSearch(); } if (e.key === 'Enter' && l[gp]) { e.preventDefault(); go('#/member/' + l[gp].id); } if (e.key === 'Escape') { gs.value = ''; paintSearch(); gs.blur(); } });
addEventListener('hashchange', () => { gs.value = ''; gl.hidden = true; }); document.addEventListener('click', e => { if (!e.target.closest('.gsearch')) gl.hidden = true; });
setInterval(() => { if (L.today() !== day) { day = L.today(); refresh(); } }, 30000);

(async () => {
  const demo = new URLSearchParams(location.search).has('demo') || window.GYM_DEMO;
  await S.open(demo ? 'gym-demo' : 'gym'); await O.loadDevice();
  const seeds = O.PLAN_SEED.filter(p => !S.mem.plans.has(p.id)); if (!S.mem.plans.size) await S.commit(seeds.map(p => ['plans', p]), { remote: true });
  if (demo && !O.cfg().ready) await (await import('./demo.js')).fill();
  applyTheme();
  if (!O.cfg().ready && where().name !== 'setup') history.replaceState(null, '', '#/setup');
  if (!demo) await startSync();
  draw(); document.body.classList.remove('loading');
  if (!S.state.saved && !demo) toast('This browser is not saving data. Open the app in a normal Chrome window.', 'bad');
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.GYM_DEMO) navigator.serviceWorker.register('sw.js').then(r => { r.addEventListener('updatefound', () => { const n = r.installing; n.addEventListener('statechange', () => { if (n.state === 'installed' && navigator.serviceWorker.controller) { const b = $('#upd'); b.hidden = false; b.onclick = () => { n.postMessage('go'); }; } }); }); }).catch(() => {});
  let re = false; if ('serviceWorker' in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!re) { re = true; location.reload(); } });
})().catch(e => { document.body.classList.remove('loading'); $('#main').innerHTML = `<div class="card step"><h2>The app could not start</h2><p>${esc(e.message)}</p></div>`; console.error(e); });
export { empty, link, soon };
