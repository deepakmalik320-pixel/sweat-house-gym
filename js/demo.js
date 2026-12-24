// Sample gym for trying the app (add ?demo to the address). It lives in its own database and never mixes with real data.
import * as S from './store.js';
import * as L from './logic.js';
import * as O from './ops.js';

const MEN = ['Aman', 'Rohit', 'Sahil', 'Deepanshu', 'Vikas', 'Mohit', 'Ankit', 'Naveen', 'Pradeep', 'Sumit', 'Kunal', 'Yash', 'Harish', 'Ravi', 'Tarun', 'Nitin'], WOMEN = ['Pooja', 'Neha', 'Komal', 'Ritu', 'Anjali', 'Sonia', 'Kavita', 'Priya', 'Mansi', 'Jyoti'], LAST = ['Sample', 'Demo', 'Test'];
export async function fill() {
  const real = L.today(), rnd = (s => () => ((s = (s * 16807) % 2147483647) / 2147483647))(20261224), pick = a => a[Math.floor(rnd() * a.length)], at = (d, h = 9, m = 0) => { const [y, mo, da] = d.split('-').map(Number); L.clock.now = () => new Date(y, mo - 1, da, h, m); };
  try {
    await O.saveCfg({ ready: true, phone: '90000 00000', admission: 500, upi: 'sample@upi', trainers: ['Trainer A', 'Trainer B'], extras: [{ id: 'x-pt', name: 'Personal training (1 month)', price: 3000 }, { id: 'x-locker', name: 'Locker (1 month)', price: 200 }, { id: 'x-day', name: 'Day pass', price: 100 }] });
    const price = { 'plan-1m': 1200, 'plan-3m': 3200, 'plan-6m': 5800, 'plan-12m': 10500 }; await S.commit(O.plans(true).map(p => ['plans', { ...p, price: price[p.id] }]));
    const names = [...MEN.map(n => [n, 'Male']), ...WOMEN.map(n => [n, 'Female'])], ids = []; let k = 0;
    const joins = names.map(([n, g], i) => ({ n, g, ago: Math.floor(6 + rnd() * 170), i })).sort((a, b) => b.ago - a.ago);
    const next = joins.map(j => ({ d: L.addDays(real, -j.ago), j }));   // everything happens in date order, so bill numbers run in order
    while (next.length) {
      next.sort((a, b) => (a.d < b.d ? -1 : 1)); const { d, j, id: again } = next.shift(); let id = again;
      if (!j) { const p = O.plans()[rnd() < 0.7 ? 0 : 1]; at(d, 18); await O.renew(id, { plan: p, price: p.price, date: d, start: d, extras: [], discount: 0, paid: p.price, mode: pick(['Cash', 'UPI']) }); } else {
      const plan = O.plans()[j.ago > 100 ? (rnd() < 0.5 ? 2 : 1) : rnd() < 0.55 ? 0 : 1]; at(d, 7 + Math.floor(rnd() * 11), Math.floor(rnd() * 60));
      const full = plan.price + 500, part = rnd() < 0.18, r = await O.join({ name: `${j.n} ${LAST[j.i % 3]}`, mobile: `90000000${String(10 + j.i)}`, gender: j.g, dob: `${1980 + Math.floor(rnd() * 25)}-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}`, batch: j.g === 'Female' && rnd() < 0.6 ? 'Ladies batch' : pick(['Morning', 'Evening']), addr: 'Gubhana', source: pick(['Walk-in', 'Friend or member', 'Instagram', 'Board or banner']) }, { plan, price: plan.price, date: d, start: d, extras: [{ name: 'Admission fee', price: 500 }], discount: 0, paid: part ? Math.round(full / 2 / 100) * 100 : full, mode: pick(['Cash', 'UPI', 'UPI', 'Card']) }); id = r.member.id; ids.push(id); }
      const st = O.statusOf(S.get('members', id), real); if (st.key === 'expired' && st.till < real && rnd() < 0.8) next.push({ d: L.addDays(st.till, 1), id });
    }
    at(real, 10); const act = () => ids.map(i => S.get('members', i)).filter(m => ['active', 'soon'].includes(O.statusOf(m, real).key));
    const a = act(); if (a[0]) await O.pause(O.statusOf(a[0], real).cur.p.id, { from: L.maxDate(O.statusOf(a[0], real).cur.start, L.addDays(real, -4)), to: null, reason: 'Travel' }); if (a[3]) await O.pause(O.statusOf(a[3], real).cur.p.id, { from: real, to: L.addDays(real, 9), reason: 'Exams' });
    if (a[5]) await O.exit(a[5].id, { date: real, reason: 'Moved away', credit: O.exitPlan(a[5].id, real).unused.value, mode: 'Cash' });
    const ops = []; for (const m of act()) for (let d = 0; d < 45; d++) { const day = L.addDays(real, -d), R = L.resolve(O.periodsOf(m.id), day); if (!R.some(r => r.start <= day && day <= r.end) || rnd() > (ids.indexOf(m.id) % 7 === 3 ? 0 : 0.62)) continue; const h = m.batch === 'Morning' ? 5 + Math.floor(rnd() * 3) : m.batch === 'Evening' ? 17 + Math.floor(rnd() * 3) : 10 + Math.floor(rnd() * 2), mi = String(Math.floor(rnd() * 60)).padStart(2, '0'); if (!d && h > 11) continue; const p2 = n => String(n).padStart(2, '0'); ops.push(['visits', { id: `v${++k}`, memberId: m.id, date: day, in: `${p2(h)}:${mi}`, out: d ? `${p2(h + 1)}:${mi}` : h < 8 ? `${p2(h + 1)}:${mi}` : null, by: 'Front desk' }]); } await S.commit(ops);
    const ex = []; for (let m = 0; m < 5; m++) { const b = L.addDays(real.slice(0, 7) + '-05', -30 * m); if (b <= real) for (const [cat, amount, to] of [['Rent', 15000, 'Building owner'], ['Salary', 12000, 'Trainer A'], ['Electricity', 3500 + Math.round(rnd() * 20) * 100, 'DHBVN'], ['Cleaning', 1500, '']]) ex.push(['expenses', { id: `e${++k}`, date: b, cat, amount, to, mode: 'Bank', note: '' }]); } await S.commit(ex);
    await S.commit([['leads', { id: 'l1', date: L.addDays(real, -2), name: 'Gaurav Sample', mobile: '9000000091', gender: 'Male', interest: '3 months', source: 'Instagram', next: real, status: 'New', note: 'Asked for evening timing' }], ['leads', { id: 'l2', date: L.addDays(real, -1), name: 'Seema Demo', mobile: '9000000092', gender: 'Female', interest: '1 month', source: 'Friend or member', next: L.addDays(real, 1), status: 'Follow up', note: 'Ladies batch' }]]);
  } finally { L.clock.now = () => new Date(); }
}
