// Signing in (Google or LINE) to keep your chick and your progress on your account, so it follows
// you to another phone. Playing without signing in works exactly as before: everything stays on
// this device. Signed in, the same few keys are copied up to the account now and then.

const KEYS = ['chick.profile', 'chick.fishdex', 'chick.treasures', 'chick.muaythai', 'chick.hoopBest', 'chick.matColor', 'chick.blocked', 'chick.clover', 'chick.tips'] as const;
type Key = (typeof KEYS)[number];

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const parse = <T>(v: string | null | undefined, d: T): T => { try { return v ? (JSON.parse(v) as T) : d; } catch { return d; } };

/** combine what this device has with what the account has, keeping the best of both */
function merge(k: Key, mine: string | null, theirs: string | undefined): string | null {
  if (theirs == null) return mine;
  if (mine == null) return theirs;
  if (k === 'chick.fishdex') {
    const a = parse<Record<string, { n: number; best: number }>>(mine, {}), b = parse<Record<string, { n: number; best: number }>>(theirs, {});
    for (const [id, e] of Object.entries(b)) { const m = a[id]; a[id] = m ? { n: Math.max(m.n, e.n), best: Math.max(m.best, e.best) } : e; }
    return JSON.stringify(a);
  }
  if (k === 'chick.treasures') {
    const a = parse<Record<string, number>>(mine, {}), b = parse<Record<string, number>>(theirs, {});
    for (const [id, n] of Object.entries(b)) a[id] = Math.max(a[id] ?? 0, n);
    return JSON.stringify(a);
  }
  if (k === 'chick.muaythai') {
    const a = parse<Record<string, { w: number; l: number }>>(mine, {}), b = parse<Record<string, { w: number; l: number }>>(theirs, {});
    for (const [id, e] of Object.entries(b)) { const m = a[id]; a[id] = m ? { w: Math.max(m.w, e.w), l: Math.max(m.l, e.l) } : e; }
    return JSON.stringify(a);
  }
  if (k === 'chick.clover') {
    // four-leaf clovers: the bigger total, and today's picks from both (an older day's don't count)
    const a = parse<{ total: number; day: number; got: number[] }>(mine, { total: 0, day: 0, got: [] }), b = parse<{ total: number; day: number; got: number[] }>(theirs, { total: 0, day: 0, got: [] });
    const day = Math.max(a.day, b.day), got = [...new Set([...(a.day === day ? a.got : []), ...(b.day === day ? b.got : [])])];
    return JSON.stringify({ total: Math.max(a.total, b.total), day, got });
  }
  if (k === 'chick.tips') return mine === 'true' || theirs === 'true' ? 'true' : mine; // seen on either device
  if (k === 'chick.hoopBest') return String(Math.max(Number(parse(mine, 0)) || 0, Number(parse(theirs, 0)) || 0));
  if (k === 'chick.blocked') return JSON.stringify([...new Set([...parse<string[]>(mine, []), ...parse<string[]>(theirs, [])])]);
  return theirs; // your chick and mat colour: the account's copy is the one you chose last
}

const snapshot = () => { const d: Record<string, string> = {}; for (const k of KEYS) { const v = get(k); if (v != null) d[k] = v; } return d; };

export interface AccountState { signedIn: boolean; providers: { google: boolean; line: boolean; dev: boolean } }
/** filled in by boot.ts before the game starts */
export const account: AccountState = { signedIn: false, providers: { google: false, line: false, dev: false } };

/**
 * Run before the game reads its saves. Coming back from signing in, it folds the account's save
 * into this device's and reloads once so everything starts from the combined copy.
 */
export async function initAccount(): Promise<AccountState> {
  const state: AccountState = { signedIn: false, providers: { google: false, line: false, dev: false } };
  try {
    const [cfg, me] = await Promise.all([fetch('/api/auth/config').then((r) => (r.ok ? r.json() : null)), fetch('/api/me', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null))]);
    if (cfg) state.providers = cfg;
    state.signedIn = !!me?.signedIn;
    const params = new URLSearchParams(location.search);
    const login = params.get('login');
    if (login) {
      params.delete('login');
      history.replaceState(null, '', `${location.pathname}${params.size ? `?${params}` : ''}`);
      if (login === 'ok' && me?.signedIn) {
        const theirs: Record<string, string> = me.save?.data ?? {};
        for (const k of KEYS) { const v = merge(k, get(k), theirs[k]); if (v != null) put(k, v); }
        void pushSave(true); // up to the account in the background: the game needn't wait for it
        sessionStorage.setItem('chick.loginToast', '1');
      } else if (login !== 'ok') sessionStorage.setItem('chick.loginToast', login === 'cancel' ? 'cancel' : 'fail');
    }
  } catch { /* offline: play on, nothing to sync */ }
  if (state.signedIn) setInterval(() => void pushSave(false), 20_000);
  Object.assign(account, state);
  return state;
}

let lastSent = '';
/** copy this device's save up to the account (only when something changed; the server allows one every 10 s) */
export async function pushSave(force: boolean) {
  const data = snapshot(), body = JSON.stringify({ data });
  if (!force && body === lastSent) return;
  try {
    const r = await fetch('/api/me', { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body });
    const res = r.ok ? await r.json() : null;
    if (res?.ok) lastSent = body;
    else if (res?.wait && force) setTimeout(() => void pushSave(true), 11_000); // saved from another phone a moment ago
  } catch { /* try again next time */ }
}

export async function signOut() {
  await pushSave(true);
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
  location.reload();
}

/** delete the account and everything saved on it (this device keeps its own copy) */
export async function deleteAccount() {
  await fetch('/api/me', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
  location.reload();
}
