// First start: a few questions, or connect to data that already exists.
import * as S from '../store.js';
import * as L from '../logic.js';
import * as O from '../ops.js';
import { html, $, $$, field, pills, btn, icon, vals, brandLogo } from '../ui.js';
import { link, readCode } from './settings.js';
import { go } from '../actions.js';

export default {
  title: 'Start', bare: true, keep: true,
  render(t) {
    const s = O.cfg();
    if (t === 'connect') return html`<div class="setup"><header>${brandLogo('blogo')}</header><form class="card step" id="s-code" novalidate><h1>Connect this device</h1><p>On the main device open Settings, <b>Phone and MacBook together</b>, and press <b>Copy connection code</b>.</p>${field('Connection code', 'code', '', { type: 'area', rows: 4, req: true, attr: 'autocomplete="off" spellcheck="false" placeholder="GYM1...."' })}${field('Name of this device', 'dev', '', { attr: 'placeholder="Owner phone"' })}<p class="err" role="alert" hidden></p><div class="row"><a class="btn" href="#/setup">Back</a><button class="btn pri" type="submit">Connect</button></div></form></div>`;
    return html`<div class="setup"><header>${brandLogo('blogo')}</header><form class="card step" id="s-start" novalidate><h1>Set up your gym</h1><p>Two minutes. Everything can be changed later in Settings.</p><div class="grid">${field('Gym name', 'gym', s.gym, { req: true })}${field('Phone', 'phone', s.phone, { type: 'tel', attr: 'inputmode="tel"' })}${field('Address', 'addr', s.addr)}${field('City or district', 'city', s.city)}</div>
      <h2>Fees</h2><p class="none">Leave a plan blank if you do not sell it.</p><div class="grid">${O.plans(true).map(p => field(p.name, 'p_' + p.id, p.price ?? '', { type: 'number', pre: '₹', attr: 'min="0" inputmode="decimal"' }))}${field('Admission fee, once', 'admission', s.admission || '', { type: 'number', pre: '₹', attr: 'min="0" inputmode="decimal"' })}</div>
      <h2>GST</h2>${pills('Is the gym registered under GST?', 'gstMode', [['none', 'No'], ['regular', 'Yes, regular'], ['composition', 'Yes, composition']], s.gstMode)}<div class="gx" hidden>${field('GSTIN', 'gstin', s.gstin, { attr: 'maxlength="15" style="text-transform:uppercase"' })}</div>
      <p class="err" role="alert" hidden></p><div class="row"><button class="btn pri big" type="submit">${icon('check')}<span>Start using the app</span></button></div></form><p class="alt"><a class="btn" href="#/setup/connect">${icon('cloud')}<span>I already use this app on another device</span></a><a class="btn" href="?demo#/">See it with sample data</a></p></div>`;
  },
  after(t) {
    const f = $('#s-start'), c = $('#s-code'), err = (x, e) => { const n = $('.err', x); n.textContent = e.message; n.hidden = false; };
    if (c) c.onsubmit = async e => { e.preventDefault(); const v = vals(c), b = $('[type=submit]', c); b.disabled = true; b.textContent = 'Connecting...'; try { await link(readCode(v.code), v.dev); if (!O.cfg().ready) go('#/setup'); } catch (x) { err(c, x); } finally { b.disabled = false; b.textContent = 'Connect'; } };
    if (!f) return;
    f.addEventListener('input', () => { $('.gx', f).hidden = f.elements.gstMode.value === 'none'; });
    f.onsubmit = async e => {
      e.preventDefault(); const v = vals(f);
      try {
        if (!v.gym) throw new Error('Write the gym name.'); if (v.gstMode !== 'none' && !L.okGstin(v.gstin)) throw new Error('This GSTIN is not correct. Check it once more.');
        await S.commit(O.plans(true).map(p => { const x = v['p_' + p.id]; return ['plans', { ...p, price: x === '' ? null : +x, on: x !== '' || $$('[name^=p_]', f).every(i => i.value === '') }]; }));
        await O.saveCfg({ ready: true, gym: v.gym, phone: v.phone, addr: v.addr, city: v.city, admission: +v.admission || 0, gstMode: v.gstMode, gstin: (v.gstin || '').toUpperCase() }); go('#/');
      } catch (x) { err(f, x); }
    };
  },
};
export { btn };
