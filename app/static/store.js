// Копія даних на телефоні. Усе пишеться спершу сюди, потім відправляється на сервер, коли є інтернет.
const KEY = 'gym1';
let st = { recs: {}, since: 0, dirty: [] };
try { st = JSON.parse(localStorage.getItem(KEY)) || st; } catch { /* порожньо */ }
let timer = 0, busy = false, again = false;
export const status = { login: false, offline: false, full: false, pending: () => st.dirty.length };
let onChange = () => { };
export const listen = f => onChange = f;
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); status.full = false; } catch { status.full = true; } }
const key = (k, id) => k + '/' + id;

export const all = k => Object.entries(st.recs).filter(([x, r]) => x.startsWith(k + '/') && !r.deleted).map(([x, r]) => ({ ...r.data, id: x.slice(k.length + 1) }));
export const get = (k, id) => { const r = st.recs[key(k, id)]; return r && !r.deleted ? { ...r.data, id } : null; };
export function put(k, obj, deleted = false) {
  const { id, ...data } = obj, x = key(k, id);
  st.recs[x] = { data: JSON.parse(JSON.stringify(data)), updated: Math.max(Date.now(), (st.recs[x]?.updated || 0) + 1), deleted };
  if (!st.dirty.includes(x)) st.dirty.push(x);
  save(); clearTimeout(timer); timer = setTimeout(sync, 800);
}
export const del = (k, obj) => put(k, obj, true);
export const hasData = () => Object.keys(st.recs).length > 0;

const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export async function login(password) {
  const r = await post('api/login', { password }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Не вийшло увійти');
  status.login = false; await sync();
}
export async function ask(body) {
  await sync();
  const r = await post('api/ask', body); if (r.status == 401) status.login = true;
  return r.json();
}
export async function sync() {
  if (busy) { again = true; return; }
  busy = true;
  const sent = st.dirty.map(x => [x, st.recs[x].updated]);
  try {
    const r = await post('api/sync', { since: st.since, changes: sent.map(([x]) => ({ kind: x.slice(0, x.indexOf('/')), id: x.slice(x.indexOf('/') + 1), ...st.recs[x] })) });
    status.offline = false;
    if (r.status == 401) { status.login = true; onChange(true); return; }
    if (!r.ok) return;
    const j = await r.json(); status.login = false;
    if (j.seq < st.since) { st.since = 0; st.dirty = Object.keys(st.recs); save(); again = true; return; } // сервер відновили зі старої копії
    for (const [x, u] of sent) if (st.recs[x].updated == u) st.dirty = st.dirty.filter(y => y != x);
    let fresh = false;
    for (const c of j.changes) { const x = key(c.kind, c.id); if (!st.recs[x] || c.updated > st.recs[x].updated) { st.recs[x] = { data: c.data, updated: c.updated, deleted: c.deleted }; fresh = true; } }
    st.since = j.seq; save(); onChange(fresh);
  } catch { status.offline = true; onChange(false); }
  finally { busy = false; if (again) { again = false; setTimeout(sync, 300); } }
}
addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
