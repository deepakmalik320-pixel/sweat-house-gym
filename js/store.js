// All gym data. It is kept in this browser (IndexedDB) and read into memory at start, so every screen is instant and works offline.
// Every record has: id, c (created), u (last changed), x (1 when deleted). Nothing is ever truly removed, so sync can merge safely.
import { fy } from './logic.js';

export const COLLS = ['settings', 'plans', 'members', 'periods', 'leads', 'devices', 'invoices', 'payments', 'notes', 'expenses', 'visits', 'log'];
export const mem = Object.fromEntries(COLLS.map(c => [c, new Map()]));
export const state = { name: 'gym', saved: true, dirty: new Set() };   // saved=false: this browser refused storage, data lives only until the tab closes
let idb = null, chan = null;
const subs = new Set();
export const onChange = f => { subs.add(f); return () => subs.delete(f); };
const tell = info => subs.forEach(f => f(info));

/** Which cloud file a record belongs to. Bills go by financial year and visits by month, so files stay small. */
export function shardOf(coll, r) {
  if (['invoices', 'payments', 'notes', 'expenses'].includes(coll)) return `bills-20${fy(r.date)}`;
  if (coll === 'visits' || coll === 'log') return `${coll}-${r.date.slice(0, 7)}`;
  return 'core';
}

const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = t => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('Could not save')); });

export async function open(name = 'gym') {
  state.name = name;
  try {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { for (const c of COLLS) r.result.createObjectStore(c, { keyPath: 'id' }); r.result.createObjectStore('photos'); r.result.createObjectStore('meta'); };
    idb = await req(r);
    const t = idb.transaction([...COLLS, 'meta']);
    const all = await Promise.all(COLLS.map(c => req(t.objectStore(c).getAll())));
    COLLS.forEach((c, i) => { mem[c].clear(); for (const x of all[i]) mem[c].set(x.id, x); });
    state.dirty = new Set(await req(t.objectStore('meta').get('dirty')) || []);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) { idb = null; state.saved = false; }
  if (typeof BroadcastChannel !== 'undefined') {
    chan = new BroadcastChannel('gym:' + name); if (chan.unref) chan.unref();   // (tests in Node must be able to finish)
    chan.onmessage = e => { for (const [c, r] of e.data.ops) mem[c].set(r.id, r); if (e.data.dirty) state.dirty = new Set(e.data.dirty); tell({ remote: true, tab: true }); };
  }
}

/** Save records together: either all are saved or none. ops: [[collection, record], ...] */
export async function commit(ops, { remote = false } = {}) {
  if (!ops.length) return;
  const t = Date.now(), dirty = state.dirty;   // changed in place, so a sync running at the same time cannot lose a mark
  const out = ops.map(([c, r]) => {
    if (remote) return [c, r];
    const old = mem[c].get(r.id), n = { ...r, u: Math.max(t, ((old && old.u) || 0) + 1), c: r.c || (old && old.c) || t };
    dirty.add(shardOf(c, n)); if (old) dirty.add(shardOf(c, old));
    return [c, n];
  });
  if (idb) {
    const tx = idb.transaction([...new Set(out.map(o => o[0])), 'meta'], 'readwrite');
    for (const [c, r] of out) tx.objectStore(c).put(r);
    tx.objectStore('meta').put([...dirty], 'dirty');
    await done(tx);
  }
  for (const [c, r] of out) mem[c].set(r.id, r);
  if (chan) chan.postMessage({ ops: out, dirty: [...dirty] });
  tell({ remote });
  return out.map(o => o[1]);
}
export const all = c => [...mem[c].values()].filter(r => !r.x);
export const get = (c, id) => { const r = mem[c].get(id); return r && !r.x ? r : null; };
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Remember which cloud files still have to be sent (mark) or were just sent (unmark). */
export async function mark(...keys) { for (const k of keys) state.dirty.add(k); await setMeta('dirty', [...state.dirty]); }
export async function unmark(k) { state.dirty.delete(k); await setMeta('dirty', [...state.dirty]); }
const memMeta = {};
export async function getMeta(k) { return idb ? req(idb.transaction('meta').objectStore('meta').get(k)) : memMeta[k]; }
export async function setMeta(k, v) { memMeta[k] = v; if (idb) { const t = idb.transaction('meta', 'readwrite'); t.objectStore('meta').put(v, k); await done(t); } }

// ---------- photos (kept apart so lists stay fast) ----------
const photoCache = new Map();
export async function photo(id) {
  if (photoCache.has(id)) return photoCache.get(id);
  const p = idb ? (await req(idb.transaction('photos').objectStore('photos').get(id))) || null : null;
  photoCache.set(id, p); return p;
}
export async function setPhoto(id, data, { remote = false } = {}) {
  photoCache.set(id, data);
  if (idb) { const t = idb.transaction('photos', 'readwrite'); if (data) t.objectStore('photos').put(data, id); else t.objectStore('photos').delete(id); await done(t); }
  if (!remote) { await mark('photo:' + id); tell({ remote: false }); }
}
export const photoIds = async () => (idb ? req(idb.transaction('photos').objectStore('photos').getAllKeys()) : [...photoCache.keys()].filter(k => photoCache.get(k)));

// ---------- backup file ----------
export async function exportAll() {
  const photos = {}; for (const id of await photoIds()) photos[id] = await photo(id);
  return { app: 'sweat-house-gym', v: 1, at: new Date().toISOString(), data: Object.fromEntries(COLLS.map(c => [c, [...mem[c].values()]])), photos };
}
/** Merge a backup or a cloud file: the newer copy of each record wins. Returns how many records changed. */
export async function mergeIn(data, { remote = false } = {}) {
  const ops = [];
  for (const c of COLLS) for (const r of data[c] || []) { const mine = mem[c].get(r.id); if (!mine || (r.u || 0) > (mine.u || 0) || ((r.u || 0) === (mine.u || 0) && JSON.stringify(r) > JSON.stringify(mine))) ops.push([c, r]); }   // same moment: every device picks the same one
  await commit(ops, { remote: true });
  if (!remote && ops.length) await mark(...new Set(ops.map(([c, r]) => shardOf(c, r))));
  return ops.length;
}
export async function importAll(b) {
  if (!b || b.app !== 'sweat-house-gym' || !b.data) throw new Error('This is not a backup file from this app.');
  const n = await mergeIn(b.data);
  for (const [id, d] of Object.entries(b.photos || {})) if (d && !(await photo(id))) await setPhoto(id, d);
  return n;
}
/** Remove everything from this browser only. The cloud copy is not touched. */
export async function wipe() {
  if (idb) idb.close();
  if (chan) chan.close();
  await new Promise(ok => { const r = indexedDB.deleteDatabase(state.name); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
}
