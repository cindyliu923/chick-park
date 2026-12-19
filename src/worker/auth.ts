import { DurableObject } from 'cloudflare:workers';
import { FURNITURE, HOME_MAX_ITEMS, STARTER_HOME, placeOk, type FurnitureId, type Placed } from '../shared/constants';

// Sign-in with Google or LINE, and saving your game to your account.
//
// What we keep about a person is as little as works: an account id that is a keyed hash of the
// provider's user number (so it can't be matched to anything outside this game), the time the
// account was made, and the game save the player's own device sends (their chick, collections and
// records: a few keys, capped in size). No email, no real name, no photo.
//
// Keys live only in Cloudflare secrets (`wrangler secret put ...`), never in the code:
//   SESSION_KEY            at least 32 random characters; signs the sign-in cookie
//   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET     from Google Cloud console (OAuth client, web)
//   LINE_CHANNEL_ID / LINE_CHANNEL_SECRET       from the LINE Developers console (LINE Login)
// A provider whose keys aren't set simply doesn't show up. Nothing works without SESSION_KEY.
// DEV_LOGIN=1 (only ever in .dev.vars, which is never deployed) adds a test sign-in for local runs.

export interface AuthEnv {
  ACCOUNTS: DurableObjectNamespace<Accounts>;
  SESSION_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  LINE_CHANNEL_ID?: string;
  LINE_CHANNEL_SECRET?: string;
  DEV_LOGIN?: string;
}

/** the game-save keys a device may store on its account, and the size cap for all of them together */
export const SAVE_KEYS = ['chick.profile', 'chick.fishdex', 'chick.treasures', 'chick.muaythai', 'chick.hoopBest', 'chick.matColor', 'chick.blocked', 'chick.clover', 'chick.tips'] as const;
const SAVE_MAX = 16_000;
const SAVE_EVERY_MS = 10_000;
const SESSION_DAYS = 30;
const LOGINS_PER_HOUR = 20;

const enc = new TextEncoder();
const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = (n = 24) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function hmac(key: string, msg: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
function same(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
function cookies(req: Request) {
  const out: Record<string, string> = {};
  for (const part of (req.headers.get('Cookie') ?? '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
  return out;
}
const cookie = (name: string, value: string, maxAge: number, secure: boolean) =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

interface Provider { authorize: string; token: string; iss: string[]; id?: string; secret?: string; scope: string }
function providers(env: AuthEnv): Record<string, Provider> {
  const p: Record<string, Provider> = {};
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) p.google = { authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', iss: ['https://accounts.google.com', 'accounts.google.com'], id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET, scope: 'openid' };
  if (env.LINE_CHANNEL_ID && env.LINE_CHANNEL_SECRET) p.line = { authorize: 'https://access.line.me/oauth2/v2.1/authorize', token: 'https://api.line.me/oauth2/v2.1/token', iss: ['https://access.line.me'], id: env.LINE_CHANNEL_ID, secret: env.LINE_CHANNEL_SECRET, scope: 'openid' };
  return p;
}
const ready = (env: AuthEnv) => (env.SESSION_KEY ?? '').length >= 32;

/** the signed-in account id from the request's cookie, or null */
export async function sessionUid(req: Request, env: AuthEnv): Promise<string | null> {
  if (!ready(env)) return null;
  const v = cookies(req).cp_s; if (!v) return null;
  const [uid, exp, sig] = v.split('.');
  if (!uid || !exp || !sig || Number(exp) < Date.now() / 1000) return null;
  return same(sig, await hmac(env.SESSION_KEY!, `s:${uid}.${exp}`)) ? uid : null;
}

/** handles /api/auth/* and /api/me; returns null for any other path */
export async function handleAuth(req: Request, env: AuthEnv, url: URL): Promise<Response | null> {
  const path = url.pathname;
  if (!path.startsWith('/api/auth/') && path !== '/api/me') return null;
  const secure = url.protocol === 'https:';
  const prov = providers(env), dev = env.DEV_LOGIN === '1';
  if (path === '/api/auth/config') return json({ google: ready(env) && !!prov.google, line: ready(env) && !!prov.line, dev: ready(env) && dev });
  if (!ready(env)) return json({ error: 'off' }, 404);
  const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts'));
  const ip = req.headers.get('CF-Connecting-IP') ?? 'local';

  // start: send the browser to the provider, with a one-time state and a PKCE verifier in a short cookie
  const start = path.match(/^\/api\/auth\/(google|line|dev)\/start$/);
  if (start && req.method === 'GET') {
    const name = start[1];
    if (!(await accounts.allowLogin(ip))) return new Response('太多次登入了，請一小時後再試', { status: 429 });
    if (name === 'dev') {
      if (!dev) return json({ error: 'off' }, 404);
      return finish(env, accounts, `dev:${(url.searchParams.get('as') ?? 'tester').slice(0, 20)}`, url, secure);
    }
    const p = prov[name]; if (!p) return json({ error: 'off' }, 404);
    const state = rand(), verifier = rand(32);
    const challenge = b64url(await crypto.subtle.digest('SHA-256', enc.encode(verifier)));
    const to = new URL(p.authorize);
    for (const [k, v] of Object.entries({ response_type: 'code', client_id: p.id!, redirect_uri: `${url.origin}/api/auth/${name}/callback`, scope: p.scope, state, code_challenge: challenge, code_challenge_method: 'S256', prompt: name === 'google' ? 'select_account' : 'consent' })) to.searchParams.set(k, v);
    return new Response(null, { status: 302, headers: { Location: to.toString(), 'Set-Cookie': cookie('cp_o', `${name}.${state}.${verifier}`, 600, secure), 'cache-control': 'no-store' } });
  }
  // callback: check the state, swap the code for an id token at the provider, sign in
  const cb = path.match(/^\/api\/auth\/(google|line)\/callback$/);
  if (cb && req.method === 'GET') {
    const name = cb[1], p = prov[name];
    const [oName, state, verifier] = (cookies(req).cp_o ?? '').split('.');
    const back = (msg: string) => new Response(null, { status: 302, headers: { Location: `/?login=${msg}`, 'Set-Cookie': cookie('cp_o', '', 0, secure) } });
    if (!p || oName !== name || !state || !same(state, url.searchParams.get('state') ?? '')) return back('fail');
    const code = url.searchParams.get('code'); if (!code) return back('cancel');
    const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: `${url.origin}/api/auth/${name}/callback`, client_id: p.id!, client_secret: p.secret!, code_verifier: verifier });
    let claims: { sub?: string; aud?: string | string[]; iss?: string; exp?: number } = {};
    try {
      const r = await fetch(p.token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
      if (!r.ok) return back('fail');
      const tok = (await r.json()) as { id_token?: string };
      // the id token came straight from the provider over TLS, so its claims can be read as-is
      const part = (tok.id_token ?? '').split('.')[1] ?? '';
      claims = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    } catch { return back('fail'); }
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!claims.sub || !aud.includes(p.id) || !p.iss.includes(claims.iss ?? '') || (claims.exp ?? 0) < Date.now() / 1000) return back('fail');
    const res = await finish(env, accounts, `${name}:${claims.sub}`, url, secure);
    res.headers.append('Set-Cookie', cookie('cp_o', '', 0, secure));
    return res;
  }
  if (path === '/api/auth/logout' && req.method === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': cookie('cp_s', '', 0, secure) });

  // the account's game save
  if (path === '/api/me') {
    const uid = await sessionUid(req, env);
    if (!uid) return json({ signedIn: false });
    if (req.method === 'GET') return json({ signedIn: true, ...(await accounts.load(uid)) });
    // writes only from our own pages (a form on another site can't save or delete)
    const origin = req.headers.get('Origin');
    if (origin !== url.origin) return json({ error: 'origin' }, 403);
    if (req.method === 'PUT') {
      const text = await req.text();
      if (text.length > SAVE_MAX + 200) return json({ error: 'big' }, 413);
      let data: Record<string, unknown>;
      try { data = JSON.parse(text).data; } catch { return json({ error: 'bad' }, 400); }
      const clean: Record<string, string> = {};
      for (const k of SAVE_KEYS) { const v = data?.[k]; if (typeof v === 'string') clean[k] = v; }
      if (JSON.stringify(clean).length > SAVE_MAX) return json({ error: 'big' }, 413);
      return json(await accounts.save(uid, clean));
    }
    if (req.method === 'DELETE') { await accounts.remove(uid); return json({ ok: true }, 200, { 'Set-Cookie': cookie('cp_s', '', 0, secure) }); }
  }
  return json({ error: 'not found' }, 404);
}

async function finish(env: AuthEnv, accounts: DurableObjectStub<Accounts>, who: string, url: URL, secure: boolean) {
  // the account id: a keyed hash of provider + user number, not reversible without SESSION_KEY
  const uid = (await hmac(env.SESSION_KEY!, `u:${who}`)).slice(0, 22);
  await accounts.touch(uid);
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const sig = await hmac(env.SESSION_KEY!, `s:${uid}.${exp}`);
  return new Response(null, { status: 302, headers: { Location: `${url.origin}/?login=ok`, 'Set-Cookie': cookie('cp_s', `${uid}.${exp}.${sig}`, SESSION_DAYS * 86400, secure), 'cache-control': 'no-store' } });
}

interface Visits { last: number; visits: number; secs: number; name: string; island: string; species: string; days: string[] }

/** One instance holding every account: when it was made and its game save. */
/** whom a player has blocked: their code, the name they had then, when */
interface BlockList { name: string; list: { k: string; n: string; at: number }[] }
export const BLOCK_MAX = 30;

/** a home: the furniture where it stands, how many of each you own, friends may come straight in */
export interface Home { f: Placed[]; own: Partial<Record<FurnitureId, number>>; open: boolean }
/** a friend, by their code and the name they had when you became friends */
interface Friend { k: string; n: string }
/** one private message: who from, the text, when */
interface Dm { f: string; t: string; at: number }
const FRIEND_MAX = 100, DM_PER_DAY = 300, GROUP_SIZE = 20, GROUPS_EACH = 10;
/** a group chat: its id, name, who made it (and can take people out), who's in it */
export interface Group { id: string; n: string; o: string; m: Friend[]; at: number }
/** one group message: who from (code and name), the text, when */
interface Gm { f: string; n: string; t: string; at: number }
/** the key of a conversation between two players, the same whichever of them asks */
const pair = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);
/** a marriage, as each side keeps it: the other's code, their name then, and the day it was registered */
interface Spouse { pk: string; name: string; since: number }
export class Accounts extends DurableObject<AuthEnv> {
  private logins = new Map<string, number[]>();
  private lastSave = new Map<string, number>();

  /** a rough cap on sign-ins per address, so nobody can make us call the providers endlessly */
  allowLogin(ip: string) {
    const now = Date.now(), list = (this.logins.get(ip) ?? []).filter((t) => now - t < 3600_000);
    if (list.length >= LOGINS_PER_HOUR) return false;
    list.push(now); this.logins.set(ip, list);
    if (this.logins.size > 5000) this.logins.clear();
    return true;
  }
  async touch(uid: string) {
    if (!(await this.ctx.storage.get(`a:${uid}`))) await this.ctx.storage.put(`a:${uid}`, { created: Date.now() });
  }
  async load(uid: string) {
    const a = (await this.ctx.storage.get<{ created: number }>(`a:${uid}`)) ?? null;
    const save = (await this.ctx.storage.get<{ data: Record<string, string>; t: number }>(`s:${uid}`)) ?? null;
    return { uid, created: a?.created ?? null, save };
  }
  async save(uid: string, data: Record<string, string>) {
    const now = Date.now();
    if (now - (this.lastSave.get(uid) ?? 0) < SAVE_EVERY_MS) return { ok: false, wait: true };
    if (!(await this.ctx.storage.get(`a:${uid}`))) return { ok: false };
    this.lastSave.set(uid, now);
    if (this.lastSave.size > 5000) this.lastSave.clear();
    await this.ctx.storage.put(`s:${uid}`, { data, t: now });
    return { ok: true, t: now };
  }
  async remove(uid: string) { await this.ctx.storage.delete([`a:${uid}`, `s:${uid}`, `p:${uid}`, `on:${uid}`]); }

  /** where each signed-in account is playing right now, so an account plays on one device at a
   *  time (saved, not just in memory: this object is put to sleep when it's quiet). An account
   *  comes onto an island: returns where it was playing until now, if somewhere else. */
  async claim(uid: string, island: string, conn: string) {
    const prev = (await this.ctx.storage.get<{ island: string; conn: string }>(`on:${uid}`)) ?? null;
    await this.ctx.storage.put(`on:${uid}`, { island, conn });
    return prev && prev.conn !== conn ? prev : null;
  }
  /** that connection has gone (only if it's still the one on record) */
  async release(uid: string, conn: string) {
    const cur = await this.ctx.storage.get<{ conn: string }>(`on:${uid}`);
    if (cur?.conn === conn) await this.ctx.storage.delete(`on:${uid}`);
  }

  // ---- blocking: by a player's code (a keyed hash of their account, or of a guest's device id;
  // never the account itself), both ways, kept here so it follows you and the owner can see it
  /** the codes this player has blocked */
  async blocks(pk: string) {
    return ((await this.ctx.storage.get<BlockList>(`blk:${pk}`))?.list ?? []).map((b) => b.k);
  }
  /** the people this player has blocked, with the names they had then (for their own list) */
  async blockList(pk: string) {
    return (await this.ctx.storage.get<BlockList>(`blk:${pk}`))?.list ?? [];
  }
  /** block (on) or unblock (off) someone; at most BLOCK_MAX, the oldest dropped first */
  async setBlock(pk: string, name: string, target: string, targetName: string, on: boolean) {
    const cur = (await this.ctx.storage.get<BlockList>(`blk:${pk}`)) ?? { name, list: [] };
    let list = cur.list.filter((b) => b.k !== target);
    if (on && target !== pk) list = [...list, { k: target, n: targetName.slice(0, 12), at: Date.now() }].slice(-BLOCK_MAX);
    if (list.length) await this.ctx.storage.put(`blk:${pk}`, { name: (name || cur.name).slice(0, 12), list });
    else await this.ctx.storage.delete(`blk:${pk}`);
    return list;
  }
  // ---- friends (both said yes) and private messages between them ----
  async friends(pk: string) { return (await this.ctx.storage.get<Friend[]>(`fr:${pk}`)) ?? []; }
  /** both sides added, at most FRIEND_MAX each */
  async befriend(a: { pk: string; name: string }, b: { pk: string; name: string }) {
    if (a.pk === b.pk) return false;
    const [fa, fb] = await Promise.all([this.friends(a.pk), this.friends(b.pk)]);
    if (fa.length >= FRIEND_MAX || fb.length >= FRIEND_MAX) return false;
    const add = (l: Friend[], f: Friend) => [...l.filter((x) => x.k !== f.k), f];
    await this.ctx.storage.put({ [`fr:${a.pk}`]: add(fa, { k: b.pk, n: b.name.slice(0, 12) }), [`fr:${b.pk}`]: add(fb, { k: a.pk, n: a.name.slice(0, 12) }) });
    return true;
  }
  async unfriend(a: string, b: string) {
    const [fa, fb] = await Promise.all([this.friends(a), this.friends(b)]);
    await this.ctx.storage.put({ [`fr:${a}`]: fa.filter((x) => x.k !== b), [`fr:${b}`]: fb.filter((x) => x.k !== a) });
    await this.ctx.storage.delete(`dmc:${pair(a, b)}`);
  }
  /** which island someone is on right now, kept only for players with friends (one write as
   *  they come, one as they go; a later connection isn't wiped by an earlier one closing) */
  async setPres(pk: string, island: string, conn: string) { await this.ctx.storage.put(`pr:${pk}`, { i: island, c: conn, at: Date.now() }); }
  async leftPres(pk: string, conn: string) {
    const p = await this.ctx.storage.get<{ c: string }>(`pr:${pk}`);
    if (p?.c === conn) await this.ctx.storage.delete(`pr:${pk}`);
  }
  /** on arriving: your friends' count, how many messages are waiting, and you're findable */
  async arrive(pk: string, island: string, conn: string) {
    const [fr, un] = await Promise.all([this.friends(pk), this.unread(pk)]);
    if (fr.length) await this.setPres(pk, island, conn);
    const gl = await this.groupList(pk);
    return { friends: fr.length, unread: Object.values(un).reduce((n, v) => n + v, 0) + gl.reduce((n, g) => n + g.un, 0) };
  }
  async presence(pks: string[]) {
    const got = await this.ctx.storage.get<{ i: string; at: number }>(pks.slice(0, FRIEND_MAX).map((k) => `pr:${k}`));
    const out: Record<string, string> = {};
    for (const [key, v] of got) if (v && Date.now() - v.at < 12 * 3600_000) out[key.slice(3)] = v.i;
    return out;
  }
  /** a private message, friends only; a day's worth each is capped, and only the last 60 of a conversation kept */
  async dmSend(from: { pk: string; name: string }, to: string, text: string): Promise<{ error: string } | { at: number }> {
    const fr = await this.friends(from.pk);
    if (!fr.some((f) => f.k === to)) return { error: '只能私訊好友喔' };
    const day = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10), dk = `dmd:${from.pk}:${day}`;
    const sent = ((await this.ctx.storage.get<number>(dk)) ?? 0) + 1;
    if (sent > DM_PER_DAY) return { error: '今天的私訊已經傳很多了，明天再聊吧' };
    const at = Date.now(), ck = `dmc:${pair(from.pk, to)}`;
    const conv = ((await this.ctx.storage.get<Dm[]>(ck)) ?? []).concat({ f: from.pk, t: text, at }).slice(-60);
    const un = (await this.ctx.storage.get<Record<string, number>>(`dmu:${to}`)) ?? {};
    un[from.pk] = Math.min(99, (un[from.pk] ?? 0) + 1);
    await this.ctx.storage.put({ [dk]: sent, [ck]: conv, [`dmu:${to}`]: un });
    return { at };
  }
  /** a conversation, and it's read now */
  async dmHistory(pk: string, other: string) {
    const conv = (await this.ctx.storage.get<Dm[]>(`dmc:${pair(pk, other)}`)) ?? [];
    const un = (await this.ctx.storage.get<Record<string, number>>(`dmu:${pk}`)) ?? {};
    if (un[other]) { delete un[other]; await this.ctx.storage.put(`dmu:${pk}`, un); }
    return conv;
  }
  async unread(pk: string) { return (await this.ctx.storage.get<Record<string, number>>(`dmu:${pk}`)) ?? {}; }

  // ---- group chats: made by a player with some of their friends; anyone in it can bring in
  // their own friends (up to GROUP_SIZE), leave, and the one who made it can take people out ----
  private async group(g: string) { return (await this.ctx.storage.get<Group>(`gp:${g}`)) ?? null; }
  async groupsOf(pk: string) { return (await this.ctx.storage.get<string[]>(`gpl:${pk}`)) ?? []; }
  /** your groups, each with its name, how many are in it and how many messages you haven't read */
  async groupList(pk: string) {
    const ids = await this.groupsOf(pk);
    if (!ids.length) return [];
    const [gs, cs, rd] = await Promise.all([
      this.ctx.storage.get<Group>(ids.map((g) => `gp:${g}`)),
      this.ctx.storage.get<Gm[]>(ids.map((g) => `gpc:${g}`)),
      this.ctx.storage.get<Record<string, number>>(`gpr:${pk}`),
    ]);
    const out: { g: string; n: string; m: number; un: number; at: number }[] = [];
    for (const g of ids) {
      const gr = gs.get(`gp:${g}`); if (!gr) continue;
      const conv = cs.get(`gpc:${g}`) ?? [], seen = rd?.[g] ?? 0;
      out.push({ g, n: gr.n, m: gr.m.length, un: Math.min(99, conv.filter((x) => x.at > seen && x.f !== pk).length), at: conv.at(-1)?.at ?? gr.at });
    }
    return out;
  }
  private async putGroup(gr: Group, add: string[] = [], drop: string[] = []) {
    const lists = await this.ctx.storage.get<string[]>([...add, ...drop].map((k) => `gpl:${k}`));
    const w: Record<string, unknown> = { [`gp:${gr.id}`]: gr };
    for (const k of add) w[`gpl:${k}`] = [...(lists.get(`gpl:${k}`) ?? []).filter((x) => x !== gr.id), gr.id];
    for (const k of drop) w[`gpl:${k}`] = (lists.get(`gpl:${k}`) ?? []).filter((x) => x !== gr.id);
    await this.ctx.storage.put(w);
  }
  /** a new group: you and friends of yours (at least one) */
  async groupNew(me: { pk: string; name: string }, name: string, ks: string[]): Promise<{ error: string } | { g: Group }> {
    const mine = await this.groupsOf(me.pk);
    if (mine.length >= GROUPS_EACH) return { error: `最多只能加入 ${GROUPS_EACH} 個群組喔` };
    const fr = await this.friends(me.pk);
    const pick = fr.filter((f) => ks.includes(f.k)).slice(0, GROUP_SIZE - 1);
    if (!pick.length) return { error: '至少要選一位好友' };
    const lists = await this.ctx.storage.get<string[]>(pick.map((f) => `gpl:${f.k}`));
    const ok = pick.filter((f) => (lists.get(`gpl:${f.k}`) ?? []).length < GROUPS_EACH);
    if (!ok.length) return { error: '選的好友群組都滿了' };
    const gr: Group = { id: crypto.randomUUID().slice(0, 12), n: name, o: me.pk, m: [{ k: me.pk, n: me.name.slice(0, 12) }, ...ok], at: Date.now() };
    await this.putGroup(gr, gr.m.map((x) => x.k));
    return { g: gr };
  }
  /** someone in the group brings in a friend of theirs */
  async groupAdd(me: string, g: string, k: string): Promise<{ error: string } | { g: Group; n: string }> {
    const gr = await this.group(g);
    if (!gr || !gr.m.some((x) => x.k === me)) return { error: '你不在這個群組裡' };
    if (gr.m.some((x) => x.k === k)) return { error: '已經在群組裡了' };
    if (gr.m.length >= GROUP_SIZE) return { error: `群組最多 ${GROUP_SIZE} 位喔` };
    const f = (await this.friends(me)).find((x) => x.k === k);
    if (!f) return { error: '只能拉自己的好友進來' };
    if ((await this.groupsOf(k)).length >= GROUPS_EACH) return { error: `${f.n}的群組已經滿了` };
    gr.m.push(f);
    await this.putGroup(gr, [k]);
    return { g: gr, n: f.n };
  }
  /** leave (or, for the one who made it, take someone out); the last one out closes it */
  async groupLeave(me: string, g: string, k = me): Promise<{ error: string } | { g: Group | null; n: string }> {
    const gr = await this.group(g);
    if (!gr || !gr.m.some((x) => x.k === me)) return { error: '你不在這個群組裡' };
    if (k !== me && gr.o !== me) return { error: '只有建立群組的人可以請人離開' };
    const who = gr.m.find((x) => x.k === k); if (!who) return { error: '不在群組裡' };
    gr.m = gr.m.filter((x) => x.k !== k);
    if (gr.o === k && gr.m.length) gr.o = gr.m[0].k;
    if (!gr.m.length) { await this.putGroup(gr, [], [k]); await this.ctx.storage.delete([`gp:${g}`, `gpc:${g}`]); return { g: null, n: who.n }; }
    await this.putGroup(gr, [], [k]);
    return { g: gr, n: who.n };
  }
  async groupRename(me: string, g: string, name: string) {
    const gr = await this.group(g);
    if (!gr || !gr.m.some((x) => x.k === me)) return null;
    gr.n = name; await this.ctx.storage.put(`gp:${g}`, gr);
    return gr;
  }
  /** a message to the group: members only, counted with private messages against the day's cap */
  async groupSend(from: { pk: string; name: string }, g: string, text: string): Promise<{ error: string } | { at: number; g: Group }> {
    const gr = await this.group(g);
    if (!gr || !gr.m.some((x) => x.k === from.pk)) return { error: '你不在這個群組裡' };
    const day = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10), dk = `dmd:${from.pk}:${day}`;
    const sent = ((await this.ctx.storage.get<number>(dk)) ?? 0) + 1;
    if (sent > DM_PER_DAY) return { error: '今天的訊息已經傳很多了，明天再聊吧' };
    const at = Date.now();
    const conv = ((await this.ctx.storage.get<Gm[]>(`gpc:${g}`)) ?? []).concat({ f: from.pk, n: from.name.slice(0, 12), t: text, at }).slice(-80);
    await this.ctx.storage.put({ [dk]: sent, [`gpc:${g}`]: conv });
    return { at, g: gr };
  }
  /** a group's members and messages, and it's read now */
  async groupHistory(pk: string, g: string) {
    const gr = await this.group(g);
    if (!gr || !gr.m.some((x) => x.k === pk)) return null;
    const conv = (await this.ctx.storage.get<Gm[]>(`gpc:${g}`)) ?? [];
    await this.groupSeen(pk, g);
    return { gr, conv };
  }
  // ---- homes in 小雞村: what's in each (and where), what you own, whether friends may walk in ----
  /** a home, or null if nobody's moved in yet */
  async homeOf(pk: string) { return (await this.ctx.storage.get<Home>(`home:${pk}`)) ?? null; }
  /** your home: moved into with the starter furniture the first time */
  async homeMine(pk: string) {
    const h = await this.homeOf(pk); if (h) return h;
    const own: Partial<Record<FurnitureId, number>> = {};
    for (const p of STARTER_HOME) own[p.t] = (own[p.t] ?? 0) + 1;
    const fresh: Home = { f: STARTER_HOME, own, open: false };
    await this.ctx.storage.put(`home:${pk}`, fresh);
    return fresh;
  }
  /** room for one more? (asked before paying) */
  async homeRoom(pk: string) { const h = await this.homeMine(pk); return Object.values(h.own).reduce((n, v) => n + (v ?? 0), 0) < HOME_MAX_ITEMS; }
  /** bought: one more of it, in the storeroom until it's put out */
  async homeBuy(pk: string, t: FurnitureId) {
    const h = await this.homeMine(pk);
    if (!(t in FURNITURE) || Object.values(h.own).reduce((n, v) => n + (v ?? 0), 0) >= HOME_MAX_ITEMS) return null;
    h.own[t] = (h.own[t] ?? 0) + 1;
    await this.ctx.storage.put(`home:${pk}`, h);
    return h;
  }
  /** the furniture arranged anew: only what you own, each where it can stand */
  async homeSave(pk: string, f: Placed[]): Promise<{ error: string } | { home: Home }> {
    const h = await this.homeMine(pk);
    if (!Array.isArray(f) || f.length > HOME_MAX_ITEMS) return { error: '家具太多了' };
    const clean: Placed[] = [], used: Partial<Record<FurnitureId, number>> = {};
    for (const p of f) {
      const q: Placed = { t: String(p?.t) as FurnitureId, x: Math.round(Number(p?.x) * 100) / 100, z: Math.round(Number(p?.z) * 100) / 100, r: Number(p?.r) | 0 };
      if (!(q.t in FURNITURE) || !Number.isFinite(q.x) || !Number.isFinite(q.z)) return { error: '這件家具不對' };
      used[q.t] = (used[q.t] ?? 0) + 1;
      if ((used[q.t] ?? 0) > (h.own[q.t] ?? 0)) return { error: '你沒有那麼多這件家具' };
      clean.push(q);
    }
    for (const q of clean) if (!placeOk(q, clean)) return { error: `${FURNITURE[q.t].name}放不下這裡` };
    h.f = clean;
    await this.ctx.storage.put(`home:${pk}`, h);
    return { home: h };
  }
  async homeOpen(pk: string, open: boolean) { const h = await this.homeMine(pk); h.open = open; await this.ctx.storage.put(`home:${pk}`, h); return h; }

  async groupSeen(pk: string, g: string) {
    const rd = (await this.ctx.storage.get<Record<string, number>>(`gpr:${pk}`)) ?? {};
    rd[g] = Date.now(); await this.ctx.storage.put(`gpr:${pk}`, rd);
  }

  // ---- marriage, registered at the 戶政事務所: kept by each player's code, both sides ----
  /** who this player is married to, if anyone */
  async spouse(pk: string) { return (await this.ctx.storage.get<Spouse>(`m:${pk}`)) ?? null; }
  /** register a marriage: only if neither is married already (checked here, so two at once can't both win) */
  async marry(a: { pk: string; name: string }, b: { pk: string; name: string }) {
    if (a.pk === b.pk) return null;
    const [ma, mb] = await Promise.all([this.spouse(a.pk), this.spouse(b.pk)]);
    if (ma || mb) return null;
    const since = Date.now();
    await this.ctx.storage.put({ [`m:${a.pk}`]: { pk: b.pk, name: b.name.slice(0, 12), since }, [`m:${b.pk}`]: { pk: a.pk, name: a.name.slice(0, 12), since } });
    return since;
  }
  /** register a divorce (or end it on a block): both sides cleared, if they really are married to each other */
  async divorce(a: string, b: string) {
    const ma = await this.spouse(a);
    if (!ma || ma.pk !== b) return false;
    await this.ctx.storage.delete([`m:${a}`, `m:${b}`]);
    return true;
  }
  /** for the owner's dashboard: every block, newest first */
  async adminBlocks() {
    const all = await this.ctx.storage.list<BlockList>({ prefix: 'blk:', limit: 1000 });
    const out: { by: string; byName: string; k: string; n: string; at: number }[] = [];
    for (const [key, v] of all) for (const b of v.list) out.push({ by: key.slice(4), byName: v.name, k: b.k, n: b.n, at: b.at });
    return out.sort((x, y) => y.at - x.at).slice(0, 500);
  }

  /** a signed-in player left an island: when, for how long, and as whom (the chick's name) */
  async visited(uid: string, v: { secs: number; name: string; island: string; species: string }) {
    if (!(await this.ctx.storage.get(`a:${uid}`))) return;
    const p = (await this.ctx.storage.get<Visits>(`p:${uid}`)) ?? { last: 0, visits: 0, secs: 0, name: '', island: '', species: '', days: [] };
    const day = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
    const days = p.days.includes(day) ? p.days : [...p.days, day].slice(-30);
    await this.ctx.storage.put(`p:${uid}`, { last: Date.now(), visits: p.visits + 1, secs: p.secs + Math.max(0, Math.min(43200, v.secs | 0)), name: String(v.name).slice(0, 12), island: String(v.island).slice(0, 12), species: String(v.species).slice(0, 12), days });
  }

  /** for the owner's dashboard: every account (up to 500), newest visit first. Only game data:
   *  the chick's name and look, when it was made, its visits and play time, its collections. */
  async adminList() {
    const [as, ps, ss] = await Promise.all(['a:', 'p:', 's:'].map((prefix) => this.ctx.storage.list<Record<string, unknown>>({ prefix, limit: 500 })));
    const out = [];
    for (const [k, a] of as) {
      const uid = k.slice(2), p = ps.get(`p:${uid}`) as Visits | undefined, sv = ss.get(`s:${uid}`) as { data: Record<string, string>; t: number } | undefined;
      const parse = (key: string) => { try { return JSON.parse(sv?.data?.[key] ?? 'null'); } catch { return null; } };
      const prof = parse('chick.profile') as { name?: string; species?: string; style?: string; color?: string } | null;
      const fish = parse('chick.fishdex'), treasure = parse('chick.treasures'), clover = parse('chick.clover') as { total?: number } | null;
      const count = (v: unknown) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0);
      out.push({
        acct: uid.slice(0, 8), created: (a as { created?: number }).created ?? null,
        name: p?.name || prof?.name || '', species: prof?.species ?? p?.species ?? '', style: prof?.style ?? '', color: prof?.color ?? '',
        last: p?.last ?? null, visits: p?.visits ?? 0, secs: p?.secs ?? 0, days: p?.days.length ?? 0, island: p?.island ?? '',
        saved: sv?.t ?? null, fish: count(fish), treasure: count(treasure), clover: Math.max(0, Math.min(99999, Number(clover?.total) || 0)),
      });
    }
    return out.sort((x, y) => (y.last ?? y.created ?? 0) - (x.last ?? x.created ?? 0));
  }
}
