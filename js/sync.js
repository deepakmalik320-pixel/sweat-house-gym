// Keeps the same data on every device through a PRIVATE GitHub repository.
// Each device pulls what others changed, merges record by record (newest wins) and pushes its own changes.
// If two devices save at the same moment, GitHub refuses the second one; it pulls again, merges and retries, so nothing is lost.
import * as S from './store.js';

const API = 'https://api.github.com';
export const sync = { cfg: null, status: 'off', at: null, error: '', busy: false };
let base = {}, etag = null, timer = null, listeners = new Set(), again = false, hold = 0, merged = null;
export const onMerged = f => { merged = f; };   // called after other devices' changes came in, before ours are sent
export const onSync = f => { listeners.add(f); return () => listeners.delete(f); };
const set = (status, error = '') => { sync.status = status; sync.error = error; listeners.forEach(f => f(sync)); };

const enc = new TextEncoder();
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
/** The id Git gives a file with this content, so we know without downloading whether the cloud copy is the same. */
export async function gitSha(bytes) {
  const head = enc.encode(`blob ${bytes.length}\0`), all = new Uint8Array(head.length + bytes.length);
  all.set(head); all.set(bytes, head.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map(x => x.toString(16).padStart(2, '0')).join('');
}

class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const WHY = {
  401: 'GitHub did not accept the key. It may have expired. Make a new key and connect again.',
  403: 'This key is not allowed to save in the repository. Make it again with Contents: Read and write.',
  404: 'Repository not found with this key. Check the repository name, and that the key was given access to it.',
};
async function api(path, opt = {}, cfg = sync.cfg) {
  const { raw, ...o } = opt;
  const r = await fetch(API + path, { cache: 'no-store', ...o, headers: { Authorization: `Bearer ${cfg.token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(o.body ? { 'Content-Type': 'application/json' } : {}), ...(o.headers || {}) } });
  if (r.status === 304) return { notModified: true };
  if (!r.ok) {
    let m = ''; try { m = (await r.json()).message || ''; } catch (e) { /* no body */ }
    if (r.status === 429 || (r.status === 403 && /rate limit|abuse/i.test(m))) { hold = Date.now() + 1000 * Math.min(900, +r.headers.get('retry-after') || 90); throw new ApiError(429, 'GitHub is busy. Everything is safe here and is sent in a few minutes.'); }
    throw new ApiError(r.status, WHY[r.status] || `GitHub error ${r.status}. ${m}`);
  }
  if (raw) return new Uint8Array(await r.arrayBuffer());
  return { ...(await r.json()), etag: r.headers.get('etag') };
}

/** Check a repository and key before using them. Refuses a public repository: member details must never be public. */
export async function check(cfg) {
  const r = await api(`/repos/${cfg.owner}/${cfg.repo}`, {}, cfg);
  if (!r.private) throw new Error('This repository is PUBLIC. Anyone could see your members\' details. Use a private repository.');
  if (r.permissions && r.permissions.push === false) throw new Error('This key can only read. Make it again with Contents: Read and write.');
  return { ...cfg, branch: r.default_branch || 'main' };
}

export async function start() {
  sync.cfg = (await S.getMeta('sync')) || null; base = (await S.getMeta('base')) || {};
  if (!sync.cfg) return set('off');
  sync.at = (await S.getMeta('syncAt')) || null;
  S.onChange(i => { if (!i.remote) soon([...S.state.dirty].every(k => /^(visits|log)-/.test(k)) ? 25000 : 3000); });   // check-ins are sent together, not one by one
  addEventListener('online', () => soon(500));
  addEventListener('offline', () => set('offline'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(500); else if (S.state.dirty.size) soon(0); });
  setInterval(() => { if (!document.hidden) soon(0); }, 60000);
  soon(0);
}
export async function connect(cfg) {
  const ok = await check(cfg);
  await S.setMeta('sync', ok); await S.setMeta('base', {}); base = {}; etag = null;
  const first = !sync.cfg; sync.cfg = ok;
  // everything on this device must reach the cloud at least once
  const d = new Set(); for (const c of S.COLLS) for (const r of S.mem[c].values()) d.add(S.shardOf(c, r));
  for (const id of await S.photoIds()) d.add('photo:' + id);
  await S.mark(...d);
  await run(true);
  if (first) await start();
}
/** A key works for a year. Put a new one in place without disconnecting. */
export async function newKey(token) { const ok = await check({ ...sync.cfg, token }); await S.setMeta('sync', ok); sync.cfg = ok; etag = null; hold = 0; await run(true); }
export async function disconnect() { await S.setMeta('sync', null); sync.cfg = null; clearTimeout(timer); set('off'); }
export function soon(ms = 0) { if (!sync.cfg) return; clearTimeout(timer); timer = setTimeout(() => run().catch(() => {}), ms); }

const path = k => (k.startsWith('photo:') ? `photos/${k.slice(6)}.jpg` : `data/${k}.json`);
const keyOf = p => (p.startsWith('photos/') ? 'photo:' + p.slice(7, -4) : p.startsWith('data/') ? p.slice(5, -5) : null);

function shardText(k) {
  const o = [];
  for (const c of S.COLLS) {
    const rows = [...S.mem[c].values()].filter(r => S.shardOf(c, r) === k).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (rows.length) o.push(`"${c}":[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]`);
  }
  return `{"v":1${o.length ? ',\n' + o.join(',\n') : ''}}\n`;
}
async function bytesOf(k) {
  if (!k.startsWith('photo:')) return enc.encode(shardText(k));
  const p = await S.photo(k.slice(6)); return p ? unb64(p.split(',')[1]) : null;
}

/** One full pull and push. Resolves when this device and the cloud hold the same data. */
export async function run(throwErr = false) {
  if (!sync.cfg) return;
  if (sync.busy) { again = true; return; }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return set('offline');
  if (!throwErr && Date.now() < hold) return set('wait');
  sync.busy = true; set('busy');
  try {
    for (let i = 0; i < 6; i++) { if (await round()) break; await new Promise(ok => setTimeout(ok, 200 + Math.random() * 500 * i)); }
    sync.at = Date.now(); await S.setMeta('syncAt', sync.at); set('ok');
  } catch (e) {
    const off = e instanceof TypeError;   // fetch could not reach the internet
    set(off ? 'offline' : e.status === 429 ? 'wait' : 'error', off ? '' : e.message);
    if (throwErr) throw off ? new Error('No internet. Connect and try again.') : e;
  } finally { sync.busy = false; if (again) { again = false; soon(300); } }
}

async function round() {
  const { owner, repo, branch } = sync.cfg, R = `/repos/${owner}/${repo}`;
  const t = await api(`${R}/git/trees/${branch}?recursive=1`, etag ? { headers: { 'If-None-Match': etag } } : {}).catch(e => { if (e.status === 409) return { tree: [], fresh: true }; throw e; });   // 409: nothing was ever saved there
  if (t.notModified && !S.state.dirty.size) return true;
  if (t.notModified) { etag = null; return round(); }
  const cloud = {}; for (const f of t.tree || []) if (f.type === 'blob') { const k = keyOf(f.path); if (k) cloud[k] = f.sha; }
  // 1. pull what others changed
  const news = Object.keys(cloud).filter(k => cloud[k] !== base[k]);
  for (const k of news.filter(k => !k.startsWith('photo:'))) {
    const txt = new TextDecoder().decode(await api(`${R}/git/blobs/${cloud[k]}`, { raw: true }));
    await S.mergeIn(JSON.parse(txt), { remote: true }); base[k] = cloud[k];
    if (await gitSha(await bytesOf(k)) !== cloud[k]) await S.mark(k);   // we hold something newer
  }
  const pics = news.filter(k => k.startsWith('photo:') && !S.state.dirty.has(k));
  for (let i = 0; i < pics.length; i += 4) await Promise.all(pics.slice(i, i + 4).map(async k => {
    const bytes = await api(`${R}/git/blobs/${cloud[k]}`, { raw: true });
    await S.setPhoto(k.slice(6), 'data:image/jpeg;base64,' + b64(bytes), { remote: true }); base[k] = cloud[k];
  }));
  await S.setMeta('base', base); if (news.length && merged) await merged();
  // 2. push what we changed
  let clean = true, sent = 0;
  for (const k of [...S.state.dirty]) {
    await S.unmark(k);
    const bytes = await bytesOf(k); if (!bytes) continue;
    const sha = await gitSha(bytes);
    if (cloud[k] === sha) { base[k] = sha; continue; }
    if (sent++ > 15) await new Promise(ok => setTimeout(ok, 700));   // many photos at once: GitHub asks for a steady pace
    try {
      const r = await api(`${R}/contents/${path(k)}`, { method: 'PUT', body: JSON.stringify({ message: `Update ${k} from ${sync.cfg.device || 'device'}`, content: b64(bytes), ...(t.fresh ? {} : { branch }), ...(cloud[k] ? { sha: cloud[k] } : {}) }) });
      base[k] = r.content.sha; cloud[k] = r.content.sha;
    } catch (e) {
      await S.mark(k);
      if (e.status === 409 || e.status === 422) { clean = false; continue; }     // someone saved first: pull, merge, retry
      throw e;
    }
  }
  etag = null; await S.setMeta('base', base);
  if (clean && !S.state.dirty.size) { etag = t.etag && !news.length ? t.etag : null; return true; }
  return false;
}
