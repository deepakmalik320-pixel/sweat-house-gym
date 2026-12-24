// Small building blocks shared by every screen.
import * as S from './store.js';
import * as L from './logic.js';
import * as O from './ops.js';
import { LOGOS } from './logos.js';

// ---------- safe HTML: every value is escaped unless it was built with html`` ----------
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const out = v => (v == null || v === false || v === true ? '' : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(out).join('') : esc(v));
export const html = (st, ...v) => new Safe(st.reduce((a, s, i) => a + s + (i < v.length ? out(v[i]) : ''), ''));
export const raw = s => new Safe(s);
export const $ = (q, r = document) => r.querySelector(q);
export const $$ = (q, r = document) => [...r.querySelectorAll(q)];

// ---------- words and numbers ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dt = d => (d ? `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '');
export const ds = d => (d ? `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}${d.slice(0, 4) === L.today().slice(0, 4) ? '' : ' ' + d.slice(2, 4)}` : '');
export const dw = d => DOW[new Date(L.toN(d) * 864e5).getUTCDay()];
export const monthName = ym => `${MON[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const tm = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
export const inr = n => (n < 0 ? '−' : '') + '₹' + Math.abs(+n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(L.r2(+n || 0)) ? 0 : 2 });
export const num = n => (+n || 0).toLocaleString('en-IN');
export const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
export const daysText = n => (n === 0 ? 'ends today' : n === 1 ? '1 day left' : `${n} days left`);

// ---------- icons ----------
const I = {
  home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10', door: 'M14 4h5v16h-5M3 12h11m-4-4l4 4-4 4', users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.4a3.5 3.5 0 010 6.3M18 14.4c2.1.8 3.5 2.8 3.5 5.6',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', phone: 'M5 3h4l2 5-2.5 1.5a11 11 0 006 6L16 13l5 2v4a2 2 0 01-2 2A16 16 0 013 5a2 2 0 012-2z', wallet: 'M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2zM3 7l12-4v4M17 13.5h.01',
  chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3', gear: 'M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM12 2v3M12 19v3M4.9 4.9L7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1',
  plus: 'M12 5v14M5 12h14', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4', pause: 'M8 5v14M16 5v14', play: 'M7 4l12 8-12 8z', renew: 'M20 11a8 8 0 00-14.5-4M4 4v4h4M4 13a8 8 0 0014.5 4M20 20v-4h-4', exit: 'M10 4H5v16h5M9 12h12m-4-4l4 4-4 4',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', wa: 'M4 20l1.3-4A8 8 0 118.4 19zM9 9c0 3 3 6 6 6l1-1.7-2-1.2-1 .9c-.9-.4-1.8-1.3-2.2-2.2l.9-1L10.600 8z', print: 'M7 9V3h10v6M7 17H4v-8h16v8h-3M7 14h10v7H7z', down: 'M12 4v11m-5-5l5 5 5-5M5 20h14',
  x: 'M6 6l12 12M18 6L6 18', check: 'M5 13l4.500 4.500L19 8', card: 'M3 6h18v12H3zM7 14h4M14 10h4M14 14h4', more: 'M5 12h.01M12 12h.01M19 12h.01', cloud: 'M7 18a4.500 4.500 0 01-.5-9A6 6 0 0118 10.500 3.800 3.800 0 0117.500 18z', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3', back: 'M15 5l-7 7 7 7',
  cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7z', share: 'M12 15V4m-4 4l4-4 4 4M5 13v7h14v-7', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', warn: 'M12 4l9 16H3zM12 10v4M12 17h.01',
};
export const icon = (n, cls = '') => raw(`<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`);

// ---------- brand ----------
export const COLORS = {
  4: { name: 'Green and yellow', bg: '#0C3B2E', ink: '#FFF6E0', a1: '#FFCB45', a2: '#F0A81E', on: '#1D1600', p1: '#E89E0F', p2: '#C98306' },
  0: { name: 'Black and orange', bg: '#111214', ink: '#FFFFFF', a1: '#FF6B2C', a2: '#EE430B', on: '#1A0A02', p1: '#F9602A', p2: '#DC3D08' },
  1: { name: 'Navy and blue', bg: '#0B1B3A', ink: '#FFFFFF', a1: '#38AEFF', a2: '#0F86EA', on: '#04142B', p1: '#1E97F2', p2: '#0B6FC9' },
  2: { name: 'Black and red', bg: '#17181C', ink: '#FFFFFF', a1: '#F5434D', a2: '#C81B2A', on: '#1C0204', p1: '#EE2F3A', p2: '#BF1220' },
  3: { name: 'Purple and pink', bg: '#2A1145', ink: '#FFFFFF', a1: '#FF6BAA', a2: '#EC3D8A', on: '#23051A', p1: '#EC3D8A', p2: '#C4216B' },
  5: { name: 'Black and lime', bg: '#0F1210', ink: '#FFFFFF', a1: '#C6F432', a2: '#A5D411', on: '#121A00', p1: '#6E8F00', p2: '#587300' },
  6: { name: 'Black and gold', bg: '#0E0E10', ink: '#FFF8E6', a1: '#E3B252', a2: '#C08A2B', on: '#1C1303', p1: '#B07A1C', p2: '#8E5F10' },
};
export const theme = () => COLORS[O.cfg().logo.color] || COLORS[4];
/** Logo as SVG text. on='dark' for the app's side bar, 'paper' for bills. */
export function logoSvg(design, colors, on = 'dark', size = '') {
  const [box, art] = LOGOS[design] || LOGOS.A, c = colors, p = on === 'paper';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" ${size}>${art.replaceAll('§i', p ? (design === 'C' ? c.p1 : '#15181A') : c.ink).replaceAll('§1', p ? (design === 'C' ? c.a1 : c.p1) : c.a1).replaceAll('§2', p ? c.p2 : c.a2).replaceAll('§b', p && design !== 'C' ? '#FFFFFF' : c.bg)}</svg>`;
}
export function brandLogo(cls) {
  const s = O.cfg();
  if (s.logo.img) return html`<img class="${cls}" src="${s.logo.img}" alt="${s.gym}">`;
  if (s.logo.design === 'T') return html`<span class="${cls} tlogo">${s.gym}</span>`;
  return html`<span class="${cls}" role="img" aria-label="${s.gym}">${raw(logoSvg(s.logo.design, theme()))}</span>`;
}
export function applyTheme() {
  const c = theme(), r = document.documentElement.style;
  r.setProperty('--brand', c.bg); r.setProperty('--brand-ink', c.ink); r.setProperty('--accent', c.a1); r.setProperty('--accent2', c.a2); r.setProperty('--on-accent', c.on);
  const m = $('meta[name=theme-color]'); if (m) m.content = c.bg;
}

// ---------- pieces ----------
export const btn = (label, act, o = {}) => html`<button type="${o.submit ? 'submit' : 'button'}" class="btn ${o.kind || ''} ${o.small ? 'sm' : ''}" ${raw(act ? `data-act="${esc(act)}"` : '')} ${raw(o.id != null ? `data-id="${esc(o.id)}"` : '')} ${raw(o.v != null ? `data-v="${esc(o.v)}"` : '')} ${raw(o.disabled ? 'disabled' : '')} ${raw(o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : '')}>${o.icon ? icon(o.icon) : ''}${label ? html`<span>${label}</span>` : ''}</button>`;
export const link = (label, href, o = {}) => html`<a class="btn ${o.kind || ''} ${o.small ? 'sm' : ''}" href="${href}" ${raw(o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : '')}>${o.icon ? icon(o.icon) : ''}${label ? html`<span>${label}</span>` : ''}</a>`;
/** Browsers show dates as 12/24/2026 or 24/12/2026 depending on their language, so the date is also written in words. */
const dateWords = v => (v && /^\d{4}-\d\d-\d\d$/.test(v) && v > '1900' ? `${dw(v)}, ${dt(v)}` : ' ');
const onDate = e => { const n = e.target; if (n && n.type === 'date' && n.nextElementSibling && n.nextElementSibling.className === 'dw') n.nextElementSibling.textContent = dateWords(n.value); };
if (typeof document !== 'undefined') { document.addEventListener('input', onDate); document.addEventListener('change', onDate); }
/** Set a date field from code and keep its words right. */
export const setDate = (n, v) => { n.value = v; onDate({ target: n }); };
let fid = 0;
export function field(label, name, value, o = {}) {
  const id = `f${++fid}`, at = `id="${id}" name="${esc(name)}" ${o.req ? 'required' : ''} ${o.attr || ''} ${o.hint ? `aria-describedby="${id}h"` : ''}`;
  let c;
  if (o.options) c = html`<select ${raw(at)}>${o.options.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return html`<option value="${v}" ${raw(String(v) === String(value ?? '') ? 'selected' : '')}>${t}</option>`; })}</select>`;
  else if (o.type === 'area') c = html`<textarea ${raw(at)} rows="${o.rows || 2}">${value ?? ''}</textarea>`;
  else if (o.pre) c = html`<span class="pre"><i>${o.pre}</i><input type="${o.type || 'text'}" value="${value ?? ''}" ${raw(at)}></span>`;
  else c = html`<input type="${o.type || 'text'}" value="${value ?? ''}" ${raw(at)}>${o.type === 'date' ? html`<small class="dw">${dateWords(value)}</small>` : ''}`;
  return html`<div class="f ${o.cls || ''}"><label for="${id}">${label}${o.req ? html` <em>*</em>` : ''}</label>${c}${o.hint ? html`<small id="${id}h">${o.hint}</small>` : ''}</div>`;
}
export const pills = (label, name, options, value, o = {}) => html`<fieldset class="pills ${o.cls || ''}"><legend>${label}${o.req ? html` <em>*</em>` : ''}</legend><div>${options.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return html`<label><input type="radio" name="${name}" value="${v}" ${raw(String(v) === String(value ?? '') ? 'checked' : '')} ${raw(o.req ? 'required' : '')}><span>${t}</span></label>`; })}</div></fieldset>`;
export const MODES = ['Cash', 'UPI', 'Card', 'Bank'];
export const empty = (title, text, action) => html`<div class="empty"><strong>${title}</strong>${text ? html`<p>${text}</p>` : ''}${action || ''}</div>`;

export const LABEL = { active: 'Active', soon: 'Ending soon', paused: 'Paused', expired: 'Expired', upcoming: 'Not started', left: 'Left', none: 'No plan' };
export function chip(st) {
  const t = { active: 'Active', soon: st.left === 0 ? 'Ends today' : st.left === 1 ? '1 day left' : `${st.left} days left`, paused: 'Paused', expired: st.since === 1 ? 'Expired yesterday' : `Expired ${st.since} days ago`, upcoming: st.next ? `Starts ${ds(st.next.start)}` : 'Not started', left: 'Left', none: 'No plan' }[st.key];
  return html`<span class="chip ${st.key}">${t}</span>`;
}
export const avatar = (m, cls = '') => html`<span class="av ${cls}" data-photo="${m.id}" aria-hidden="true">${(m.name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>`;
export async function hydrate(root = document) {
  for (const el of $$('[data-photo]', root)) { const id = el.dataset.photo; S.photo(id).then(p => { if (p && el.dataset.photo === id) el.innerHTML = `<img src="${esc(p)}" alt="">`; }); }
}
/** The membership drawn as a bar: used days, paused days, days left. */
export function periodBar(r, D = L.today()) {
  const total = Math.max(1, L.diff(r.start, r.end) + 1), pc = n => Math.max(0, Math.min(100, n / total * 100)), used = D < r.start ? 0 : pc(L.diff(r.start, D) + (D > r.end ? 1 : 0));
  return html`<span class="bar" role="img" aria-label="${`${dt(r.start)} to ${dt(r.end)}${r.paused ? `, paused ${plural(r.paused, 'day')}` : ''}`}"><i class="u" style="width:${used.toFixed(1)}%"></i>${(r.p.pauses || []).map(z => { const n = z.to ? L.diff(z.from, z.to) + 1 : L.pauseDays(z, D); return n > 0 ? html`<i class="z" style="left:${pc(L.diff(r.start, z.from)).toFixed(1)}%;width:${pc(n).toFixed(1)}%"></i>` : ''; })}</span>`;
}

// ---------- messages on screen ----------
let tt;
export function toast(msg, kind = '') {
  const t = $('#toast'); t.className = 'show ' + kind; t.textContent = msg; clearTimeout(tt); tt = setTimeout(() => (t.className = ''), kind === 'bad' ? 7000 : 3500);
}
/** Open a form in a dialog. onSubmit gets the values; if it throws, the message is shown and the dialog stays open. */
export function ask({ title, body, ok = 'Save', kind = 'pri', onSubmit, onOpen, wide, cancel = 'Cancel', host = '#dlg' }) {
  const d = $(host);
  if (d.open) d.close();
  d.className = wide ? 'wide' : '';
  d.innerHTML = out(html`<form method="dialog" novalidate><header><h2>${title}</h2><button type="button" class="x" data-close aria-label="Close">${icon('x')}</button></header><div class="body">${body}</div><p class="err" role="alert" hidden></p><footer>${cancel ? html`<button type="button" class="btn" data-close>${cancel}</button>` : ''}${ok ? html`<button class="btn ${kind}" type="submit">${ok}</button>` : ''}</footer></form>`);
  const form = $('form', d), err = $('.err', d);
  return new Promise(resolve => {
    let value;
    const close = v => { value = v; d.close(); };
    d.onclose = () => { d.innerHTML = ''; resolve(value); dispatchEvent(new Event('dialog-closed')); };
    $$('[data-close]', d).forEach(b => (b.onclick = () => close(undefined)));
    form.onsubmit = async e => {
      e.preventDefault(); err.hidden = true;
      const bad = $$('input,select,textarea', form).find(i => !i.checkValidity()), sub = $('[type=submit]', form);
      if (bad) { err.textContent = `${bad.labels && bad.labels[0] ? bad.labels[0].textContent.replace(' *', '') : 'A field'}: ${bad.validationMessage}`; err.hidden = false; bad.focus(); return; }
      if (sub) sub.disabled = true;
      try { const r = onSubmit ? await onSubmit(vals(form), form) : true; if (r !== false) close(r === undefined ? true : r); } catch (x) { err.textContent = x.message; err.hidden = false; } finally { if (sub) sub.disabled = false; }
    };
    d.showModal(); if (onOpen) onOpen(form, close);
    const first = $('[autofocus]', form) || $('.body input:not([type=radio]):not([type=hidden]),.body select,.body textarea', form); if (first) first.focus();
  });
}
export const sure = (title, text, ok, kind = 'bad') => ask({ title, body: html`<p>${text}</p>`, ok, kind, host: '#dlg2', onSubmit: () => true });
export const vals = form => { const o = {}; for (const [k, v] of new FormData(form)) o[k] = typeof v === 'string' ? v.trim() : v; return o; };

// ---------- WhatsApp ----------
export const waUrl = (mobile, text) => `https://wa.me/91${L.cleanMobile(mobile)}?text=${encodeURIComponent(text)}`;
export function message(kind, m, extra = {}) {
  const s = O.cfg(), st = m.code ? O.statusOf(m) : { key: 'none' }, r = st.tail || st.last;
  return L.fillText(s.msg[kind], { name: (m.name || '').split(/\s+/)[0], gym: s.gym, id: m.code, phone: s.phone, upi: s.upi ? 'UPI: ' + s.upi : '', plan: r ? r.p.plan : '', start: r ? dt(r.start) : '', end: r ? dt(st.till || r.end) : '', due: m.code ? inr(O.memberDue(m.id)) : '', ...extra });
}
export const waBtn = (kind, m, o = {}) => {
  const sent = m.sent && m.sent[kind], coll = o.coll || 'members';
  return html`<a class="btn sm wa ${sent ? 'done' : ''}" target="_blank" rel="noopener" href="${waUrl(m.mobile, message(kind, m, o.extra))}" data-act="sent" data-id="${m.id}" data-v="${coll}|${kind}" title="Send on WhatsApp">${icon('wa')}<span>${sent ? `Sent ${ds(sent)}` : o.label || 'WhatsApp'}</span></a>`;
};

// ---------- owner PIN ----------
let until = 0;
async function pinHash(pin, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return [...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 150000, hash: 'SHA-256' }, k, 256))].map(x => x.toString(16).padStart(2, '0')).join('');
}
export const isOwner = () => !O.cfg().ownerPin || Date.now() < until;
export const lockNow = () => { until = 0; };
export async function setPin(pin) { const salt = S.newId() + S.newId(); await O.saveCfg({ ownerPin: pin ? { salt, hash: await pinHash(pin, salt) } : null }); until = Date.now() + 9e5; }
export async function tryPin(pin) { const p = O.cfg().ownerPin; if (p && (await pinHash(pin, p.salt)) !== p.hash) return false; until = Date.now() + 9e5; return true; }
/** Owner-only steps ask for the PIN when one is set. */
export async function owner() {
  if (isOwner()) return true;
  return !!(await ask({ title: 'Owner PIN', body: field('Enter the owner PIN to continue', 'pin', '', { type: 'password', req: true, attr: 'inputmode="numeric" autocomplete="off" autofocus' }), ok: 'Unlock', host: '#dlg2', onSubmit: async v => { if (!(await tryPin(v.pin))) throw new Error('Wrong PIN.'); } }));
}

// ---------- files ----------
/** The sample copy shown inside Claude cannot print or save files. */
export const realOnly = () => { if (window.GYM_DEMO) throw new Error('Print and downloads work in the real app, not in this sample.'); };
export function download(name, data, type) {
  realOnly();
  const b = data instanceof Blob ? data : new Blob([data], { type }), a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
/** Table to a file Excel opens. A leading = + - @ is made harmless, so a typed name can never run as a formula. */
export const csv = rows => '\ufeff' + rows.map(r => r.map(c => { let t = String(c == null ? '' : c); if (typeof c !== 'number' && /^[=+\-@\t]/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\r\n');
export async function shrink(src, w, h, q = 0.82) {
  const im = new Image(); im.src = src instanceof Blob ? URL.createObjectURL(src) : src; await im.decode();
  const k = Math.max(w / im.width, h / im.height), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k);
  return c.toDataURL('image/jpeg', q);
}
/** Take a photo with the camera, or pick a file. Resolves to a small JPEG, or null. */
export async function takePhoto() {
  let stream = null, shot = null;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 960 }, height: { ideal: 960 } } }); } catch (e) { stream = null; }
  await ask({
    title: 'Photo', ok: null, cancel: 'Cancel', host: '#dlg2',
    body: html`${stream ? html`<video class="cam" autoplay playsinline muted></video><button type="button" class="btn pri big" id="snap">${icon('cam')}<span>Take photo</span></button>` : html`<p>The camera is not available or was not allowed. Choose a photo instead.</p>`}<label class="btn big">${icon('down')}<span>Choose from files</span><input type="file" accept="image/*" id="pick" hidden></label>`,
    onOpen: (form, close) => {
      const v = $('video', form); if (v) v.srcObject = stream;
      if (v) $('#snap', form).onclick = async () => { const n = Math.min(v.videoWidth, v.videoHeight), c = document.createElement('canvas'); c.width = c.height = 360; c.getContext('2d').drawImage(v, (v.videoWidth - n) / 2, (v.videoHeight - n) / 2, n, n, 0, 0, 360, 360); shot = c.toDataURL('image/jpeg', 0.82); close(true); };
      $('#pick', form).onchange = async e => { if (e.target.files[0]) { try { shot = await shrink(e.target.files[0], 360, 360); close(true); } catch (x) { toast('This file is not a photo the app can read.', 'bad'); } } };
    },
  });
  if (stream) stream.getTracks().forEach(t => t.stop());
  return shot;
}
