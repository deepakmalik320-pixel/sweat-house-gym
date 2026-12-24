import * as S from '../store.js';
import * as L from '../logic.js';
import * as O from '../ops.js';
import { sync } from '../sync.js';
import { html, icon, link, btn, chip, avatar, waBtn, inr, num, dt, ds, dw, plural, empty, isOwner } from '../ui.js';

const row = (m, sub, right) => html`<li><a class="who" href="#/member/${m.id}">${avatar(m)}<span><b>${m.name}</b><small>${sub}</small></span></a><span class="do">${right}</span></li>`;
const box = (title, count, list, more, none) => html`<section class="card list"><header><h2>${title}${count ? html` <i>${num(count)}</i>` : ''}</h2>${more || ''}</header>${count ? html`<ul>${list}</ul>` : html`<p class="none">${none}</p>`}</section>`;

export default {
  title: 'Home',
  render() {
    const D = L.today(), s = O.cfg(), ms = O.members(), st = ms.map(m => [m, O.statusOf(m, D)]), is = (...k) => st.filter(x => k.includes(x[1].key));
    if (!ms.length) return html`${note()}<section class="hello card"><h2>${s.gym} is ready</h2><p>Add your first member. The bill, the last day and the reminders are made for you.</p><div class="row">${link('Add first member', '#/join', { icon: 'plus', kind: 'pri' })}${link('Set plan prices', '#/settings/plans', { icon: 'gear' })}${html`<a class="btn" href="?demo#/">See it with sample data</a>`}</div></section>`;
    const act = is('active', 'soon', 'paused'), soon = is('soon').sort((a, b) => a[1].left - b[1].left), exp = is('expired').filter(x => x[1].since <= 45).sort((a, b) => a[1].since - b[1].since);
    const due = ms.map(m => [m, O.memberDue(m.id)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), money = O.moneyBetween(D, D), visits = S.all('visits').filter(v => v.date === D), inside = visits.filter(v => !v.out);
    const paused = is('paused'), absent = st.filter(([m, x]) => ['active', 'soon'].includes(x.key)).map(([m, x]) => { const v = O.visitsOf(m.id)[0], from = L.maxDate(v ? v.date : '0', x.cur.start); return [m, L.diff(from, D), !v]; }).filter(x => x[1] >= s.absent).sort((a, b) => b[1] - a[1]);
    const bday = ms.filter(m => m.dob && !m.exit && m.dob.slice(5) === D.slice(5)), leads = S.all('leads').filter(l => ['New', 'Follow up'].includes(l.status) && l.next && l.next <= D), g = k => act.filter(x => x[0].gender === k).length, split = [[g('Male'), 'men'], [g('Female'), 'women'], [g('Other'), 'other']].filter((x, i) => i < 2 || x[0]).map(([n, t]) => `${num(n)} ${t}`).join(', ');
    const byMode = money.inn.reduce((o, p) => ((o[p.mode] = (o[p.mode] || 0) + p.amount), o), {}), modes = Object.entries(byMode).map(([k, v]) => `${k} ${inr(v)}`).join(', ');
    const tile = (href, n, label, sub, k) => html`<a class="tile ${k || ''}" href="${href}"><b>${n}</b><span>${label}</span><small>${sub}</small></a>`;
    return html`${note()}
      <div class="tiles">
        ${tile('#/members?f=active', num(act.length), 'Active members', split)}
        ${tile('#/checkin', num(visits.length), 'Came today', `${num(inside.length)} inside now`)}
        ${isOwner() ? tile('#/reports/day', inr(money.in), 'Collected today', modes || 'Nothing yet') : ''}
        ${tile('#/members?f=soon', num(soon.length), `Ending in ${s.soon} days`, soon.length ? `First: ${ds(soon[0][1].till)}` : 'None', soon.length ? 'warn' : '')}
        ${tile('#/members?f=expired', num(exp.length), 'Expired, not renewed', 'Last 45 days', exp.length ? 'bad' : '')}
        ${tile('#/members?f=due', inr(due.reduce((a, x) => a + x[1], 0)), 'Fees due', plural(due.length, 'member'), due.length ? 'bad' : '')}
      </div>
      <div class="cols"><div class="stackc">
        ${box('Renewals to follow up', soon.length + exp.length, [...soon, ...exp].slice(0, 8).map(([m, x]) => row(m, html`${x.tail.p.plan}, ${x.key === 'soon' ? 'ends' : 'ended'} ${ds(x.till)} ${chip(x)}`, html`${waBtn(x.key, m)}${link('Renew', '#/renew/' + m.id, { small: true, kind: 'pri' })}`)), soon.length + exp.length > 8 ? link('See all', '#/members?f=soon', { small: true }) : '', 'Nobody\'s membership is ending. Good.')}
        ${absent.length ? box(`Not seen for ${s.absent} days or more`, absent.length, absent.slice(0, 6).map(([m, n, never]) => row(m, never ? 'Has not come since the plan started' : `Last came ${plural(n, 'day')} ago`, waBtn('absent', m, { extra: { days: n } })))) : ''}
        </div><div class="stackc">
        ${box('Fees due', due.length, due.slice(0, 8).map(([m, d]) => row(m, html`<b class="badt">${inr(d)}</b> since ${ds(O.billsOf(m.id).filter(i => O.duesOf(i).due > 0).at(-1).date)}`, html`${waBtn('due', m)}${btn('Collect', 'collect', { id: m.id, small: true, kind: 'pri' })}`)), due.length > 8 ? link('See all', '#/members?f=due', { small: true }) : '', 'All fees are paid.')}
        ${paused.length ? box('Paused now', paused.length, paused.slice(0, 6).map(([m, x]) => row(m, `Since ${ds(x.pause.from)}${x.pause.to ? `, back on ${ds(L.addDays(x.pause.to, 1))}` : ', no end date'}`, btn('Resume', 'resume', { id: m.id, small: true, icon: 'play' })))) : ''}
        ${leads.length ? box('Enquiries to call today', leads.length, leads.slice(0, 6).map(l => html`<li><a class="who" href="#/leads"><span class="av">${icon('phone')}</span><span><b>${l.name}</b><small>${l.interest || 'Enquiry'}, ${l.mobile}</small></span></a><span class="do">${waBtn('lead', l, { coll: 'leads' })}</span></li>`)) : ''}
        ${bday.length ? box('Birthday today', bday.length, bday.map(m => row(m, `Turns ${L.ageOn(m.dob, D)}`, waBtn('birthday', m, { label: 'Wish' })))) : ''}
      </div></div>`;
  },
  actions: () => html`${link('Renew', '#/members?f=soon', { icon: 'renew' })}${link('New member', '#/join', { icon: 'plus', kind: 'pri' })}`,
  sub: () => `${dw(L.today())}, ${dt(L.today())}`,
};
function note() {
  if (S.state.name !== 'gym') return html`<div class="banner">${icon('users')}<p><b>This is a sample gym.</b> Names and money here are made up. Try anything; do not add real members here.</p>${window.GYM_DEMO ? '' : html`<a class="btn sm" href="${location.pathname}">Go to real app</a>`}</div>`;
  if (!S.state.saved) return html`<div class="banner bad">${icon('warn')}<p><b>This browser is not saving data.</b> Private or preview windows do this. Open the app in a normal Chrome window before real use.</p></div>`;
  if (sync.cfg) return '';
  return S.all('members').length ? html`<div class="banner">${icon('cloud')}<p><b>Your data is only on this device.</b> Turn on online sync to see it on your phone too, and to be safe if this device breaks.</p>${link('Set up', '#/settings/sync', { small: true })}</div>` : '';
}
