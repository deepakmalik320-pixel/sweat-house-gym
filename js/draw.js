// Bills, receipts, cards and forms. Each is drawn once on a canvas, so the screen, the print and the PDF are always the same,
// and Hindi names and the rupee sign print correctly.
import * as S from './store.js';
import * as L from './logic.js';
import * as O from './ops.js';
import { encode } from './vendor/uqr.js';
import { theme, logoSvg, dt, tm, inr, $, html, realOnly } from './ui.js';

const INK = '#15181A', MUT = '#5B6460', LINE = '#D5DAD4', K = 3;   // K: drawing scale, sharp enough for print
class Pen {
  constructor(w, h) { this.c = document.createElement('canvas'); this.c.width = w * K; this.c.height = h * K; this.x = this.c.getContext('2d'); this.x.scale(K, K); this.x.fillStyle = '#fff'; this.x.fillRect(0, 0, w, h); this.x.textBaseline = 'alphabetic'; this.w = w; this.h = h; }
  font(o) { this.x.font = `${o.w || 400} ${o.s || 12}px ${o.f === 'A' ? 'Anton, Impact, sans-serif' : 'Mukta, "Noto Sans Devanagari", sans-serif'}`; this.x.fillStyle = o.c || INK; this.x.textAlign = o.a || 'left'; if ('letterSpacing' in this.x) this.x.letterSpacing = (o.ls || 0) + 'px'; }
  width(t, o) { this.font(o); return this.x.measureText(t).width; }
  fit(t, o) { t = String(t); if (!o.max) return t; this.font(o); if (this.x.measureText(t).width <= o.max) return t; while (t.length > 1 && this.x.measureText(t + '…').width > o.max) t = t.slice(0, -1); return t.trimEnd() + '…'; }
  text(t, x, y, o = {}) { if (t == null || t === '') return this; const s = this.fit(t, o); this.font(o); this.x.fillText(s, x, y); return this; }
  lines(t, max, o) { this.font(o); const out = []; for (const para of String(t || '').split('\n')) { let l = ''; for (const w of para.split(/\s+/)) { const n = l ? l + ' ' + w : w; if (l && this.x.measureText(n).width > max) { out.push(l); l = w; } else l = n; } out.push(l); } return out; }
  wrap(t, x, y, max, lh, o = {}) { for (const l of this.lines(t, max, o)) { this.text(l, x, y, o); y += lh; } return y; }
  line(x1, y1, x2, y2, c = LINE, w = 1) { this.x.strokeStyle = c; this.x.lineWidth = w; this.x.beginPath(); this.x.moveTo(x1, y1); this.x.lineTo(x2, y2); this.x.stroke(); return this; }
  box(x, y, w, h, c, r = 0) { this.x.fillStyle = c; this.x.beginPath(); this.x.roundRect(x, y, w, h, r); this.x.fill(); return this; }
  frame(x, y, w, h, c = LINE, r = 0, lw = 1) { this.x.strokeStyle = c; this.x.lineWidth = lw; this.x.beginPath(); this.x.roundRect(x, y, w, h, r); this.x.stroke(); return this; }
  image(im, x, y, w, h, cover) { if (!im) return this; const f = cover ? Math.max(w / im.width, h / im.height) : Math.min(w / im.width, h / im.height), iw = im.width * f, ih = im.height * f; this.x.save(); if (cover) { this.x.beginPath(); this.x.roundRect(x, y, w, h, cover === true ? 0 : cover); this.x.clip(); } this.x.drawImage(im, cover ? x + (w - iw) / 2 : x, cover ? y + (h - ih) / 2 : y + (h - ih) / 2, iw, ih); this.x.restore(); return this; }
  qr(t, x, y, size) { const q = encode(t, { ecc: 'M', border: 2 }), n = q.size, u = size / n; this.box(x, y, size, size, '#fff'); this.x.fillStyle = '#000'; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.data[r][c]) this.x.fillRect(x + c * u, y + r * u, u + 0.04, u + 0.04); return this; }
}
const load = async src => { if (!src) return null; const im = new Image(); im.src = src; try { await im.decode(); return im; } catch (e) { return null; } };
async function logo(on = 'paper') {
  const s = O.cfg(); if (s.logo.img) return load(s.logo.img); if (s.logo.design === 'T') return null;
  return load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logoSvg(s.logo.design, theme(), on, 'width="900" height="900"')));
}
async function fonts(text = '') {
  const t = 'AaBb0₹' + text;
  await Promise.all(['400 12px Mukta', '600 12px Mukta', '700 12px Mukta', '400 20px Anton'].map(f => document.fonts.load(f, t).catch(() => {})));
}
/** Gym name, address and logo at the top of every paper. Returns the y below it. */
function head(p, im, seller, title, rows, M = 30) {
  const c = theme(), R = p.w - M; let x = M;
  p.box(0, 0, p.w, 7, c.bg).box(0, 7, p.w, 2.5, c.p1);
  if (im) { const w = Math.min(96, 78 * im.width / im.height); p.image(im, M, 24, w, 78); x = M + w + 14; }
  p.text(seller.gym, x, 40, { s: 17, w: 700, max: R - x - 150 });
  let y = 55; if (seller.legal && seller.legal !== seller.gym) { p.text(seller.legal, x, y, { s: 10.5, c: MUT, max: R - x - 150 }); y += 13.500; }
  y = p.wrap(seller.addr, x, y, R - x - 150, 13, { s: 10.5, c: MUT });
  if (seller.phone) { p.text('Phone: ' + seller.phone, x, y, { s: 10.5, c: MUT }); y += 13; }
  if (seller.gstin) p.text('GSTIN: ' + seller.gstin, x, y, { s: 10.5, w: 600 });
  p.text(title, R, 43, { f: 'A', s: 21, a: 'right', c: c.bg, ls: 0.4 });
  let ry = 60; for (const [k, v] of rows) { p.text(v, R, ry, { s: 11, w: 600, a: 'right' }); p.text(k, R - p.width(v, { s: 11, w: 600 }) - 6, ry, { s: 10.5, c: MUT, a: 'right' }); ry += 14.500; }
  return Math.max(112, y + 14);
}
const TITLE = { none: 'INVOICE', regular: 'TAX INVOICE', composition: 'BILL OF SUPPLY' };
const per = sub => { const [a, b] = sub.split('|'); return `${dt(a)} to ${dt(b)}`; };

/** The bill. A5, which also reads well on a phone. */
export async function drawInvoice(inv) {
  const s = O.cfg(), d = O.duesOf(inv), pays = O.paysOf(inv).filter(x => !x.void && !x.adj), notes = O.notesOf(inv), gst = inv.mode === 'regular', c = theme(), M = 30, W = 560, R = W - M;
  await fonts(inv.cust.name + inv.items.map(i => i.desc).join('') + inv.seller.gym + s.terms);
  const im = await logo(), pre = new Pen(10, 10), termL = pre.lines(s.terms, 300, { s: 9.5 }).length;
  const H = Math.max(794, 470 + inv.items.length * 40 + (gst ? 66 : 20) + (pays.length + notes.length) * 14 + termL * 12 + (d.due > 0 && s.upi ? 60 : 0)), p = new Pen(W, H);
  let y = head(p, im, inv.seller, TITLE[inv.mode], [['No.', inv.no], ['Date', dt(inv.date)]]);
  if (inv.mode === 'composition') { p.text('Composition taxable person, not eligible to collect tax on supplies', W / 2, y + 2, { s: 10, w: 600, a: 'center', c: MUT }); y += 14; }
  p.line(M, y, R, y); y += 18;
  // who and for how long
  const plan = inv.items.find(i => i.plan), member = inv.memberId ? S.get('members', inv.memberId) : null;
  p.text('BILL TO', M, y, { s: 9, w: 700, c: MUT, ls: 0.8 }).text(inv.cust.name, M, y + 17, { s: 14, w: 700, max: 235 });
  let cy = y + 32; for (const t of [member ? `Member no. ${member.code}` : '', inv.cust.mobile ? 'Mobile ' + inv.cust.mobile : '', inv.cust.addr, inv.cust.gstin ? 'GSTIN ' + inv.cust.gstin : ''].filter(Boolean)) { p.text(t, M, cy, { s: 10.5, c: MUT, max: 235 }); cy += 13.500; }
  if (plan) {
    const [a, b] = plan.sub.split('|'), bx = 286; p.box(bx, y - 11, R - bx, 60, '#F3F5F1', 7).box(bx, y - 11, 4, 60, c.p1, [7, 0, 0, 7]);
    p.text('MEMBERSHIP', bx + 16, y + 5, { s: 9, w: 700, c: MUT, ls: 0.8 }).text(plan.desc.replace('Gym membership, ', ''), R - 14, y + 5, { s: 11, w: 600, a: 'right' });
    p.text(`${dt(a)}  to`, bx + 16, y + 23, { s: 11, c: MUT }).text(dt(b), bx + 16, y + 40, { s: 15, w: 700 });
  }
  y = Math.max(cy, y + 56) + 8;
  // items
  const cols = gst ? [[R - 8, 'Total', i => inr(i.total)], [R - 76, 'SGST', i => inr(i.sgst)], [R - 132, 'CGST', i => inr(i.cgst)], [R - 188, 'Taxable', i => inr(i.taxable)], [R - 254, 'Qty', i => i.qty]]
    : [[R - 8, 'Amount', i => inr(i.total)], [R - 92, 'Discount', i => (i.disc ? inr(i.disc) : '')], [R - 160, 'Price', i => inr(i.price)], [R - 232, 'Qty', i => i.qty]], dw = cols.at(-1)[0] - 34 - M;
  p.box(M, y, R - M, 22, c.bg, 4).text('Description', M + 8, y + 15, { s: 10, w: 600, c: c.ink }); for (const [x, t] of cols) p.text(t, x, y + 15, { s: 10, w: 600, c: c.ink, a: 'right' });
  y += 38;
  for (const i of inv.items) {
    p.text(i.desc, M + 8, y, { s: 12, w: 600, max: dw }); for (const [x, , fn] of cols) p.text(fn(i), x, y, { s: 11, w: x === R - 8 ? 600 : 400, a: 'right' });
    p.text([i.sub ? per(i.sub) : '', inv.mode !== 'none' && i.sac ? `${i.sac.startsWith('99') ? 'SAC' : 'HSN'} ${i.sac}` : '', gst ? `GST ${i.rate}%${i.disc ? `, less ${inr(i.disc)}` : ''}` : ''].filter(Boolean).join('  ·  '), M + 8, y + 13, { s: 9.5, c: MUT, max: gst ? 330 : 300 });
    y += 24; p.line(M, y, R, y); y += 16;
  }
  // totals on the right, words and payments on the left
  const top = y, tx = R - 190, row = (k, v, o = {}) => { p.text(k, tx, y, { s: 11, c: MUT, ...o.k }).text(v, R - 8, y, { s: 11, a: 'right', ...o.v }); y += o.h || 16; };
  if (inv.disc) { row('Total price', inr(inv.gross)); row('Discount', '−' + inr(inv.disc)); }
  if (gst) { row('Taxable value', inr(inv.taxable)); row('CGST', inr(inv.cgst)); row('SGST', inr(inv.sgst)); }
  if (inv.round) row('Round off', (inv.round > 0 ? '+' : '−') + inr(Math.abs(inv.round)));
  p.box(tx - 10, y - 9, R - tx + 10, 32, c.bg, 6).text('Total', tx, y + 12, { s: 13, w: 700, c: c.ink }).text(inr(inv.total), R - 10, y + 13, { f: 'A', s: 17, a: 'right', c: c.a1, ls: 0.3 }); y += 42;
  row('Paid', inr(L.r2(d.paid - d.refunded)), { v: { w: 600 } }); if (d.credit) row('Credit note', '−' + inr(d.credit)); if (d.waived) row('Waived', '−' + inr(d.waived));
  if (!inv.cancelled) row(d.due > 0 ? 'Balance due' : 'Balance', inr(Math.max(0, d.due)), { k: { w: 700, c: d.due > 0 ? '#B3261E' : INK }, v: { w: 700, c: d.due > 0 ? '#B3261E' : INK } });
  let ly = top; p.text('AMOUNT IN WORDS', M, ly, { s: 9, w: 700, c: MUT, ls: 0.8 }); ly = p.wrap(`Rupees ${L.inWords(inv.total)} only`, M, ly + 15, tx - M - 30, 14, { s: 11.5, w: 600 }) + 8;
  if (pays.length || notes.length) { p.text('PAYMENTS', M, ly, { s: 9, w: 700, c: MUT, ls: 0.8 }); ly += 15; for (const q of pays) { p.text(`${dt(q.date)}, ${q.kind === 'refund' ? 'returned ' : q.kind === 'waive' ? 'waived ' : ''}${inr(q.amount)}${q.kind === 'waive' ? '' : ' by ' + q.mode}${q.ref ? ` (${q.ref})` : ''}`, M, ly, { s: 10.5, c: MUT, max: tx - M - 24 }); ly += 14; } for (const n of notes) { p.text(`${dt(n.date)}, credit note ${n.no}, ${inr(n.total)}`, M, ly, { s: 10.5, c: MUT, max: tx - M - 24 }); ly += 14; } }
  if (d.due > 0 && s.upi) { p.qr(upiLink(d.due, inv.no), M, ly, 92); p.text('Scan to pay the balance', M + 102, ly + 34, { s: 11, w: 600 }).text(inr(d.due), M + 102, ly + 56, { f: 'A', s: 18, c: c.p2 }).text(s.upi, M + 102, ly + 72, { s: 10, c: MUT, max: 190 }); ly += 104; }
  // foot
  const fy = Math.max(y, ly, H - 60 - Math.max(56, termL * 12)) + 8; p.line(M, fy, R, fy); p.wrap(s.terms, M, fy + 18, 300, 12, { s: 9.5, c: MUT });
  p.text('For ' + (inv.seller.legal || inv.seller.gym), R, fy + 18, { s: 10.5, w: 600, a: 'right', max: 190 }).text('Authorised signatory', R, fy + 58, { s: 9.5, c: MUT, a: 'right' });
  p.text(inv.mode === 'none' ? 'GST is not charged: the gym is not registered under GST.' : gst ? `Place of supply: ${inv.seller.state} (${inv.seller.code}). Reverse charge: No.` : `Place of supply: ${inv.seller.state} (${inv.seller.code}).`, M, H - 18, { s: 9, c: MUT });
  if (inv.cancelled) { p.x.save(); p.x.translate(W / 2, H * 0.44); p.x.rotate(-0.42); p.x.globalAlpha = 0.16; p.text('CANCELLED', 0, 30, { f: 'A', s: 92, c: '#B3261E', a: 'center', ls: 4 }); p.x.restore(); }
  return p.c;
}
export const upiLink = (amount, note) => { const s = O.cfg(); return `upi://pay?pa=${encodeURIComponent(s.upi)}&pn=${encodeURIComponent(s.legal || s.gym)}&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`; };

const seller = () => { const s = O.cfg(); return { gym: s.gym, legal: s.legal, addr: [s.addr, s.city, s.state, s.pincode].filter(Boolean).join(', '), phone: s.phone, gstin: s.gstMode === 'none' ? '' : s.gstin, state: s.state, code: s.stateCode }; };
/** Slip with a title, a big amount and rows: payment receipt, credit note, exit slip. */
async function slip(title, no, date, big, rows, foot, sign = 'Authorised signatory', sign2) {
  await fonts(JSON.stringify(rows)); const c = theme(), M = 30, W = 560, R = W - M, H = 196 + rows.length * 20 + (big ? 52 : 0) + 74, p = new Pen(W, Math.max(396, H)), im = await logo();
  let y = head(p, im, seller(), title, [...(no ? [['No.', no]] : []), ['Date', dt(date)]]); p.line(M, y, R, y); y += 14;
  if (big) { p.box(M, y, R - M, 44, '#F3F5F1', 7).box(M, y, 4, 44, c.p1, [7, 0, 0, 7]).text(big[0], M + 18, y + 27, { s: 12.5, w: 600 }).text(big[1], R - 14, y + 31, { f: 'A', s: 22, a: 'right', c: c.bg }); y += 64; } else y += 10;
  for (const [k, v] of rows) { p.text(k, M, y, { s: 11, c: MUT }).text(v, M + 150, y, { s: 12, w: 600, max: R - M - 150 }); y += 20; }
  p.wrap(foot || '', M, p.h - 40, 320, 12, { s: 9.5, c: MUT }); p.text(sign, R, p.h - 28, { s: 9.5, c: MUT, a: 'right' }); if (sign2) p.text(sign2, R - 150, p.h - 28, { s: 9.5, c: MUT, a: 'right' });
  return p.c;
}
export function drawReceipt(q) {
  const inv = S.get('invoices', q.inv), d = O.duesOf(inv), m = q.memberId && S.get('members', q.memberId), ret = q.kind === 'refund';
  return slip(ret ? 'REFUND SLIP' : 'RECEIPT', q.no, q.date, [ret ? 'Amount returned' : 'Amount received', inr(q.amount)], [[ret ? 'Paid to' : 'Received from', q.name + (m ? ` (member no. ${m.code})` : '')], ['In words', `Rupees ${L.inWords(q.amount)} only`], ['Mode', q.mode + (q.ref ? `, ${q.ref}` : '')], ['Against bill', `${inv.no} of ${dt(inv.date)}`], ['Balance now', inr(Math.max(0, d.due))]], '');
}
export function drawNote(n) {
  const gst = n.cgst > 0, inv = S.get('invoices', n.inv);
  return slip('CREDIT NOTE', n.no, n.date, ['Credit given', inr(n.total)], [['To', n.name], ['Against bill', `${n.invNo} of ${dt(n.invDate)}`], ['Reason', n.reason], ...(inv && inv.cust.gstin ? [['GSTIN', inv.cust.gstin]] : []), ...(gst ? [['Taxable value', inr(n.taxable)], ['CGST + SGST', `${inr(n.cgst)} + ${inr(n.sgst)}`]] : []), ['In words', `Rupees ${L.inWords(n.total)} only`]], '');
}
export function drawExit(m) {
  const e = m.exit; return slip('EXIT SLIP', '', e.date, e.refund ? ['Returned to member', inr(e.refund)] : e.open ? ['Still due', inr(e.open)] : ['Account closed', 'NO DUES'], [['Member', `${m.name} (no. ${m.code})`], ['Joined', dt(m.joined)], ['Last day', dt(e.date)], ['Reason', e.reason || 'Not given'], ['Days not used', String(e.unused)], ['Fees due at exit', inr(e.due)], ['Credit for unused days', inr(e.credit)], ...(e.collected ? [['Collected at exit', inr(e.collected)]] : []), ...(e.waived ? [['Waived', inr(e.waived)]] : [])], e.note, 'For the gym', 'Member');
}
export async function drawCard(m) {
  const s = O.cfg(), c = theme(), W = 506, H = 319, p = new Pen(W, H), ph = await load(await S.photo(m.id)); await fonts(m.name + s.gym);
  p.box(0, 0, W, H, c.bg, 0).box(0, H - 12, W, 12, c.a1); const im = await logo('dark'); if (im) p.image(im, 26, 24, 130, 100); else p.text(s.gym, 26, 60, { f: 'A', s: 26, c: c.ink, max: 280 });
  if (ph) p.image(ph, W - 26 - 126, 26, 126, 126, 12); else { p.box(W - 152, 26, 126, 126, 'rgba(255,255,255,.12)', 12); p.text(m.name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase(), W - 89, 108, { f: 'A', s: 48, a: 'center', c: c.a1 }); }
  p.text(m.name, 26, 200, { s: 27, w: 700, c: c.ink, max: 454 }).text([m.mobile, m.batch, 'Joined ' + dt(m.joined)].filter(Boolean).join('   ·   '), 26, 224, { s: 13.5, c: c.ink, max: 454 });
  p.text('MEMBER NO.', 26, 256, { s: 10.5, w: 600, c: c.ink, ls: 1.2 }).text(m.code, 26, 292, { f: 'A', s: 32, c: c.a1, ls: 1 });
  p.text([s.addr, s.city].filter(Boolean).join(', '), W - 26, 276, { s: 11.5, c: c.ink, a: 'right', max: 260 }).text(s.phone, W - 26, 292, { s: 11.5, c: c.ink, a: 'right' });
  return p.c;
}
/** Joining form for signature, A4. */
export async function drawForm(m) {
  const s = O.cfg(), st = O.statusOf(m), r = st.cur || st.last || st.next, W = 794, M = 48, R = W - M; await fonts(JSON.stringify(m) + s.rules);
  const p = new Pen(W, 1123), im = await logo(), ph = await load(await S.photo(m.id)); let y = head(p, im, seller(), 'MEMBERSHIP FORM', [['Member no.', m.code], ['Joining date', dt(m.joined)]], M) + 6; p.line(M, y, R, y); y += 26;
  p.frame(R - 124, y - 6, 124, 146, LINE, 6); if (ph) p.image(ph, R - 122, y - 4, 120, 142, 5); else p.text('Photo', R - 62, y + 70, { s: 11, c: MUT, a: 'center' });
  const rows = [['Name', m.name], ['Father or husband', m.father], ['Mobile', m.mobile], ['Gender', m.gender], ['Date of birth', dt(m.dob)], ['Address', m.addr], ['Emergency contact', [m.sosName, m.sosPhone].filter(Boolean).join(', ')], ...(m.guardian ? [['Guardian', m.guardian]] : []), ['Batch', m.batch], ['Health note', m.health]];
  for (const [i, [k, v]] of rows.entries()) { const w = i < 7 ? R - 150 : R; p.text(k, M, y + 8, { s: 11.5, c: MUT }).text(v || '', M + 140, y + 8, { s: 13, w: 600, max: w - M - 140 }).line(M + 140, y + 14, w, y + 14); y += 28; }
  y += 14; if (r) { const inv = S.get('invoices', r.p.inv); p.box(M, y, R - M, 52, '#F3F5F1', 7).box(M, y, 4, 52, theme().p1, [7, 0, 0, 7]).text(r.p.plan, M + 20, y + 23, { s: 14, w: 700 }).text(`${dt(r.start)} to ${dt(r.end)}`, M + 20, y + 41, { s: 12, c: MUT }); if (inv) p.text(inr(inv.total), R - 16, y + 25, { f: 'A', s: 18, a: 'right', c: theme().bg }).text('Bill ' + inv.no, R - 16, y + 42, { s: 11, c: MUT, a: 'right' }); y += 78; }
  p.text('GYM RULES', M, y, { s: 10, w: 700, c: MUT, ls: 0.8 }); y += 20; s.rules.split('\n').filter(Boolean).forEach((t, i) => { p.text(`${i + 1}.`, M, y, { s: 12 }); y = p.wrap(t, M + 20, y, R - M - 20, 17, { s: 12 }) + 3; });
  y += 12; y = p.wrap('The details above are correct. I am training at my own risk, I have told the gym about any health problem or injury, and I agree to the gym rules.', M, y, R - M, 18, { s: 12.5, w: 600 });
  const sy = Math.min(1070, Math.max(y + 80, 1010)); for (const [x, t] of [[M, m.guardian ? 'Signature of guardian' : 'Signature of member'], [R - 220, 'For ' + s.gym]]) p.line(x, sy, x + 220, sy, INK).text(t, x, sy + 16, { s: 11, c: MUT, max: 220 });
  return p.c;
}

// ---------- out of the app ----------
/** Put a picture on a PDF page of the same shape. */
export async function toPdf(canvas, widthMm) {
  const jpg = new Uint8Array(await (await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', 0.9))).arrayBuffer()), W = widthMm * 72 / 25.4, H = W * canvas.height / canvas.width, enc = new TextEncoder(), parts = [], off = []; let at = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); at += b.length; }, obj = (n, a, bin, z) => { off[n] = at; put(`${n} 0 obj\n${a}`); if (bin) { put('\nstream\n'); put(bin); put('\nendstream'); } put('\nendobj\n'); };
  const draw = `q ${W.toFixed(2)} 0 0 ${H.toFixed(2)} 0 0 cm /I Do Q`;
  put('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>'); obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W.toFixed(2)} ${H.toFixed(2)}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>`);
  obj(4, `<</Type/XObject/Subtype/Image/Width ${canvas.width}/Height ${canvas.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>`, jpg); obj(5, `<</Length ${draw.length}>>`, draw);
  const x = at; put(`xref\n0 6\n0000000000 65535 f \n${off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
export function printCanvas(canvas, size) {
  realOnly();
  const box = $('#print'); box.innerHTML = String(html`<img alt="">`); const im = $('img', box);
  let st = $('#pagesize'); if (!st) { st = document.createElement('style'); st.id = 'pagesize'; document.head.append(st); } st.textContent = `@page{size:${size};margin:0}`;
  im.onload = () => { window.print(); }; im.src = canvas.toDataURL('image/png');
}
/** On a phone, open the share sheet with the PDF (WhatsApp is there). On a computer, download it. */
export async function sharePdf(canvas, mm, name, text) {
  realOnly();
  const file = new File([await toPdf(canvas, mm)], name, { type: 'application/pdf' });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'stopped'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return 'saved';
}
export { tm };
