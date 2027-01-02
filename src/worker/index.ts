import { BLOCK_MAX } from './auth';
import { DurableObject } from 'cloudflare:workers';
import { twTime } from '../shared/stocks';
import {
  ACCESSORIES, ACTIVITIES, COLORS, ITEM_IDS, SHOPS, SPOTS, colorFor, EMOTE_IDS, ISLAND_CAPACITY, QUICK_PHRASES, fromLegacyLook, isSpecies, isStyle,
  FURNITURE, HOME_MAX_ITEMS, type FurnitureId, CIRCUIT, RACE, RACE_CARS, TRACK, onCircuit, trackNearest,
  REPORT_REASONS, SPOT_BY_ID, SPOT_REACH, WALK_RADIUS, randomSpawn, ridePose, roomAt, onDock, onVillage, isSwimwear,
  ZONES, BOARD_BY_ID, BOARD_COLORS, BOARD_MAX_STROKES, BOARD_SIZES, type Stroke,
  MAT, matProblem, matSeats, parseMatSeat, type Mat, LENT, type Put,
  type Accessory, type Activity, type Species, type Style,
  SWIM_RACE, SWIM_CPS, swimCheckpoint, swimLocal, swimAt,
  MUAY_RING, BAND, MINIGAMES, swimmable, inSwanLake, onJetty, swanSpot, swanSeat, SWAN_BERTHS,
  STREET_CAR_BY_ID, CAR_RETURN_MS, ITEMS, NPC_HOMES, eventOn, twMinute, type EventId, ITEM_PRICE, GAME_FEE, PAY_AT_COUNTER, HOME_ITEMS, parseHomeSeat, questsFor, type QuestId, JOB, JOB_BOARD, jobDef, jobOffers,
} from '../shared/constants';
import { cleanChat, cleanName } from '../shared/filter';
import { COUNT_IN, SONG_BY_ID, songLength } from '../shared/songs';
import {
  HIT_EARLY, HIT_HEIGHT, HIT_LATE, HIT_REACH, NPC_MISS, SERVE_DELAY, TEAM_MAX, TEAM_NAMES, WIN_PAUSE,
  COURTS, PARTNER_MISS, aimAt, ballAt, canReach, emptyVb, hitRules, needsPartner, partnerHome, flight, nearCourt, serveFrom, type Side, type Traj, type VbState,
} from '../shared/volley';
import type { ClientMsg, JobState, Parked, PublicPlayer, ServerMsg } from '../shared/protocol';
import { Stats, twDay } from './stats';
export { Stats };

import { handleAuth, sessionUid, type AuthEnv } from './auth';
export { Accounts } from './auth';
export { Market } from './market';
import type { Market } from './market';

export interface Env extends AuthEnv {
  ISLAND: DurableObjectNamespace<Island>;
  LOBBY: DurableObjectNamespace<Lobby>;
  STATS: DurableObjectNamespace<Stats>;
  MARKET: DurableObjectNamespace<Market>;
  /** the dashboard key, set with `wrangler secret put ADMIN_KEY` (never in the code) */
  ADMIN_KEY?: string;
  ASSETS: Fetcher;
}

// Only island-1 … island-999 exist, so nobody can make the server spin up endless islands.
const ISLAND_NAME = /^island-[1-9]\d{0,2}$/;
// Per island, per public address. Offices, schools and mobile networks put many people
// behind one address, so this is generous; it only stops one person opening hundreds.
const MAX_PER_IP = 20;
const MAX_SOCKETS = ISLAND_CAPACITY + 15;
const MAX_REPORTS = 300;
/** how often each island sends its counts to the dashboard */
const FLUSH_MS = 5 * 60_000;
/** things that happen only on a player's device, which they may tell us about for the stats */
const CLIENT_EVENTS = new Set(['dive', 'treasure', 'slide', 'book', 'fishcatch', 'photo', 'fortune', 'pray', 'hoop', 'map', 'release', 'clover']);
const hashId = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`chick:${s}`)))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Compare two strings without leaking how much of them matched. */
function sameKey(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

/**
 * The owner's dashboard API. It is switched off unless an ADMIN_KEY secret is set, and the
 * key must be at least 24 characters. Five wrong keys from one address lock it out for an hour.
 */
async function admin(req: Request, env: Env, url: URL): Promise<Response> {
  const key = env.ADMIN_KEY ?? '';
  if (key.length < 24) return new Response('Not found', { status: 404 });
  const stats = env.STATS.get(env.STATS.idFromName('stats'));
  const ip = req.headers.get('CF-Connecting-IP') ?? 'local';
  if (await stats.locked(ip)) return json({ error: 'locked' }, 429);
  const auth = req.headers.get('Authorization') ?? '';
  if (!sameKey(auth, `Bearer ${key}`)) { await stats.failed(ip); return json({ error: 'key' }, 401); }
  if (url.pathname === '/api/admin/summary' && req.method === 'GET') {
    const lobby = env.LOBBY.get(env.LOBBY.idFromName('lobby'));
    const islands = (await (await lobby.fetch('https://lobby/list')).json()) as { island: string; players: number }[];
    return json({ ...(await stats.summary(30)), islands, now: Date.now() });
  }
  if (url.pathname === '/api/admin/players' && req.method === 'GET') {
    // who is on each island right now (only islands with someone on them, asked once each)
    const lobby = env.LOBBY.get(env.LOBBY.idFromName('lobby'));
    const islands = ((await (await lobby.fetch('https://lobby/list')).json()) as { island: string; players: number }[])
      .filter((i) => i.players > 0 && ISLAND_NAME.test(i.island)).slice(0, 40);
    const lists = await Promise.all(islands.map((i) => env.ISLAND.get(env.ISLAND.idFromName(i.island)).adminPlayers().catch(() => null)));
    // islands whose count the lobby has wrong (left over from a restart that dropped everyone without a
    // goodbye): put it right, so new players are spread over the islands by real numbers
    await Promise.all(islands.map((i, k) => (lists[k] && lists[k]!.length !== i.players
      ? lobby.fetch('https://lobby/report', { method: 'POST', body: JSON.stringify({ island: i.island, n: lists[k]!.length }) }).catch(() => null) : null)));
    return json({ players: lists.flatMap((l) => l ?? []), now: Date.now() });
  }
  if (url.pathname === '/api/admin/accounts' && req.method === 'GET') {
    const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts'));
    return json({ accounts: await accounts.adminList(), now: Date.now() });
  }
  // who has blocked whom (names as they were then), and lifting one: it takes effect the next time
  // the one who blocked comes onto an island
  if (url.pathname === '/api/admin/market' && req.method === 'GET') {
    return json(await env.MARKET.get(env.MARKET.idFromName('market')).admin());
  }
  if (url.pathname === '/api/admin/market/refresh' && req.method === 'POST') {
    return json({ result: await env.MARKET.get(env.MARKET.idFromName('market')).refresh().catch((e) => String(e)) });
  }
  if (url.pathname === '/api/admin/market/ingest' && req.method === 'POST') {
    const b = (await req.json().catch(() => null)) as { all?: Record<string, string>[]; idx?: Record<string, string>[] } | null;
    return json({ result: await env.MARKET.get(env.MARKET.idFromName('market')).ingest(b?.all ?? null, b?.idx ?? null) });
  }
  if (url.pathname === '/api/admin/blocks' && req.method === 'GET') {
    const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts'));
    return json({ blocks: await accounts.adminBlocks(), now: Date.now() });
  }
  if (url.pathname === '/api/admin/unblock' && req.method === 'POST') {
    const b = (await req.json().catch(() => null)) as { by?: unknown; k?: unknown } | null;
    const by = String(b?.by ?? ''), k = String(b?.k ?? '');
    if (!/^[0-9a-f]{10}$/.test(by) || !/^[0-9a-f]{10}$/.test(k)) return json({ error: 'bad' }, 400);
    const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts'));
    await accounts.setBlock(by, '', k, '', false);
    return json({ ok: true });
  }
  return new Response('Not found', { status: 404 });
}

/**
 * 小雞證券交易所. The market (the day being played) and the leaderboard are the same for everyone, so
 * they're cached for a minute at the edge; an account is yours: by your signed-in account, or else by
 * this device's own random id (sent in the body, never shown). Only play money.
 */
async function stock(req: Request, env: Env, url: URL): Promise<Response> {
  const market = env.MARKET.get(env.MARKET.idFromName('market'));
  // on a local test server only (DEV_LOGIN is never set when deployed): trade as if at another time
  const at = env.DEV_LOGIN === '1' && req.headers.get('x-market-at') ? Number(req.headers.get('x-market-at')) : undefined;
  const cached = async (make: () => Promise<unknown>) => {
    const cache = (caches as unknown as { default: Cache }).default, key = new Request(url.toString());
    const hit = await cache.match(key); if (hit) return hit;
    const res = json(await make()); res.headers.set('cache-control', 'public, max-age=60');
    await cache.put(key, res.clone()).catch(() => {});
    return res;
  };
  if (url.pathname === '/api/market' && req.method === 'GET') return at ? json(await market.market(at)) : cached(() => market.market());
  if (url.pathname === '/api/stock/top' && req.method === 'GET') return cached(() => market.top());
  if (req.method !== 'POST') return new Response('Not found', { status: 404 });
  const body = (await req.json().catch(() => null)) as { guest?: unknown; name?: unknown; code?: unknown; side?: unknown; qty?: unknown; limit?: unknown; id?: unknown } | null;
  const uid = await sessionUid(req, env).catch(() => null), guest = String(body?.guest ?? '');
  if (!uid && !/^[0-9a-f-]{20,40}$/i.test(guest)) return json({ error: 'who' }, 400);
  const key = uid ? `u:${uid}` : `g:${await hashId(guest)}`, name = cleanName(String(body?.name ?? '')) ?? '小雞';
  if (url.pathname === '/api/stock/me') return json(await market.me(key, name, !!uid, at));
  if (url.pathname === '/api/stock/checkin') return json(await market.checkIn(key, name, !!uid, at));
  if (url.pathname === '/api/stock/rescue') return json(await market.rescue(key, at));
  if (url.pathname === '/api/stock/order') {
    const side = body?.side === 'sell' ? 'sell' : body?.side === 'buy' ? 'buy' : null;
    if (!side) return json({ error: 'side' }, 400);
    const limit = body?.limit === null || body?.limit === undefined ? null : Number(body.limit);
    return json(await market.order(key, name, !!uid, String(body?.code ?? ''), side, Number(body?.qty), limit, at));
  }
  if (url.pathname === '/api/stock/cancel') return json(await market.cancel(key, String(body?.id ?? '').slice(0, 12), at));
  if (url.pathname === '/api/stock/trade') {
    const side = body?.side === 'sell' ? 'sell' : body?.side === 'buy' ? 'buy' : null;
    if (!side) return json({ error: 'side' }, 400);
    return json(await market.trade(key, name, !!uid, String(body?.code ?? ''), side, Number(body?.qty), at));
  }
  return new Response('Not found', { status: 404 });
}

export default {
  /** each weekday afternoon, after the Taiwan market has closed: take the day's closing prices */
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(env.MARKET.get(env.MARKET.idFromName('market')).refresh().catch(() => 'failed'));
  },
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const lobby = () => env.LOBBY.get(env.LOBBY.idFromName('lobby'));

    if (url.pathname === '/api/join') {
      const want = url.searchParams.get('island') ?? '';
      return lobby().fetch(`https://lobby/assign?want=${encodeURIComponent(want)}`);
    }
    if (url.pathname === '/api/islands') return lobby().fetch('https://lobby/list');
    if (url.pathname.startsWith('/api/admin/')) return admin(req, env, url);
    if (url.pathname.startsWith('/api/stock/') || url.pathname === '/api/market') return stock(req, env, url);
    const auth = await handleAuth(req, env, url);
    if (auth) return auth;

    const m = url.pathname.match(/^\/ws\/([a-z0-9-]{1,24})$/);
    if (m && !ISLAND_NAME.test(m[1])) return new Response('Unknown island', { status: 404 });
    if (m) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
      const stub = env.ISLAND.get(env.ISLAND.idFromName(m[1]));
      const fwd = new Request(req);
      fwd.headers.set('x-island', m[1]);
      fwd.headers.delete('x-uid');
      const uid = await sessionUid(req, env).catch(() => null);
      if (uid) fwd.headers.set('x-uid', uid);
      return stub.fetch(fwd);
    }
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;

// ---------------------------------------------------------------------------
// Lobby: one instance, keeps a rough head count per island and picks one for
// new players. The island itself enforces the hard cap.
// ---------------------------------------------------------------------------
type Counts = Record<string, { n: number; t: number }>;

export class Lobby extends DurableObject<Env> {
  private peak = { key: '', n: 0 };
  private async counts(): Promise<Counts> {
    const c = (await this.ctx.storage.get<Counts>('counts')) ?? {};
    const now = Date.now();
    for (const [k, v] of Object.entries(c)) if (v.n === 0 && now - v.t > 3600_000) delete c[k];
    return c;
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/report' && req.method === 'POST') {
      const { island, n } = (await req.json()) as { island: string; n: number };
      if (!ISLAND_NAME.test(island)) return new Response('bad', { status: 400 });
      const c = await this.counts();
      c[island] = { n: Math.max(0, n | 0), t: Date.now() };
      await this.ctx.storage.put('counts', c);
      // the busiest moment of each hour, for the dashboard (only sent when it goes up)
      const total = Object.values(c).reduce((s, v) => s + (Date.now() - v.t < 3600_000 ? v.n : 0), 0);
      const now = Date.now(), day = twDay(now), hour = new Date(now + 8 * 3600_000).getUTCHours();
      const key = `${day}:${hour}`;
      if (this.peak.key !== key) this.peak = { key, n: 0 };
      if (total > this.peak.n) {
        this.peak.n = total;
        // not awaited, so two islands reporting at once can't overwrite each other's counts
        this.env.STATS.get(this.env.STATS.idFromName('stats')).add({ day, max: { peak: total, [`hour:${String(hour).padStart(2, '0')}`]: total } }).catch(() => { /* best effort */ });
      }
      return new Response('ok');
    }
    if (url.pathname === '/list') {
      const c = await this.counts();
      return json(Object.entries(c).map(([island, v]) => ({ island, players: v.n })).sort((a, b) => a.island.localeCompare(b.island, 'en', { numeric: true })));
    }
    if (url.pathname === '/assign') {
      const c = await this.counts();
      const want = url.searchParams.get('want') ?? '';
      if (want && ISLAND_NAME.test(want) && (c[want]?.n ?? 0) < ISLAND_CAPACITY) return json({ island: want });
      // fill islands in order, leaving a little room for friends joining by link
      for (let i = 1; i <= 999; i++) {
        const name = `island-${i}`;
        if ((c[name]?.n ?? 0) < ISLAND_CAPACITY - 4) return json({ island: name });
      }
      return json({ error: 'full' }, 503);
    }
    return new Response('Not found', { status: 404 });
  }
}

// ---------------------------------------------------------------------------
// Island: one Durable Object per island. Uses the WebSocket Hibernation API, so
// all per-player state lives in the socket attachment and survives hibernation.
// ---------------------------------------------------------------------------
interface Att {
  id: string;
  island: string;
  joined: boolean;
  guest: string;
  name: string;
  species: Species;
  style: Style;
  color: string;
  acc: Accessory;
  x: number;
  z: number;
  ry: number;
  a: Activity;
  spot: string | null;
  item: string | null;
  lastChat: number;
  lastEmote: number;
  /** your account's key (for today's quests), and which of them the Market has already paid today */
  qKey?: string; qDay?: string; qDone?: string[];
  /** picked up at the store, not paid for yet; a paid go at a night-market game (its prize still to come) */
  unpaid?: string; prize?: { b: string; at: number }; lastBuy?: number;
  /** when they last changed their look at the wardrobe */
  lastLook?: number;
  /** the signed-in account (a keyed hash), if any: for the owner's per-player page */
  uid?: string;
  lastRh?: number;
  /** a band song this player started: which, and when it starts and ends (ms) */
  band?: { song: string; start: number; end: number };
  lastRhs?: number;
  lastRhr?: number;
  lastMgr?: number;
  lastGive?: number;
  /** an errand being run (小雞跑腿), and when this player last asked about one */
  job?: JobState & { hop?: boolean }; lastJob?: number;
  // 泰拳 against another player: who you're fighting, your health, when you put your guard up, when you can strike again
  mtVs?: string;
  mtHp?: number;
  mtBlock?: number;
  mtCd?: number;
  mtKo?: number;
  mtBlockMsg?: number;
  moveWin: number; // start of the current 1s rate window
  moveN: number;
  chats: string[];
  reportedBy: string[];
  mutedUntil: number;
  strokeWin: number;
  strokeN: number;
  ip: string;
  lastReport: number;
  lastBoard: number;
  mat?: Mat | null;
  lastMat?: number;
  put?: Put | null;
  lastPut?: number;
  /** married to: their code and name */
  sp?: { pk: string; name: string } | null;
  /** a registration asked of someone at the counter, waiting for their answer */
  wedAsk?: { to: string; op: 'marry' | 'divorce'; at: number } | null;
  lastWed?: number;
  /** a friend request waiting for an answer, and the rate windows for friends and private messages */
  frAsk?: { to: string; at: number } | null;
  lastFr?: number;
  lastFrL?: number;
  lastGp?: number;
  lastRace?: number;
  /** in the swim race (so a move needn't look it up) */
  swimR?: boolean; lastSwim?: number;
  /** inside a home: its token, and whose it is */
  hm?: string | null;
  hmK?: string | null;
  /** friends let in at the door (by code), when */
  grants?: Record<string, number>;
  lastHome?: number;
  lastKnock?: number;
  /** has friends, so the accounts store knows where they are */
  hasFr?: boolean;
  lastDm?: number;
  dmWin?: number;
  dmN?: number;
  wear?: string | null;
  lastWear?: number;
  /** which net game you're playing, and on which side */
  court?: string | null;
  vb?: Side | null;
  lastVb?: number;
  /** for the stats: phone or computer, country, when you arrived, which area you're in */
  dev?: 'm' | 'd';
  cc?: string;
  joinedAt?: number;
  zone?: string | null;
  lastEv?: number;
  /** this player's code for blocking (a keyed hash of the account or the guest's device id), and the
   *  codes they've blocked: two players either of whom blocked the other don't see each other at all */
  pk?: string;
  bk?: string[];
  lastBlk?: number;
}
/** either of these two has blocked the other */
const apart = (x: Att, y: Att) => !!(x.pk && y.bk?.includes(x.pk)) || !!(y.pk && x.bk?.includes(y.pk));

/** storage keys for a whiteboard; the original board keeps its old keys so nothing drawn is lost */
const boardKeys = (id: string) => (id === 'm0' ? { prefix: 'bs:', count: 'bscount' } : { prefix: `wb:${id}:`, count: `wbcount:${id}` });
const rid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 10);
const num = (v: unknown, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
const r2 = (v: number) => Math.round(v * 100) / 100;

function pub(a: Att): PublicPlayer {
  return { id: a.id, name: a.name, species: a.species, style: a.style, color: a.color, acc: a.acc, x: a.x, z: a.z, ry: a.ry, a: a.a, spot: a.spot, item: a.item, mat: a.mat ?? null, put: a.put ?? null, sp: a.sp?.name ?? null, wear: a.wear ?? null, hm: a.hm ?? null };
}

export class Island extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // keep-alive pings are answered without waking the object (and are not billed)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private parked: Record<string, Parked> | null = null;

  // ---- stats: counted in memory, sent to the Stats object every few minutes ----
  private counts = new Map<string, number>();
  private visitors = new Set<string>();
  private lastFlush = Date.now();
  private bump(k: string, n = 1) { this.counts.set(k, (this.counts.get(k) ?? 0) + n); }
  private async flush(force = false) {
    const now = Date.now();
    if (!force && now - this.lastFlush < FLUSH_MS) return;
    if (!this.counts.size && !this.visitors.size) { this.lastFlush = now; return; }
    const body = { day: twDay(now), counts: Object.fromEntries(this.counts), visitors: [...this.visitors] };
    this.counts.clear(); this.visitors.clear(); this.lastFlush = now;
    this.env.STATS.get(this.env.STATS.idFromName('stats')).add(body).catch(() => { /* stats are best effort */ });
  }

  /** where each scooter has been left on this island (kept in storage so it survives sleep) */
  private async scooters(): Promise<Record<string, Parked>> {
    if (!this.parked) this.parked = (await this.ctx.storage.get<Record<string, Parked>>('parked')) ?? {};
    // a town car left out for a while is driven back to its bay in the car park (looked at whenever
    // someone arrives or gets in or out: no timer of its own)
    const now = Date.now(), driven = new Set(this.joined().map(([, p]) => p.a === 'drive' ? p.spot : null));
    let back = false;
    for (const [id, v] of Object.entries(this.parked)) {
      const home = STREET_CAR_BY_ID[id];
      if (!home || driven.has(id) || !v.at || now - v.at < CAR_RETURN_MS) continue;
      delete this.parked[id]; back = true;
      this.broadcast({ t: 'park', id, x: home.x, z: home.z, ry: home.ry });
    }
    if (back) await this.ctx.storage.put('parked', this.parked);
    return this.parked;
  }

  async fetch(req: Request): Promise<Response> {
    const island = req.headers.get('x-island') ?? 'island-1';
    // limit connections per address and per island before accepting anything
    const ip = req.headers.get('CF-Connecting-IP') ?? 'local';
    const open = this.ctx.getWebSockets().filter((w) => w.readyState === WebSocket.OPEN);
    if (open.length >= MAX_SOCKETS) { this.bump('conn:busy'); return new Response('Island busy', { status: 503 }); }
    if (open.filter((w) => this.att(w).ip === ip).length >= MAX_PER_IP) { this.bump('conn:ip'); return new Response('Too many connections', { status: 429 }); }
    this.bump('conn');
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const att: Att = {
      id: rid(), island, joined: false, guest: '', name: '', species: 'chick', style: 'mochi', color: COLORS[0], acc: 'none',
      x: 0, z: 0, ry: 0, a: 'idle', spot: null, item: null, lastChat: 0, lastEmote: 0, moveWin: 0, moveN: 0,
      chats: [], reportedBy: [], mutedUntil: 0, strokeWin: 0, strokeN: 0, ip, lastReport: 0, lastBoard: 0,
      dev: /Mobi|Android|iPhone|iPad/i.test(req.headers.get('User-Agent') ?? '') ? 'm' : 'd',
      cc: (req.headers.get('CF-IPCountry') ?? 'XX').slice(0, 2).toUpperCase(),
      uid: /^[A-Za-z0-9_-]{10,40}$/.test(req.headers.get('x-uid') ?? '') ? req.headers.get('x-uid')! : undefined,
    };
    server.serializeAttachment(att);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** an account signed in on another device: tell this connection why, and close it */
  kick(conn: string) {
    for (const ws of this.ctx.getWebSockets()) {
      if (this.att(ws).id !== conn) continue;
      this.send(ws, { t: 'err', code: 'elsewhere', msg: '你已經在另一台裝置登入了' });
      try { ws.close(4001, 'elsewhere'); } catch { /* already closing */ }
    }
  }

  /** a message for some players who may be on this island (not to anyone who's blocked the
   *  sender): the codes of the ones who got it */
  deliver(pks: string[], m: ServerMsg, from?: string) {
    const got: string[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const p = this.att(ws);
      if (!p.joined || !p.pk || !pks.includes(p.pk) || (from && p.bk?.includes(from))) continue;
      this.send(ws, m); got.push(p.pk);
    }
    return got;
  }

  /** to players wherever they are: here first, then each island the rest are on (one call each) */
  private async fanout(island: string, pks: string[], m: ServerMsg, from?: string) {
    const got = new Set(this.deliver(pks, m, from));
    const rest = pks.filter((k) => !got.has(k));
    if (!rest.length) return;
    const on = await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')).presence(rest).catch(() => ({} as Record<string, string>));
    const by = new Map<string, string[]>();
    for (const [k, i] of Object.entries(on)) if (i !== island) by.set(i, [...(by.get(i) ?? []), k]);
    await Promise.all([...by].slice(0, 20).map(([i, ks]) => this.env.ISLAND.get(this.env.ISLAND.idFromName(i)).deliver(ks, m, from).catch(() => [])));
  }

  /** the band song playing (or counting in) on this island, if any */
  private bandSong(now: number) {
    for (const [, p] of this.joined()) if (p.band && p.band.end > now) return { song: p.band.song, start: p.band.start };
    return null;
  }

  /** for the owner's dashboard: everyone on this island now. No addresses, no account details:
   *  only what other players can see anyway, plus how long they've been on and whether they're
   *  signed in, reported or muted. */
  adminPlayers() {
    const now = Date.now();
    return this.joined().map(([, a]) => ({
      island: a.island, name: a.name, species: a.species, style: a.style, color: a.color, wear: a.wear ?? null,
      act: a.a, spot: a.spot, item: a.item, zone: a.zone ?? null, since: a.joinedAt ?? now,
      member: !!a.uid, acct: a.uid ? a.uid.slice(0, 8) : null, dev: a.dev ?? 'd', cc: a.cc ?? 'XX',
      reports: a.reportedBy.length, muted: a.mutedUntil > now, chats: a.chats.length,
    }));
  }

  private att(ws: WebSocket): Att {
    return ws.deserializeAttachment() as Att;
  }

  private joined(except?: WebSocket): [WebSocket, Att][] {
    const out: [WebSocket, Att][] = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except || ws.readyState !== WebSocket.OPEN) continue;
      const a = this.att(ws);
      if (a.joined) out.push([ws, a]);
    }
    return out;
  }

  private send(ws: WebSocket, msg: ServerMsg) {
    if (msg.t === 'deny') this.bump(`deny:${msg.what}`);
    try { ws.send(JSON.stringify(msg)); } catch { /* socket closing */ }
  }

  private broadcast(msg: ServerMsg, except?: WebSocket) {
    const s = JSON.stringify(msg), all = this.joined();
    // something one player did: not to anyone either of them has blocked
    const fromId = msg.t === 'join' ? msg.p.id : (msg as { id?: unknown }).id;
    const from = typeof fromId === 'string' ? all.find(([, p]) => p.id === fromId)?.[1] : undefined;
    for (const [ws, p] of all) {
      if (ws === except || (from && p.id !== from.id && apart(p, from))) continue;
      try { ws.send(s); } catch { /* ignore */ }
    }
  }

  private async reportCount(island: string, except?: WebSocket) {
    const n = this.joined(except).length;
    // every arrival and departure is sent (they're rare): skipping some to save requests left the
    // dashboard's head count behind
    try {
      const lobby = this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby'));
      await lobby.fetch('https://lobby/report', { method: 'POST', body: JSON.stringify({ island, n }) });
    } catch { /* lobby counts are best effort */ }
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 1024) return;
    let msg: ClientMsg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const a = this.att(ws);
    const now = Date.now();
    this.bump('msgs');
    if (now - this.lastFlush > FLUSH_MS) void this.flush();

    if (msg.t === 'hello') {
      if (a.joined) return;
      const name = cleanName(String(msg.name ?? ''));
      if (!name) { this.bump('name:bad'); return this.send(ws, { t: 'err', code: 'name', msg: '這個名字不能用，換一個吧' }); }
      if (this.joined().length >= ISLAND_CAPACITY + 6) {
        this.send(ws, { t: 'err', code: 'full', msg: '這座島客滿了' });
        ws.close(4001, 'full');
        return;
      }
      a.name = name;
      const legacy = fromLegacyLook(msg.look);
      a.species = isSpecies(msg.species) ? msg.species : legacy.species;
      a.style = isStyle(msg.style) ? msg.style : legacy.style;
      a.color = colorFor(a.species, String(msg.color));
      a.acc = (ACCESSORIES as readonly string[]).includes(msg.acc) ? (msg.acc as Accessory) : 'none';
      a.guest = String(msg.guest ?? '').slice(0, 40) || a.id;
      // coming back after a dropped connection: carry on where you were, if that's somewhere you can be
      const bx = num(msg.x, -600, 600), bz = num(msg.z, -600, 600), bry = num(msg.ry, -100, 100);
      if (bx !== null && bz !== null && ((roomAt(bx, bz) && roomAt(bx, bz)!.id !== 'home') || onCircuit(bx, bz) || onDock(bx, bz) || onJetty(bx, bz) || onVillage(bx, bz) || Math.hypot(bx, bz) <= WALK_RADIUS)) Object.assign(a, { x: r2(bx), z: r2(bz), ry: r2(bry ?? 0) });
      else Object.assign(a, randomSpawn());
      a.joined = true; a.joinedAt = now;
      // one account, one chick: signing in here takes the account off any other device
      if (a.uid) {
        const prev = await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')).claim(a.uid, a.island, a.id).catch(() => null);
        if (prev) {
          if (prev.island === a.island) this.kick(prev.conn);
          else await this.env.ISLAND.get(this.env.ISLAND.idFromName(prev.island)).kick(prev.conn).catch(() => {});
        }
      }
      a.pk = (await hashId(a.uid ? `u:${a.uid}` : `g:${a.guest}`)).slice(0, 10);
      a.bk = (await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')).blocks(a.pk).catch(() => [] as string[])).slice(-BLOCK_MAX);
      { const m = await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')).spouse(a.pk).catch(() => null); a.sp = m ? { pk: m.pk, name: m.name } : null; }
      const arr = await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')).arrive(a.pk, a.island, a.id).catch(() => null);
      a.hasFr = !!arr?.friends;
      a.qKey = a.uid ? `u:${a.uid}` : `g:${await hashId(a.guest)}`; // (your account, for today's quests)
      ws.serializeAttachment(a);
      this.bump('join'); this.bump(`dev:${a.dev ?? 'd'}`); this.bump(`cc:${a.cc ?? 'XX'}`);
      this.visitors.add(await hashId(a.guest));
      void this.questSend(ws, a);
      this.send(ws, { t: 'welcome', id: a.id, island: a.island, players: this.joined().filter(([, p]) => p.id === a.id || !apart(a, p)).map(([, p]) => pub(p)), parked: await this.scooters(), now: Date.now(), band: this.bandSong(now) ?? undefined });
      for (const [id, v] of Object.entries(this.courts)) if (v.cur) this.send(ws, { t: 'vb', c: id, s: v });
      if (arr?.unread) this.send(ws, { t: 'dmUnread', n: arr.unread });
      await this.raceEnsure(); if (this.race.start) this.send(ws, { t: 'race', r: this.raceState() });
      await this.swimEnsure(); if (this.swim.start) this.send(ws, { t: 'swim', r: this.swimState() });
      this.broadcast({ t: 'join', p: pub(a) }, ws);
      await this.reportCount(a.island);
      return;
    }
    if (!a.joined) return;

    switch (msg.t) {
      case 'move': {
        if (now - a.moveWin > 1000) { a.moveWin = now; a.moveN = 0; }
        if (++a.moveN > 20) { if (a.moveN === 21) this.bump('ratelimit'); return; } // more than 20 updates a second: drop
        let x = num(msg.x, -600, 600), z = num(msg.z, -600, 600); // radius / hall checks below
        const ry = num(msg.ry, -100, 100);
        if (x === null || z === null || ry === null) return;
        const d = Math.hypot(x, z);
        const steering = a.a === 'drive' && !!swanSpot(a.spot) && !swanSpot(a.spot)!.passenger;
        const inRoom = roomAt(x, z);
        // inside a home only once let in (your own, or a friend's who opened the door); stepping out
        // of it leaves it
        if (inRoom?.id === 'home' && !a.hm) return;
        if (inRoom?.id !== 'home' && a.hm) { a.hm = null; a.hmK = null; this.broadcast({ t: 'hm', id: a.id, hm: null }); }
        if (inRoom || onDock(x, z, 0.5) || onJetty(x, z, 0.5) || onVillage(x, z, 0.5) || onCircuit(x, z, 0.5)) { /* indoors, out on the pier or a jetty, over at 小雞村 or the circuit */ }
        else if (steering && inSwanLake(x, z, 1)) { /* pedalling a swan boat about its stretch of sea */ }
        else if (steering) return; // a swan can't leave the ropes
        else if (a.wear && a.a === 'idle' && swimmable(x, z)) { /* in swimwear, out swimming in the sea */ }
        else if (d > WALK_RADIUS) { x = (x / d) * WALK_RADIUS; z = (z / d) * WALK_RADIUS; }
        // (carrying an errand's parcel: a jump across the map in one step means it wasn't carried there)
        if (a.job?.st === 'drop' && Math.hypot(x - a.x, z - a.z) > 30) a.job.hop = true;
        a.x = r2(x); a.z = r2(z); a.ry = r2(ry);
        if (a.spot?.startsWith('car:')) { await this.raceEnsure(); if (this.race.racers[a.id]) this.raceMove(a, now); }
        if (a.swimR) { await this.swimEnsure(); if (this.swim.racers[a.id]) this.swimMove(a, now); else { a.swimR = false; ws.serializeAttachment(a); } }
        // which area you're in, counted each time you arrive somewhere new
        const zone = roomAt(a.x, a.z)?.id ?? ZONES.find((zn) => Math.hypot(a.x - zn.x, a.z - zn.z) < zn.r)?.id ?? null;
        if (zone !== (a.zone ?? null)) { a.zone = zone; if (zone) this.bump(`zone:${zone}`); }
        // stepping about inside the ropes during a bout keeps you in your corner's bout
        const inRope = (a.spot === 'ringmt' || a.spot === 'ringmt2') && Math.abs(a.x - MUAY_RING.x) <= MUAY_RING.size / 2 - 0.5 && Math.abs(a.z - MUAY_RING.z) <= MUAY_RING.size / 2 - 0.5;
        if (a.a !== 'idle' && a.a !== 'drive' && !inRope) { a.a = 'idle'; a.spot = null; } // riding a scooter keeps going
        const leftCourt = a.court && a.vb != null && (!COURTS[a.court] || !nearCourt(COURTS[a.court], a.x, a.z));
        ws.serializeAttachment(a);
        if (leftCourt) this.vbLeave(ws, a, now / 1000);
        this.broadcast({ t: 'm', id: a.id, x: a.x, z: a.z, ry: a.ry }, ws);
        return;
      }
      case 'act': {
        const act = String(msg.a) as Activity;
        if (!(ACTIVITIES as readonly string[]).includes(act)) return;
        if (act === 'idle') {
          if (a.a === 'drive' && a.spot && !swanSpot(a.spot)) {
            // leave the scooter where you got off
            const p = await this.scooters();
            p[a.spot] = { x: a.x, z: a.z, ry: a.ry, ...(STREET_CAR_BY_ID[a.spot] ? { at: Date.now() } : {}) };
            await this.ctx.storage.put('parked', p);
            this.broadcast({ t: 'park', id: a.spot, x: a.x, z: a.z, ry: a.ry });
          }
          a.a = 'idle'; a.spot = null;
        } else if (act === 'lie') {
          a.a = 'lie'; a.spot = null; // lie down right where you are
        } else if ((act === 'sit' || act === 'sleep') && parseHomeSeat(msg.spot)) {
          // a seat in a home (its furniture is the owner's, laid out on their screen): only once inside,
          // never one someone else in the same home is using, and not far from where you stand
          const id = String(msg.spot), x = num(msg.x, -1e4, 1e4), z = num(msg.z, -1e4, 1e4), ry = num(msg.ry, -100, 100);
          if (!a.hm || roomAt(a.x, a.z)?.id !== 'home' || x === null || z === null || ry === null) return;
          if (roomAt(x, z)?.id !== 'home' || Math.hypot(x - a.x, z - a.z) > 3) return this.send(ws, { t: 'deny', what: 'act', msg: '再走近一點喔' });
          if (this.joined(ws).some(([, p]) => p.spot === id && p.hm === a.hm)) return this.send(ws, { t: 'deny', what: 'act', msg: '有人坐了，換個位子吧' });
          a.a = act; a.spot = id; a.x = r2(x); a.z = r2(z); a.ry = r2(ry);
          void this.questDone(a, 'home');
        } else if (act === 'sit' && parseMatSeat(msg.spot)) {
          // a seat on someone's picnic mat
          const ms = parseMatSeat(msg.spot)!;
          const owner = this.joined().find(([, p]) => p.id === ms.owner)?.[1];
          if (!owner?.mat || apart(a, owner)) return this.send(ws, { t: 'deny', what: 'act', msg: '野餐墊已經收起來了' });
          const seat = matSeats(owner.mat)[ms.k], id = `mat:${ms.owner}:${ms.k}`;
          if (Math.hypot(a.x - seat.x, a.z - seat.z) > SPOT_REACH + 1) return this.send(ws, { t: 'deny', what: 'act', msg: '再走近一點喔' });
          if (this.joined(ws).some(([, p]) => p.spot === id)) return this.send(ws, { t: 'deny', what: 'act', msg: '有小雞坐了，換個位子吧' });
          a.a = 'sit'; a.spot = id; a.x = r2(seat.x); a.z = r2(seat.z); a.ry = r2(seat.ry);
        } else if (act === 'sit' && swanSpot(msg.spot)?.passenger) {
          // the seat beside whoever is steering a swan: wherever that boat is now (at its berth if
          // nobody's steering it), and you must be standing right beside it
          const { k } = swanSpot(msg.spot)!, id = `swan${k}p`;
          const pilot = this.joined(ws).find(([, p]) => p.spot === `swan${k}` && p.a === 'drive')?.[1];
          const boat = pilot ? { x: pilot.x, z: pilot.z, ry: pilot.ry } : SWAN_BERTHS[k];
          const seat = swanSeat(boat, true);
          if (Math.hypot(a.x - seat.x, a.z - seat.z) > SPOT_REACH + 1.5) return this.send(ws, { t: 'deny', what: 'act', msg: '再走近一點喔' });
          if (this.joined(ws).some(([, p]) => p.spot === id)) return this.send(ws, { t: 'deny', what: 'act', msg: '船上已經坐滿了' });
          a.a = 'sit'; a.spot = id; a.x = r2(seat.x); a.z = r2(seat.z); a.ry = r2(boat.ry);
        } else {
          const base = SPOT_BY_ID[String(msg.spot ?? '')];
          if (!base || base.kind !== act) return;
          // a scooter may have been parked somewhere else
          const moved = act === 'drive' ? (await this.scooters())[base.id] : undefined;
          const spot = moved ? { ...base, ...moved } : base;
          if (Math.hypot(a.x - spot.x, a.z - spot.z) > SPOT_REACH + 1) {
            return this.send(ws, { t: 'deny', what: 'act', msg: '再走近一點喔' });
          }
          const taken = new Set(this.joined(ws).map(([, p]) => p.spot));
          let seat: string | null = spot.id;
          if (spot.seats) {
            // board the free seat that is passing the entrance right now (the bottom gondola)
            seat = null;
            let best = Infinity;
            const now = Date.now() / 1000;
            const pool = spot.pool ?? spot.id;
            for (let i = 0; i < spot.seats; i++) {
              const id = `${pool}-${i}`;
              const p = ridePose(id, now);
              if (taken.has(id) || !p) continue;
              const score = Math.hypot(p.x - spot.x, p.z - spot.z) + Math.abs(p.y) * 2;
              if (score < best) { best = score; seat = id; }
            }
            if (!seat) return this.send(ws, { t: 'deny', what: 'act', msg: '客滿了，等下一輪喔' });
            if ((spot.pool || spot.near) && best > (spot.near ?? 9)) return this.send(ws, { t: 'deny', what: 'act', msg: spot.wait ?? '電車還沒到站喔，等一下' });
          } else if (taken.has(spot.id)) {
            return this.send(ws, { t: 'deny', what: 'act', msg: '有小雞在用了，等一下喔' });
          }
          a.a = act; a.spot = seat; a.x = spot.x; a.z = spot.z; a.ry = spot.ry;
          // sitting down at an instrument while a song plays: join in
          const song = BAND.some((b) => b.id === seat) ? this.bandSong(now) : null;
          if (song) this.send(ws, { t: 'rhs', ...song });
        }
        a.mtVs = undefined; // stepping into (or out of) the ring starts a fresh bout
        ws.serializeAttachment(a);
        // (what you got on, for the stats: scooter, bicycle and swan boat each counted on their own)
        const drove = a.a === 'drive' ? (a.spot?.startsWith('bike') ? 'bike' : a.spot?.startsWith('swan') ? 'swan' : a.spot?.startsWith('skate') ? 'skate' : a.spot?.startsWith('auto') ? 'car' : 'scooter') : '';
        if (a.a === 'ride' && a.spot?.startsWith('tram')) void this.questDone(a, 'tram');
        if (a.a === 'drive' && a.spot?.startsWith('swan')) void this.questDone(a, 'swan');
        if (drove === 'bike' || drove === 'scooter') void this.questDone(a, 'wheels');
        if (a.a !== 'idle') this.bump(a.a === 'ride' ? `ride:${(a.spot ?? '').split('-')[0]}` : drove ? `act:drive:${drove}` : `act:${a.a}`);
        this.broadcast({ t: 'a', id: a.id, a: a.a, spot: a.spot, x: a.x, z: a.z, ry: a.ry });
        return;
      }
      case 'item': {
        const item = msg.item === null ? null : String(msg.item);
        let counter = false; // (taken off the store's fridge or shelf: to pay at the counter)
        if (item !== null) {
          if (!ITEM_IDS.includes(item)) return;
          // you must be at a shop that sells it
          const at = SPOTS.find((sp) => sp.kind === 'shop' && SHOPS[sp.id]?.items.includes(item) && Math.hypot(a.x - sp.x, a.z - sp.z) <= SPOT_REACH + 1);
          // or from the basket, while near a picnic mat
          const basket = SHOPS.picnic.items.includes(item) && this.joined().some(([, p]) => p.mat && Math.hypot(a.x - p.mat.x, a.z - p.mat.z) < 3.8);
          // (or at home: a drink from the fridge, a book from the shelf)
          const home = !!a.hm && roomAt(a.x, a.z)?.id === 'home' && HOME_ITEMS.includes(item);
          if (!at && !basket && !home) return this.send(ws, { t: 'deny', what: 'item', msg: '要到店裡才能買喔' });
          // what it costs: a night-market prize comes with the go you paid for; the store's fridge and
          // shelf are paid at the counter; anything else bought is paid for now, from 零用錢
          let price = 0;
          if (at && !basket && !home && !LENT.includes(item)) {
            if (GAME_FEE[at.id]) {
              if (!a.prize || a.prize.b !== at.id || now - a.prize.at > 5 * 60_000) return this.send(ws, { t: 'deny', what: 'item', msg: '要先付錢玩一次喔' });
              a.prize = undefined;
            } else if (PAY_AT_COUNTER.includes(at.id)) counter = true;
            else price = ITEM_PRICE[item] ?? 0;
            if (at.id === 'breakfast' && eventOn('breakfast', twMinute(now))) price = Math.round(price * 0.8); // (早餐時段: 8 折)
          }
          if (price) {
            if (now - (a.lastBuy ?? 0) < 600) return this.send(ws, { t: 'deny', what: 'item', msg: '慢慢來，一樣一樣買喔' });
            a.lastBuy = now; ws.serializeAttachment(a);
            const market = this.env.MARKET.get(this.env.MARKET.idFromName('market'));
            const r = a.qKey ? await market.spend(a.qKey, a.name, !!a.uid, price).catch((): { error: string } => ({ error: '付款沒有成功，再試一次' })) : { error: '付款沒有成功，再試一次' };
            if ('error' in r) return this.send(ws, { t: 'deny', what: 'item', msg: String(r.error) });
            this.send(ws, { t: 'life', life: r.life });
          }
        }
        a.unpaid = counter ? item! : undefined;
        a.item = item;
        ws.serializeAttachment(a);
        if (item) this.bump(`item:${item}`);
        if (item && ITEMS[item]?.kind !== 'keep' && !(a.hm && roomAt(a.x, a.z)?.id === 'home')) void this.questDone(a, 'snack'); // (bought, not from your own fridge)
        this.broadcast({ t: 'i', id: a.id, item });
        return;
      }
      case 'give': {
        // hand what you're holding to someone right next to you (not borrowed things)
        if (!a.item || now - (a.lastGive ?? 0) < 2000) return;
        if (a.item === 'parcel') return this.send(ws, { t: 'deny', what: 'give', msg: '跑腿的包裹要親手送到收件人那裡喔' });
        if (a.unpaid && a.unpaid === a.item) return this.send(ws, { t: 'deny', what: 'give', msg: '要先結帳才能送人喔 🛒' });
        if (['book', 'racket', 'paddle', 'paper'].includes(a.item)) return this.send(ws, { t: 'deny', what: 'give', msg: '借來的東西要還回去，不能送人喔' });
        const to = this.joined(ws).find(([, p]) => p.id === String(msg.to));
        if (!to) return;
        const [tws, tp] = to;
        if (apart(a, tp)) return;
        if (Math.hypot(tp.x - a.x, tp.z - a.z) > 3.5) return this.send(ws, { t: 'deny', what: 'give', msg: '再走近一點才能送喔' });
        if (tp.item) return this.send(ws, { t: 'deny', what: 'give', msg: `${tp.name}手上已經有東西了` });
        const item = a.item;
        a.lastGive = now; a.item = null; tp.item = item;
        ws.serializeAttachment(a); tws.serializeAttachment(tp);
        this.bump('gift');
        this.broadcast({ t: 'i', id: a.id, item: null });
        this.broadcast({ t: 'i', id: tp.id, item });
        this.broadcast({ t: 'gift', from: a.id, to: tp.id, item });
        return;
      }
      case 'mt': {
        // 泰拳, player against player: red corner vs blue corner. Nothing runs between messages;
        // each strike is checked (cooldown, both in the ring) and settled right here.
        const m = String(msg.m);
        if (!['jab', 'knee', 'kick', 'block', 'unblock'].includes(m)) return;
        if (a.spot !== 'ringmt' && a.spot !== 'ringmt2') return;
        const other = a.spot === 'ringmt' ? 'ringmt2' : 'ringmt';
        const pair = this.joined(ws).find(([, p]) => p.spot === other);
        if (!pair) return;
        const [ows, o] = pair;
        if (apart(a, o)) return;
        const fresh = a.mtVs !== o.id || o.mtVs !== a.id;
        // a new bout: a new opponent, or a few seconds after a knockout
        if (fresh || ((a.mtHp ?? 0) <= 0 || (o.mtHp ?? 0) <= 0) && now - (a.mtKo ?? 0) > 3000) {
          if (m === 'block' || m === 'unblock') { if (!fresh) return; }
          a.mtVs = o.id; o.mtVs = a.id; a.mtHp = 100; o.mtHp = 100; a.mtBlock = 0; o.mtBlock = 0; a.mtKo = 0; o.mtKo = 0;
        }
        if ((a.mtHp ?? 0) <= 0 || (o.mtHp ?? 0) <= 0) return;
        if (m === 'block' || m === 'unblock') {
          if (now - (a.mtBlockMsg ?? 0) < 250) return;
          a.mtBlockMsg = now; a.mtBlock = m === 'block' ? now : 0;
          ws.serializeAttachment(a); ows.serializeAttachment(o);
          this.broadcast({ t: 'mt', id: a.id, to: o.id, m });
          return;
        }
        const [cd, base] = ({ jab: [350, 6], knee: [600, 11], kick: [850, 16] } as Record<string, [number, number]>)[m];
        if (now < (a.mtCd ?? 0)) return;
        a.mtCd = now + cd - 80; a.mtBlock = 0; // a little slack for network jitter
        if (Math.hypot(a.x - o.x, a.z - o.z) > 3.1) { // too far apart: the blow swings through air
          ws.serializeAttachment(a);
          this.broadcast({ t: 'mt', id: a.id, to: o.id, m, miss: true });
          return;
        }
        const blocked = !!o.mtBlock && now - o.mtBlock < 4000; // a guard can't be held up forever
        const dmg = blocked ? Math.max(1, Math.round(base * 0.15)) : Math.round(base * (0.9 + Math.random() * 0.2));
        o.mtHp = Math.max(0, (o.mtHp ?? 100) - dmg);
        const ko = o.mtHp <= 0;
        if (ko) { a.mtKo = now; o.mtKo = now; this.bump('muay:ko'); }
        ws.serializeAttachment(a); ows.serializeAttachment(o);
        this.broadcast({ t: 'mt', id: a.id, to: o.id, m, dmg, blocked, hp: [a.mtHp ?? 100, o.mtHp], ko });
        return;
      }
      case 'rh': {
        // the band rhythm game: one small message a bar (2.4 s) from someone on the stage, passed on
        // so the others hear the notes really hit. Nothing is kept or scored here.
        const bar = Number(msg.bar), m = Number(msg.m);
        if (!Number.isInteger(bar) || !Number.isInteger(m) || m < 0 || m > 255) return;
        if (!a.spot || !BAND.some((b) => b.id === a.spot) || (a.a !== 'play' && a.a !== 'drum')) return;
        if (now - (a.lastRh ?? 0) < 1500) return;
        a.lastRh = now;
        ws.serializeAttachment(a);
        this.broadcast({ t: 'rh', id: a.id, bar, m });
        return;
      }
      case 'rhs': {
        // someone on stage picks a song: it starts for everyone after a count-in. Kept only in the
        // starter's own connection (no database); one song at a time per island.
        const song = SONG_BY_ID[String(msg.song)];
        if (!song || !a.spot || !BAND.some((b) => b.id === a.spot) || (a.a !== 'play' && a.a !== 'drum')) return;
        const running = this.bandSong(now);
        if (running) return this.send(ws, { t: 'rhs', ...running });
        if (now - (a.lastRhs ?? 0) < 5000) return;
        const start = now + COUNT_IN * 1000;
        a.lastRhs = now; a.band = { song: song.id, start, end: start + songLength(song) * 1000 };
        ws.serializeAttachment(a);
        this.bump(`song:${song.id}`);
        this.broadcast({ t: 'rhs', song: song.id, start, by: a.id });
        return;
      }
      case 'block':
      case 'unblock':
      case 'blocks': {
        // blocking: kept with your code in the accounts store; both of you vanish for each other at once
        const accounts = this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts'));
        if (!a.pk) return;
        if (msg.t === 'blocks') return this.send(ws, { t: 'blocks', list: await accounts.blockList(a.pk).catch(() => []) });
        if (now - (a.lastBlk ?? 0) < 1500) return;
        a.lastBlk = now;
        let other: [WebSocket, Att] | undefined, list;
        if (msg.t === 'block') {
          other = this.joined(ws).find(([, p]) => p.id === String(msg.id));
          if (!other?.[1].pk) return;
          list = await accounts.setBlock(a.pk, a.name, other[1].pk, other[1].name, true);
          // blocking a friend ends the friendship (and the conversation)
          await accounts.unfriend(a.pk, other[1].pk).catch(() => {});
          // blocking the one you're married to ends the marriage (nobody is kept in one)
          if (a.sp?.pk === other[1].pk && (await accounts.divorce(a.pk, other[1].pk).catch(() => false))) {
            const [ows, o] = other; a.sp = null; o.sp = null; ows.serializeAttachment(o);
            this.broadcast({ t: 'wed', a: a.id, b: o.id, an: a.name, bn: o.name, op: 'divorce', since: now });
          }
        } else {
          const k = String(msg.k ?? '').slice(0, 12);
          list = await accounts.setBlock(a.pk, a.name, k, '', false);
          other = this.joined(ws).find(([, p]) => p.pk === k);
        }
        a.bk = list.map((b) => b.k); ws.serializeAttachment(a);
        this.bump(msg.t === 'block' ? 'block' : 'unblock');
        if (other) {
          const [ows, o] = other;
          if (msg.t === 'block') { this.send(ws, { t: 'leave', id: o.id }); this.send(ows, { t: 'leave', id: a.id }); }
          else if (!apart(a, o)) { this.send(ws, { t: 'join', p: pub(o) }); this.send(ows, { t: 'join', p: pub(a) }); }
        }
        this.send(ws, { t: 'blocks', list });
        return;
      }
      case 'rhx': {
        // ending the song early: the one who picked it can, any time; once they've left the stage,
        // anyone still playing there can
        if (!a.spot || !BAND.some((b) => b.id === a.spot) || (a.a !== 'play' && a.a !== 'drum') || now - (a.lastRhs ?? 0) < 2000) return;
        const owner = this.joined().find(([, p]) => p.band && p.band.end > now);
        if (!owner) return;
        const [ows, op] = owner;
        if (op.id !== a.id && op.spot && BAND.some((b) => b.id === op.spot)) return this.send(ws, { t: 'err', code: 'notyours', msg: '這首是別人選的，要等他結束或離開舞台喔 🎵' });
        // (when it's your own song, op is another copy of your attachment: clear it on yours too)
        op.band = undefined; if (ows !== ws) ows.serializeAttachment(op);
        a.band = op.id === a.id ? undefined : a.band; a.lastRhs = now; ws.serializeAttachment(a);
        this.broadcast({ t: 'rhx', by: a.id });
        return;
      }
      case 'rhr': {
        // the end of a song: your score, rank and best combo, shown to the others on stage
        const score = Number(msg.score), combo = Number(msg.combo), rank = String(msg.rank);
        if (!Number.isInteger(score) || score < 0 || score > 5_000_000 || !Number.isInteger(combo) || combo < 0 || combo > 2000 || !/^[SABCD]$/.test(rank)) return;
        if (!a.spot || !BAND.some((b) => b.id === a.spot) || now - (a.lastRhr ?? 0) < 15000) return;
        a.lastRhr = now; ws.serializeAttachment(a);
        this.broadcast({ t: 'rhr', id: a.id, part: a.spot, score, combo, rank });
        return;
      }
      case 'mgr': {
        // a mini-game round's score, shown to the players near you; nothing is kept
        const game = String(msg.game), score = Number(msg.score), rank = String(msg.rank);
        if (!(MINIGAMES as readonly string[]).includes(game) || !Number.isInteger(score) || score < 0 || score > 100_000 || !/^[SABCD]$/.test(rank)) return;
        if (now - (a.lastMgr ?? 0) < 8000) return;
        a.lastMgr = now; ws.serializeAttachment(a);
        this.bump(`mg:${game}`); void this.questDone(a, 'game');
        this.broadcast({ t: 'mgr', id: a.id, game, score, rank }, ws);
        return;
      }
      case 'look': {
        // a new look from the wardrobe: only at home, and not more than every couple of seconds
        if (!a.hm || roomAt(a.x, a.z)?.id !== 'home' || now - (a.lastLook ?? 0) < 1500) return;
        if (!isSpecies(msg.species) || !isStyle(msg.style)) return;
        a.species = msg.species; a.style = msg.style; a.color = colorFor(a.species, String(msg.color));
        a.acc = (ACCESSORIES as readonly string[]).includes(msg.acc) ? (msg.acc as Accessory) : 'none';
        a.lastLook = now; ws.serializeAttachment(a); this.bump('look');
        this.broadcast({ t: 'look', id: a.id, species: a.species, style: a.style, color: a.color, acc: a.acc }, ws);
        return;
      }
      case 'npcGive': {
        // what you're holding, to a resident who asked for it today: right beside where it lives,
        // paid for (not off the store's shelf still), once a day; the Market checks the rest
        const id = String(msg.id) as keyof typeof NPC_HOMES, home = NPC_HOMES[id];
        if (!home || !a.item || a.unpaid === a.item || !a.qKey || now - (a.lastBuy ?? 0) < 600) return;
        if (Math.hypot(a.x - home.x, a.z - home.z) > home.roam + 4) return this.send(ws, { t: 'deny', what: 'give', msg: `再走近${home.name}一點喔` });
        a.lastBuy = now; ws.serializeAttachment(a);
        const market = this.env.MARKET.get(this.env.MARKET.idFromName('market'));
        const r = await market.npcPay(a.qKey, a.name, !!a.uid, id, a.item).catch(() => null);
        if (!r) return this.send(ws, { t: 'deny', what: 'give', msg: `${home.name}今天不需要這個喔` });
        const cur = this.att(ws); cur.item = null; ws.serializeAttachment(cur);
        this.broadcast({ t: 'i', id: a.id, item: null });
        this.bump(`npc:${id}`);
        return this.send(ws, { t: 'npcThanks', id, pay: r.pay, life: r.life, friend: r.friend, npc: r.npc });
      }
      case 'pay': {
        // at the store's counter for what you picked up; or a go at a night-market game
        const k = String(msg.k), no = (m: string) => this.send(ws, { t: 'deny', what: 'pay', msg: m });
        if (now - (a.lastBuy ?? 0) < 600 || !a.qKey) return;
        const near = (id: string) => { const sp = SPOT_BY_ID[id]; return !!sp && Math.hypot(a.x - sp.x, a.z - sp.z) <= SPOT_REACH + 1; };
        let price = 0;
        if (k === 'store') { if (!a.unpaid || a.unpaid !== a.item) return no('手上沒有要結帳的東西'); if (!near('store')) return no('到櫃台才能結帳喔'); price = ITEM_PRICE[a.unpaid] ?? 0; }
        else if (GAME_FEE[k]) { if (!near(k)) return no('走近攤位一點喔'); price = GAME_FEE[k]; }
        else return;
        a.lastBuy = now; ws.serializeAttachment(a);
        const market = this.env.MARKET.get(this.env.MARKET.idFromName('market'));
        const r = price ? await market.spend(a.qKey, a.name, !!a.uid, price).catch((): { error: string } => ({ error: '付款沒有成功，再試一次' })) : { life: 0 };
        if ('error' in r) return no(String(r.error));
        // (written onto the player as they are now)
        const cur = this.att(ws);
        if (k === 'store') cur.unpaid = undefined; else cur.prize = { b: k, at: now };
        ws.serializeAttachment(cur);
        this.bump(`pay:${k}`);
        return this.send(ws, { t: 'paid', k, life: r.life });
      }
      case 'emote': {
        const e = String(msg.e);
        if (!EMOTE_IDS.includes(e) || now - a.lastEmote < 700) return;
        if ((e === 'sip' || e === 'swing') && (!a.item || a.unpaid === a.item)) return; // (not before it's paid for)
        if ((e === 'shoot' || e === 'swish') && !a.spot?.startsWith('hoop')) return;
        if (e === 'catch' && a.a !== 'fish') return;
        if (e === 'ollie' && !(a.a === 'drive' && a.spot?.startsWith('skate'))) return; // only on a skateboard
        if (e === 'horn' && !(a.a === 'drive' && a.spot?.startsWith('auto'))) return; // only at the wheel of a town car
        a.lastEmote = now;
        ws.serializeAttachment(a);
        this.bump('emote');
        // a catch says what came up (one of the fish book's ids), so everyone sees it hugged
        if (e === 'catch') void this.questDone(a, 'fish');
        const k = e === 'catch' && typeof msg.k === 'string' && /^[a-z]{2,12}$/.test(msg.k) ? msg.k : undefined;
        this.broadcast({ t: 'e', id: a.id, e, ...(k ? { k } : {}) });
        return;
      }
      case 'chat':
      case 'quick': {
        if (a.mutedUntil > now) {
          this.bump('chat:muted');
          const min = Math.ceil((a.mutedUntil - now) / 60000);
          return this.send(ws, { t: 'sys', text: `你被暫時禁言，${min} 分鐘後才能說話` });
        }
        if (now - a.lastChat < 1200) { this.bump('chat:fast'); return this.send(ws, { t: 'sys', text: '說慢一點喔' }); }
        const text = msg.t === 'quick' ? QUICK_PHRASES[msg.q | 0] : cleanChat(String(msg.text ?? ''));
        if (!text) { if (msg.t === 'chat') this.bump('chat:filtered'); return; }
        a.lastChat = now;
        this.bump(msg.t === 'quick' ? 'quick' : 'chat');
        a.chats = [...a.chats, text].slice(-5);
        ws.serializeAttachment(a);
        this.broadcast({ t: 'c', id: a.id, text });
        return;
      }
      case 'vb': {
        if (now - (a.lastVb ?? 0) < 250) return;
        a.lastVb = now; ws.serializeAttachment(a);
        if (msg.k === 'join') this.bump(`court:${String(msg.c ?? 'volley').slice(0, 12)}`);
        return this.volley(ws, a, msg.k, String(msg.c ?? 'volley'), 'side' in msg ? msg.side : -1);
      }
      case 'wear': {
        // put swimwear on at the swim shop; take it off anywhere
        if (now - (a.lastWear ?? 0) < 800) return;
        a.lastWear = now;
        const w = msg.wear === null ? null : msg.wear;
        if (w !== null) {
          if (!isSwimwear(w)) return;
          const near = [SPOT_BY_ID.swimshop, SPOT_BY_ID.diveshop, SPOT_BY_ID.wfswim].some((s) => Math.hypot(a.x - s.x, a.z - s.z) <= SPOT_REACH + 1);
          if (!near) { ws.serializeAttachment(a); return this.send(ws, { t: 'deny', what: 'mat', msg: '要到泳衣店、潛水店或水上樂園的海灘泳衣店才能換泳衣喔' }); }
        }
        a.wear = w;
        if (w) this.bump('wear');
        ws.serializeAttachment(a);
        this.broadcast({ t: 'w', id: a.id, wear: w });
        return;
      }
      case 'mat': {
        if (now - (a.lastMat ?? 0) < 2500) return this.send(ws, { t: 'deny', what: 'mat', msg: '慢慢來，等一下再試' });
        a.lastMat = now;
        if (!msg.on) {
          if (!a.mat) { ws.serializeAttachment(a); return; }
          a.mat = null;
          ws.serializeAttachment(a);
          this.foldMat(a.id);
          return;
        }
        if (a.mat) { ws.serializeAttachment(a); return this.send(ws, { t: 'deny', what: 'mat', msg: '你已經有一張野餐墊了' }); }
        if (a.a !== 'idle') { ws.serializeAttachment(a); return; }
        // spread it just in front of you
        const x = r2(a.x + Math.sin(a.ry) * MAT.ahead), z = r2(a.z + Math.cos(a.ry) * MAT.ahead);
        const others = this.joined(ws).flatMap(([, p]) => (p.mat ? [p.mat] : []));
        const why = matProblem(x, z, others);
        if (why) { ws.serializeAttachment(a); return this.send(ws, { t: 'deny', what: 'mat', msg: why }); }
        const c = Math.abs((msg.c ?? 0) | 0) % MAT.colors.length;
        a.mat = { x, z, ry: r2(a.ry), c };
        this.bump('mat');
        ws.serializeAttachment(a);
        this.broadcast({ t: 'mat', id: a.id, mat: a.mat });
        return;
      }
      case 'wed': case 'wedAns': {
        // 戶政事務所: marriage and divorce are registered at the counter, the two of you there
        // together, both saying yes; asked by one, answered by the other
        const ctr = SPOT_BY_ID.household; if (!ctr) return;
        const atCounter = (p: Att) => Math.hypot(p.x - ctr.x, p.z - ctr.z) < 3.2;
        if (now - (a.lastWed ?? 0) < 1500) return;
        a.lastWed = now;
        const accounts = this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts'));
        if (msg.t === 'wed') {
          const op = msg.op === 'divorce' ? 'divorce' : 'marry';
          const to = this.joined(ws).find(([, p]) => p.id === String(msg.to));
          if (!to || apart(a, to[1]) || !a.pk || !to[1].pk) { ws.serializeAttachment(a); return; }
          const [tws, tp] = to;
          const no = (m: string) => { ws.serializeAttachment(a); this.send(ws, { t: 'deny', what: 'wed', msg: m }); };
          if (!atCounter(a) || !atCounter(tp)) return no('要兩個人一起站到 2 號櫃台前才能登記喔');
          if (op === 'marry' && a.sp) return no('你已經結婚了喔');
          if (op === 'marry' && tp.sp) return no(`${tp.name}已經結婚了`);
          if (op === 'divorce' && a.sp?.pk !== tp.pk) return no(`你和${tp.name}不是夫妻喔`);
          a.wedAsk = { to: tp.id, op, at: now }; ws.serializeAttachment(a);
          this.send(tws, { t: 'wedAsk', from: a.id, name: a.name, op });
          return;
        }
        // the answer: from the one who was asked, while the asking is fresh and they're both still there
        const from = this.joined(ws).find(([, p]) => p.id === String(msg.from) && p.wedAsk?.to === a.id && now - p.wedAsk.at < 90_000);
        ws.serializeAttachment(a);
        if (!from) return;
        const [fws, fp] = from, op = fp.wedAsk!.op;
        fp.wedAsk = null; fws.serializeAttachment(fp);
        if (!msg.yes) return this.send(fws, { t: 'wedNo', name: a.name, op });
        if (!atCounter(a) || !atCounter(fp) || !a.pk || !fp.pk) return this.send(ws, { t: 'deny', what: 'wed', msg: '要兩個人都在櫃台前才能登記喔' });
        if (op === 'marry') {
          const since = await accounts.marry({ pk: fp.pk, name: fp.name }, { pk: a.pk, name: a.name }).catch(() => null);
          if (!since) return this.send(ws, { t: 'deny', what: 'wed', msg: '登記沒有成功：可能其中一位已經結婚了' });
          fp.sp = { pk: a.pk, name: a.name }; a.sp = { pk: fp.pk, name: fp.name };
          fws.serializeAttachment(fp); ws.serializeAttachment(a);
          this.bump('marry');
          this.broadcast({ t: 'wed', a: fp.id, b: a.id, an: fp.name, bn: a.name, op, since });
          return;
        }
        if (!(await accounts.divorce(fp.pk, a.pk).catch(() => false))) return this.send(ws, { t: 'deny', what: 'wed', msg: '登記沒有成功，再試一次' });
        fp.sp = null; a.sp = null; fws.serializeAttachment(fp); ws.serializeAttachment(a);
        this.bump('divorce');
        this.broadcast({ t: 'wed', a: fp.id, b: a.id, an: fp.name, bn: a.name, op, since: now });
        return;
      }
      case 'fr': case 'frAns': case 'frDel': case 'frList': {
        // friends: asked face to face on the same island, both saying yes
        if (!a.pk) return;
        // the list has its own (quicker) pace, so opening it doesn't hold up asking someone
        if (msg.t === 'frList') { if (now - (a.lastFrL ?? 0) < 800) return; a.lastFrL = now; }
        else { if (now - (a.lastFr ?? 0) < 1500) return this.send(ws, { t: 'deny', what: 'fr', msg: '慢一點喔，等一下再試' }); a.lastFr = now; }
        const accounts = this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts'));
        if (msg.t === 'frList') {
          ws.serializeAttachment(a);
          const fr = await accounts.friends(a.pk).catch(() => []);
          const [on, un, groups] = await Promise.all([accounts.presence(fr.map((f) => f.k)).catch(() => ({} as Record<string, string>)), accounts.unread(a.pk).catch(() => ({} as Record<string, number>)), accounts.groupList(a.pk).catch(() => [])]);
          return this.send(ws, { t: 'frList', list: fr.map((f) => ({ k: f.k, n: f.n, on: on[f.k] ?? null, un: un[f.k] ?? 0 })), groups });
        }
        if (msg.t === 'frDel') {
          ws.serializeAttachment(a);
          await accounts.unfriend(a.pk, String(msg.k).slice(0, 12)).catch(() => {});
          return this.send(ws, { t: 'frList', list: (await accounts.friends(a.pk).catch(() => [])).map((f) => ({ k: f.k, n: f.n, on: null, un: 0 })) });
        }
        if (msg.t === 'fr') {
          const to = this.joined(ws).find(([, p]) => p.id === String(msg.to));
          ws.serializeAttachment(a);
          if (!to || apart(a, to[1]) || !to[1].pk || to[1].pk === a.pk) return;
          if (to[1].bk?.includes(a.pk) || a.bk?.includes(to[1].pk)) return this.send(ws, { t: 'deny', what: 'fr', msg: '沒辦法加這位好友' });
          if ((await accounts.friends(a.pk).catch(() => [])).some((f) => f.k === to[1].pk)) return this.send(ws, { t: 'deny', what: 'fr', msg: `你和${to[1].name}已經是好友了` });
          a.frAsk = { to: to[1].id, at: now }; ws.serializeAttachment(a);
          this.bump('fr:ask');
          return this.send(to[0], { t: 'frAsk', from: a.id, name: a.name });
        }
        const from = this.joined(ws).find(([, p]) => p.id === String(msg.from) && p.frAsk?.to === a.id && now - p.frAsk.at < 120_000);
        ws.serializeAttachment(a);
        if (!from) return;
        const [fws, fp] = from;
        fp.frAsk = null; fws.serializeAttachment(fp);
        if (!msg.yes) return this.send(fws, { t: 'frNo', name: a.name });
        if (!fp.pk || !(await accounts.befriend({ pk: fp.pk, name: fp.name }, { pk: a.pk, name: a.name }).catch(() => false))) {
          return this.send(ws, { t: 'deny', what: 'fr', msg: '加好友沒有成功：可能好友已經太多了（最多 100 位）' });
        }
        for (const [w, p] of [[ws, a], [fws, fp]] as const) {
          if (!p.hasFr) { p.hasFr = true; w.serializeAttachment(p); await accounts.setPres(p.pk!, p.island, p.id).catch(() => {}); }
        }
        this.bump('fr:new');
        this.send(ws, { t: 'frNew', k: fp.pk, n: fp.name });
        this.send(fws, { t: 'frNew', k: a.pk, n: a.name });
        return;
      }
      case 'dm': case 'dmLoad': {
        // private messages, friends only: filtered like chat, a few a minute, a day's worth capped by the store
        if (!a.pk) return;
        const k = String(msg.k ?? '').slice(0, 12);
        const accounts = this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts'));
        if (msg.t === 'dmLoad') {
          if (now - (a.lastDm ?? 0) < 500) return;
          a.lastDm = now; ws.serializeAttachment(a);
          const list = await accounts.dmHistory(a.pk, k).catch(() => []);
          return this.send(ws, { t: 'dmHist', k, list: list.map((d) => ({ me: d.f === a.pk, text: d.t, at: d.at })) });
        }
        if (a.mutedUntil > now) return this.send(ws, { t: 'deny', what: 'dm', msg: '你被暫時禁言，等一下才能傳訊息' });
        if (now - (a.dmWin ?? 0) > 60_000) { a.dmWin = now; a.dmN = 0; }
        if (now - (a.lastDm ?? 0) < 1000 || (a.dmN = (a.dmN ?? 0) + 1) > 15) { ws.serializeAttachment(a); return this.send(ws, { t: 'deny', what: 'dm', msg: '傳慢一點喔' }); }
        a.lastDm = now; ws.serializeAttachment(a);
        const text = cleanChat(String(msg.text ?? '')).slice(0, 200);
        if (!text) return;
        const r = await accounts.dmSend({ pk: a.pk, name: a.name }, k, text).catch((): { error: string } => ({ error: '傳送失敗，再試一次' }));
        if ('error' in r) return this.send(ws, { t: 'deny', what: 'dm', msg: r.error });
        this.bump('dm');
        this.send(ws, { t: 'dm', k, me: true, text, at: r.at });
        // to them: here if they're here, else on the island they're on
        await this.fanout(a.island, [k], { t: 'dm', k: a.pk, me: false, text, at: r.at, n: a.name }, a.pk);
        return;
      }
      case 'gpNew': case 'gpAdd': case 'gpLeave': case 'gpName': case 'gm': case 'gmLoad': {
        // group chats among friends: kept in the accounts store, sent to each member wherever they are
        if (!a.pk) return;
        const accounts = this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts'));
        const g = String(msg.t === 'gpNew' ? '' : msg.g ?? '').slice(0, 16);
        const no = (m: string) => this.send(ws, { t: 'deny', what: 'gp', msg: m });
        const hist = async () => {
          const h = await accounts.groupHistory(a.pk!, g).catch(() => null);
          if (!h) return;
          const bk = a.bk ?? [];
          this.send(ws, { t: 'gmHist', g, n: h.gr.n, owner: h.gr.o === a.pk, mine: a.pk!, members: h.gr.m, list: h.conv.filter((d) => !bk.includes(d.f)).map((d) => ({ k: d.f, n: d.n, me: d.f === a.pk, text: d.t, at: d.at })) });
        };
        if (msg.t === 'gmLoad') {
          if (now - (a.lastDm ?? 0) < 500) return;
          a.lastDm = now; ws.serializeAttachment(a);
          return hist();
        }
        if (msg.t === 'gm') {
          if (a.mutedUntil > now) return no('你被暫時禁言，等一下才能傳訊息');
          if (now - (a.dmWin ?? 0) > 60_000) { a.dmWin = now; a.dmN = 0; }
          if (now - (a.lastDm ?? 0) < 1000 || (a.dmN = (a.dmN ?? 0) + 1) > 15) { ws.serializeAttachment(a); return no('傳慢一點喔'); }
          a.lastDm = now; ws.serializeAttachment(a);
          const text = cleanChat(String(msg.text ?? '')).slice(0, 200);
          if (!text) return;
          const r = await accounts.groupSend({ pk: a.pk, name: a.name }, g, text).catch((): { error: string } => ({ error: '傳送失敗，再試一次' }));
          if ('error' in r) return no(r.error);
          this.bump('gm');
          const m: ServerMsg = { t: 'gm', g, gn: r.g.n, k: a.pk, n: a.name, me: false, text, at: r.at };
          this.send(ws, { ...m, me: true });
          await this.fanout(a.island, r.g.m.map((x) => x.k).filter((k) => k !== a.pk), m, a.pk);
          return;
        }
        // making and changing groups: slower
        if (now - (a.lastGp ?? 0) < 1500) return no('慢一點喔，等一下再試');
        a.lastGp = now; ws.serializeAttachment(a);
        const name = (s: unknown) => cleanChat(String(s ?? '')).replace(/\s+/g, ' ').trim().slice(0, 16);
        if (msg.t === 'gpNew') {
          const n = name(msg.name) || `${a.name}的群組`;
          const ks = Array.isArray(msg.ks) ? msg.ks.slice(0, 30).map((k) => String(k).slice(0, 12)) : [];
          const r = await accounts.groupNew({ pk: a.pk, name: a.name }, n, ks).catch((): { error: string } => ({ error: '建立失敗，再試一次' }));
          if ('error' in r) return no(r.error);
          this.bump('gp:new');
          await this.fanout(a.island, r.g.m.map((x) => x.k), { t: 'gpUp', g: r.g.id, n: r.g.n, msg: `${a.name} 建立了群組「${r.g.n}」` });
          return;
        }
        if (msg.t === 'gpName') {
          const n = name(msg.name); if (!n) return;
          const gr = await accounts.groupRename(a.pk, g, n).catch(() => null);
          if (!gr) return no('改名沒有成功');
          await this.fanout(a.island, gr.m.map((x) => x.k), { t: 'gpUp', g, n, msg: `${a.name} 把群組改名為「${n}」` });
          return;
        }
        if (msg.t === 'gpAdd') {
          const r = await accounts.groupAdd(a.pk, g, String(msg.k ?? '').slice(0, 12)).catch((): { error: string } => ({ error: '加入失敗，再試一次' }));
          if ('error' in r) return no(r.error);
          await this.fanout(a.island, r.g.m.map((x) => x.k), { t: 'gpUp', g, n: r.g.n, msg: `${a.name} 邀請 ${r.n} 加入「${r.g.n}」` });
          return;
        }
        const k = msg.k ? String(msg.k).slice(0, 12) : a.pk;
        const r = await accounts.groupLeave(a.pk, g, k).catch((): { error: string } => ({ error: '沒有成功，再試一次' }));
        if ('error' in r) return no(r.error);
        await this.fanout(a.island, [k], { t: 'gpUp', g, n: r.g?.n ?? '', msg: k === a.pk ? '你離開了群組' : `你被移出了群組「${r.g?.n ?? ''}」`, gone: true });
        if (r.g) await this.fanout(a.island, r.g.m.map((x) => x.k), { t: 'gpUp', g, n: r.g.n, msg: k === a.pk ? `${r.n} 離開了「${r.g.n}」` : `${r.n} 被移出了「${r.g.n}」` });
        return;
      }
      case 'homeIn': case 'knock': case 'knockAns': case 'homeSave': case 'homeBuy': case 'homeOpen': {
        if (!a.pk) return;
        const accounts = this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts'));
        const no = (m: string) => { ws.serializeAttachment(a); this.send(ws, { t: 'deny', what: 'home', msg: m }); };
        if (now - (a.lastHome ?? 0) < (msg.t === 'homeSave' ? 1500 : 700)) return no('慢一點喔');
        a.lastHome = now;
        const isFriend = async (k: string) => (await accounts.friends(a.pk!).catch(() => [])).some((f) => f.k === k);
        const here = (k: string) => this.joined(ws).find(([, p]) => p.pk === k);
        const enter = async (k: string, n: string, mine: boolean) => {
          const h = mine ? await accounts.homeMine(a.pk!).catch(() => null) : await accounts.homeOf(k).catch(() => null);
          if (!h) return no(mine ? '進不了家門，再試一次' : `${n}還沒有入住喔`);
          a.hm = (await hashId(`home:${k}`)).slice(0, 10); a.hmK = k; ws.serializeAttachment(a);
          this.bump(mine ? 'home:in' : 'home:visit');
          this.send(ws, { t: 'home', k: mine ? '' : k, n, mine, hm: a.hm, f: h.f, ...(mine ? { own: h.own, open: h.open } : {}) });
          this.broadcast({ t: 'hm', id: a.id, hm: a.hm }, ws);
        };
        if (msg.t === 'homeIn') {
          if (!msg.k) { if (!a.uid) return no('登入之後才有自己的家喔'); return enter(a.pk, a.name, true); }
          const k = String(msg.k).slice(0, 12);
          if (!(await isFriend(k))) return no('只能拜訪好友的家喔');
          const host = here(k), granted = host && now - (host[1].grants?.[a.pk] ?? 0) < 120_000;
          const h = await accounts.homeOf(k).catch(() => null);
          if (!granted && !h?.open) return no('要等主人開門才能進去喔');
          return enter(k, host?.[1].name ?? String(msg.n ?? '好友'), false);
        }
        if (msg.t === 'knock') {
          const k = String(msg.k ?? '').slice(0, 12);
          if (now - (a.lastKnock ?? 0) < 8000) return no('剛剛才敲過門，等一下主人吧');
          a.lastKnock = now; ws.serializeAttachment(a);
          if (!(await isFriend(k))) return no('只能拜訪好友的家喔');
          const h = await accounts.homeOf(k).catch(() => null), host = here(k);
          if (!h) return no('這位好友還沒有入住喔');
          if (h.open) return this.send(ws, { t: 'knockOk', k, n: host?.[1].name ?? '' });
          if (!host) return no('主人不在這座島上，要等他開門才能進去喔（他可以在家裡設定「好友可以直接進來」）');
          this.bump('home:knock');
          this.send(host[0], { t: 'knock', k: a.pk, n: a.name });
          return this.send(ws, { t: 'sys', text: `叩叩叩…等 ${host[1].name} 來開門` });
        }
        if (msg.t === 'knockAns') {
          const k = String(msg.k ?? '').slice(0, 12), v = here(k);
          ws.serializeAttachment(a);
          if (!v) return;
          if (!msg.yes) return this.send(v[0], { t: 'knockNo', n: a.name });
          a.grants = Object.fromEntries([...Object.entries(a.grants ?? {}).filter(([, at]) => now - at < 120_000), [k, now]].slice(-10));
          ws.serializeAttachment(a);
          return this.send(v[0], { t: 'knockOk', k: a.pk, n: a.name });
        }
        // your own home: arranging it, buying for it, whether friends come straight in
        if (!a.uid) return no('登入之後才有自己的家喔');
        if (msg.t === 'homeOpen') { const h = await accounts.homeOpen(a.pk!, !!msg.open); ws.serializeAttachment(a); return this.send(ws, { t: 'home', k: '', n: a.name, mine: true, hm: a.hm ?? '', f: h.f, own: h.own, open: h.open }); }
        if (msg.t === 'homeSave') {
          const r = await accounts.homeSave(a.pk!, Array.isArray(msg.f) ? msg.f.slice(0, 60) : []).catch((): { error: string } => ({ error: '存不起來，再試一次' }));
          ws.serializeAttachment(a);
          if ('error' in r) return no(r.error);
          // everyone in the home sees it moved
          for (const [w, p] of this.joined()) if (p.hm && p.hm === a.hm && p.hmK === a.pk) this.send(w, { t: 'homeF', f: r.home.f });
          return;
        }
        // bought in person, at 小雞家具行
        if (roomAt(a.x, a.z)?.id !== 'furniture') return no('要到老街的小雞家具行才能買家具喔');
        const t = String(msg.f) as FurnitureId, def = (FURNITURE as Record<string, { price: number; name: string }>)[t];
        if (!def) return no('沒有這件家具');
        if (!(await accounts.homeRoom(a.pk!).catch(() => false))) return no(`家裡最多 ${HOME_MAX_ITEMS} 件家具喔`);
        const market = this.env.MARKET.get(this.env.MARKET.idFromName('market')), key = `u:${a.uid}`;
        const paid = await market.spend(key, a.name, true, def.price).catch((): { error: string } => ({ error: '付款沒有成功，再試一次' }));
        if ('error' in paid) return no(String(paid.error));
        const h = await accounts.homeBuy(a.pk!, t).catch(() => null);
        if (!h) { await market.refund(key, def.price).catch(() => {}); return no('買不了，錢已經退回'); }
        this.bump(`buy:${t}`);
        ws.serializeAttachment(a);
        return this.send(ws, { t: 'homeOwn', own: h.own, life: Number(paid.life) });
      }
      case 'job': {
        // 小雞跑腿: the board, collecting at a shop's door, handing over at the other end; every step
        // checked here against where this player really is, and the pay through the exchange (capped)
        if (now - (a.lastJob ?? 0) < 400) return;
        a.lastJob = now;
        const k = String(msg.k), key = a.uid ? `u:${a.uid}` : `g:${await hashId(a.guest)}`;
        const market = this.env.MARKET.get(this.env.MARKET.idFromName('market'));
        const no = (m: string) => { ws.serializeAttachment(a); this.send(ws, { t: 'deny', what: 'job', msg: m }); };
        const near = (p: { x: number; z: number }, r: number) => Math.hypot(a.x - p.x, a.z - p.z) <= r;
        const clearParcel = () => { if (a.item === 'parcel') { a.item = null; this.broadcast({ t: 'i', id: a.id, item: null }); } };
        const tell = (extra: { done?: { pay: number; fast: boolean; life: number; left: number }; fail?: string } = {}) => { ws.serializeAttachment(a); this.send(ws, { t: 'job', job: a.job ?? null, ...extra }); };
        if (k === 'list' || k === 'take') {
          if (!near(JOB_BOARD, 4.5)) return no('到停車場入口的跑腿任務板才能接任務喔');
          const left = await market.jobsLeft(key).catch(() => 0);
          if (k === 'list') { ws.serializeAttachment(a); return this.send(ws, { t: 'jobs', offers: jobOffers(key, now), left }); }
          const id = String(msg.id ?? '').slice(0, 40);
          if (a.job) return no('先把手上的跑腿送完，或是放棄它');
          if (left <= 0) return no('今天的跑腿已經跑滿了，明天再來喔');
          // (one of the board's errands now, or just before it changed)
          if (!jobOffers(key, now).includes(id) && !jobOffers(key, now - JOB.window).includes(id)) return no('這個任務已經換掉了，看看板子上新的');
          a.job = { id, st: 'pick', t: now }; this.bump('job:take');
          return tell();
        }
        if (!a.job) return;
        const d = jobDef(a.job.id);
        // (an errand left lying for half an hour, or one that no longer exists, is dropped)
        if (!d || now - a.job.t > 30 * 60_000) { a.job = undefined; clearParcel(); return tell(d ? { fail: '這趟跑腿放太久，取消了' } : {}); }
        if (k === 'quit') { a.job = undefined; clearParcel(); return tell(); }
        if (k === 'pick') {
          if (a.job.st !== 'pick') return;
          if (!near(d.from, d.from.r + 1.5)) return no(`還沒到${d.from.name}喔`);
          a.job.st = 'drop'; a.job.tp = now; a.item = 'parcel';
          this.broadcast({ t: 'i', id: a.id, item: 'parcel' });
          return tell();
        }
        if (k === 'drop') {
          if (a.job.st !== 'drop' || !a.job.tp) return;
          const sec = (now - a.job.tp) / 1000;
          if (sec > d.limit) { a.job = undefined; clearParcel(); return tell({ fail: '超過時間了，這趟沒有拿到跑腿費 😢' }); }
          if (!near(d.to, d.to.r + 1.5)) return no(`還沒送到${d.to.name}喔`);
          const hop = !!a.job.hop; a.job = undefined; clearParcel();
          // faster than anything can go there (a jump across the map): it doesn't count
          if (sec < d.dist / JOB.maxSpeed || hop) { this.bump('job:tooFast'); return tell({ fail: '這趟太快了，不像是一路送過去的，不算喔' }); }
          const fast = sec <= d.fast, pay = Math.round(d.pay * (fast ? 1.5 : 1));
          const r = await market.earn(key, a.name, !!a.uid, pay).catch((): { error: string } => ({ error: '付款沒有成功，下次再試' }));
          if ('error' in r) return tell({ fail: r.error });
          this.bump('job:done'); void this.questDone(a, 'job');
          return tell({ done: { pay, fast, life: r.life, left: r.left } });
        }
        return;
      }
      case 'race': {
        if (now - (a.lastRace ?? 0) < 800) return;
        a.lastRace = now; ws.serializeAttachment(a);
        await this.raceEnsure();
        this.raceTidy(now);
        if (msg.k === 'leave') { this.raceDrop(ws, a, now); return; }
        const R = this.race, no = (m: string) => this.send(ws, { t: 'deny', what: 'race', msg: m });
        if (!onCircuit(a.x, a.z, 2)) return no('要先搭接駁車到小雞賽車場喔');
        const car = RACE_CARS.find((c) => c.id === msg.car)?.id;
        if (!car) return no('沒有這台車');
        if (R.racers[a.id]) return;
        if (R.start && now >= R.start) return no('比賽進行中，等這一場跑完就能報名下一場 🏁');
        const used = new Set(Object.values(R.racers).map((x) => x.slot));
        if (used.size >= RACE.slots) return no('這一場已經滿了，等下一場吧');
        let slot = 0; while (used.has(slot)) slot++;
        R.start ??= now + RACE.gather;
        R.racers[a.id] = { name: a.name, car, slot, lap: 0, cp: RACE.checkpoints - 1, lx: a.x, lz: a.z, done: null };
        a.a = 'drive'; a.spot = `car:${car}`; ws.serializeAttachment(a);
        this.broadcast({ t: 'a', id: a.id, a: a.a, spot: a.spot, x: a.x, z: a.z, ry: a.ry });
        this.bump('race:join');
        this.raceSave(); this.raceSend();
        return;
      }
      case 'swim': {
        if (now - (a.lastSwim ?? 0) < 800) return;
        a.lastSwim = now; ws.serializeAttachment(a);
        await this.swimEnsure();
        this.swimTidy(now);
        if (msg.k === 'leave') { this.swimDrop(ws, a, now); return; }
        const R = this.swim, no = (m: string) => this.send(ws, { t: 'deny', what: 'swim', msg: m });
        const tent = swimAt(SWIM_RACE.tent.r, SWIM_RACE.tent.l);
        if (Math.hypot(a.x - tent.x, a.z - tent.z) > 6) return no('要到海灘的報名帳篷報名喔');
        if (!a.wear) return no('要先換上泳衣才能下水比賽喔 🩱（泳池或海灘都有泳衣店）');
        if (a.a !== 'idle') return no('先停下手邊的事再報名喔');
        if (R.racers[a.id]) return;
        if (R.start && now >= R.start) return no('比賽進行中，等這一場游完就能報名下一場 🏊');
        const used = new Set(Object.values(R.racers).map((x) => x.slot));
        if (used.size >= SWIM_RACE.slots) return no('這一場已經滿了，等下一場吧');
        let slot = 0; while (used.has(slot)) slot++;
        R.start ??= now + SWIM_RACE.gather;
        R.racers[a.id] = { name: a.name, slot, cp: 0, lx: a.x, lz: a.z, done: null };
        a.swimR = true; ws.serializeAttachment(a);
        this.bump('swim:join');
        this.swimSave(); this.swimSend();
        return;
      }
      case 'put': {
        // one thing each, put down just in front of you on whatever's there (the client says how
        // high the surface is; kept to a sensible range), and only you can pick it back up
        if (now - (a.lastPut ?? 0) < 1200) return;
        a.lastPut = now;
        if (msg.on) {
          if (!a.item) { ws.serializeAttachment(a); return; }
          if (a.unpaid && a.unpaid === a.item) { ws.serializeAttachment(a); return this.send(ws, { t: 'deny', what: 'put', msg: '還沒結帳喔 🛒' }); }
          if (LENT.includes(a.item)) { ws.serializeAttachment(a); return this.send(ws, { t: 'deny', what: 'put', msg: '借來的東西要還回去，不能放在這裡喔' }); }
          if (a.put) { ws.serializeAttachment(a); return this.send(ws, { t: 'deny', what: 'put', msg: '你已經放了一樣東西，先把它拿回來' }); }
          const y = Math.max(-0.5, Math.min(40, Number(msg.y) || 0));
          a.put = { item: a.item, x: r2(a.x + Math.sin(a.ry) * 0.75), z: r2(a.z + Math.cos(a.ry) * 0.75), y: r2(y), ry: r2(a.ry), b: Math.max(0, Math.min(4, (msg.b ?? 0) | 0)) };
          a.item = null;
          ws.serializeAttachment(a);
          this.bump('put');
          this.broadcast({ t: 'i', id: a.id, item: null });
          this.broadcast({ t: 'put', id: a.id, put: a.put });
          return;
        }
        if (!a.put || a.item || Math.hypot(a.put.x - a.x, a.put.z - a.z) > 2.5) { ws.serializeAttachment(a); return; }
        a.item = a.put.item; a.put = null;
        ws.serializeAttachment(a);
        this.broadcast({ t: 'i', id: a.id, item: a.item });
        this.broadcast({ t: 'put', id: a.id, put: null });
        return;
      }
      case 'board': {
        const bd = BOARD_BY_ID[String(msg.b ?? 'm0')];
        if (!bd || now - a.lastBoard < 1500) return;
        a.lastBoard = now; ws.serializeAttachment(a);
        return this.send(ws, { t: 'board', b: bd.id, strokes: await this.strokes(bd.id) });
      }
      case 'stroke': {
        const bd = BOARD_BY_ID[String(msg.b ?? 'm0')];
        if (!bd || Math.hypot(a.x - bd.x, a.z - bd.z) > 9) return;
        if (now - a.strokeWin > 2000) { a.strokeWin = now; a.strokeN = 0; }
        if (++a.strokeN > 12) return this.send(ws, { t: 'sys', text: '畫慢一點喔' });
        ws.serializeAttachment(a);
        const c = msg.c | 0, w = msg.w | 0, p = msg.p;
        if (c < 0 || c >= BOARD_COLORS.length || w < 0 || w >= BOARD_SIZES.length) return;
        if (!Array.isArray(p) || p.length < 2 || p.length > 400 || p.length % 2) return;
        if (!p.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000)) return;
        const st: Stroke = { c, w, p };
        const { prefix, count } = boardKeys(bd.id);
        await this.ctx.storage.put(`${prefix}${now.toString(36).padStart(10, '0')}:${rid()}`, st);
        const n = ((await this.ctx.storage.get<number>(count)) ?? 0) + 1;
        if (n > BOARD_MAX_STROKES) {
          const old = await this.ctx.storage.list({ prefix, limit: n - BOARD_MAX_STROKES });
          await this.ctx.storage.delete([...old.keys()]);
        }
        await this.ctx.storage.put(count, Math.min(n, BOARD_MAX_STROKES));
        this.bump('stroke');
        this.broadcast({ t: 'stroke', b: bd.id, st }, ws);
        return;
      }
      case 'clearboard': {
        const bd = BOARD_BY_ID[String(msg.b ?? 'm0')];
        if (!bd || Math.hypot(a.x - bd.x, a.z - bd.z) > 9) return;
        const { prefix, count } = boardKeys(bd.id);
        for (;;) {
          const keys = [...(await this.ctx.storage.list({ prefix, limit: 128 })).keys()];
          if (!keys.length) break;
          await this.ctx.storage.delete(keys);
        }
        await this.ctx.storage.put(count, 0);
        this.broadcast({ t: 'board', b: bd.id, strokes: [] });
        this.broadcast({ t: 'sys', text: `${a.name} 把${bd.name}的白板擦乾淨了` });
        return;
      }
      case 'ev': {
        // only a short list of names, at most one a second
        const e = String(msg.e ?? '');
        if (!CLIENT_EVENTS.has(e) || now - (a.lastEv ?? 0) < 1000) return;
        a.lastEv = now; ws.serializeAttachment(a);
        this.bump(`ev:${e}`);
        return;
      }
      case 'report': {
        const target = this.joined(ws).find(([, p]) => p.id === msg.id);
        if (!target) return;
        const [tws, t] = target;
        const reason = REPORT_REASONS[msg.reason | 0] ?? REPORT_REASONS[REPORT_REASONS.length - 1];
        if (now - a.lastReport < 15_000) return this.send(ws, { t: 'sys', text: '檢舉收到了，請稍等一下再送下一個' });
        a.lastReport = now; ws.serializeAttachment(a);
        if (!t.reportedBy.includes(a.guest)) {
          t.reportedBy = [...t.reportedBy, a.guest].slice(-20);
          // keep only the most recent reports so storage cannot be flooded
          const rn = ((await this.ctx.storage.get<number>('rcount')) ?? 0) + 1;
          if (rn > MAX_REPORTS) {
            const old = await this.ctx.storage.list({ prefix: 'report:', limit: rn - MAX_REPORTS });
            await this.ctx.storage.delete([...old.keys()]);
          }
          await this.ctx.storage.put('rcount', Math.min(rn, MAX_REPORTS));
          const rep = {
            at: new Date(now).toISOString(), island: a.island, reason,
            target: { name: t.name, guest: t.guest, recentChats: t.chats },
            reporter: { name: a.name, guest: a.guest },
          };
          await this.ctx.storage.put(`report:${String(now).padStart(14, '0')}:${rid()}`, rep);
          this.bump('report');
          // a copy for the owner's dashboard (kept 30 days). Not awaited: waiting on another
          // object would let other reports run in between and overwrite this one's changes.
          this.env.STATS.get(this.env.STATS.idFromName('stats')).report(a.island, rep).catch(() => { /* best effort */ });
          // three different players reporting the same chick mutes it for 10 minutes
          if (t.reportedBy.length >= 3 && t.mutedUntil < now) {
            t.mutedUntil = now + 10 * 60_000;
            this.send(tws, { t: 'sys', text: '有好幾位玩家檢舉你，暫時禁言 10 分鐘' });
          }
          tws.serializeAttachment(t);
        }
        this.send(ws, { t: 'sys', text: `已收到你對「${t.name}」的檢舉，謝謝你` });
        return;
      }
    }
  }

  private async strokes(board: string): Promise<Stroke[]> {
    return [...(await this.ctx.storage.list<Stroke>({ prefix: boardKeys(board).prefix })).values()];
  }

  // -------------------------------------------------------------------------
  // Net games (beach volleyball, badminton, table tennis). Nothing runs on a
  // timer: a court's state only moves on when someone sends a message (a hit, a
  // join, or a client noticing the ball landed). Each court is kept in memory.
  // -------------------------------------------------------------------------
  // ---- 小雞賽車場: the race on this island. No timer runs it: everything follows from when it
  // starts and what the racers send, and it's tidied up whenever anyone does anything ----
  private race: { start: number | null; racers: Record<string, { name: string; car: string; slot: number; lap: number; cp: number; lx: number; lz: number; lt?: number; done: number | null }> } = { start: null, racers: {} };
  private raceState(now = Date.now()) {
    const R = this.race, racers = Object.entries(R.racers).map(([id, r]) => ({ id, name: r.name, car: r.car, slot: r.slot, lap: r.lap, done: r.done }));
    return { start: R.start, laps: RACE.laps, racers, ai: Math.max(0, RACE.cars - racers.length), now };
  }
  private raceSend() { this.broadcast({ t: 'race', r: this.raceState() }); }
  /** the race is kept in storage too, written only when something that matters changes (a racer in or
   *  out, a lap, a finish): the island can doze off while cars wait on the grid, and wakes knowing it */
  private raceLoaded = false;
  private async raceEnsure() { if (this.raceLoaded) return; this.raceLoaded = true; const r = await this.ctx.storage.get<typeof this.race>('race'); if (r) this.race = r; }
  private raceSave() { void this.ctx.storage.put('race', this.race); }
  /** progress along the circuit, from where a racer is: checkpoints in order, near the track, no jumps */
  private raceMove(a: Att, now: number) {
    const R = this.race, r = R.racers[a.id];
    if (!r || !R.start || now < R.start || r.done !== null) return;
    // further than a car could have gone since the last move (45 m/s, a little slack) is a teleport: no progress from it
    const jump = Math.hypot(a.x - r.lx, a.z - r.lz), dt = Math.min(2000, now - (r.lt || now)); r.lx = a.x; r.lz = a.z; r.lt = now;
    if (jump > 3 + 45 * (dt / 1000)) return;
    const n = trackNearest(a.x, a.z);
    if (n.d > CIRCUIT.width / 2 + 8) return; // (off across the grass: doesn't count)
    const cp = Math.floor((n.s / TRACK.L) * RACE.checkpoints) % RACE.checkpoints, next = (r.cp + 1) % RACE.checkpoints;
    if (cp !== next) return;
    r.cp = next;
    if (next === 0) {
      r.lap++;
      if (r.lap > RACE.laps) { r.done = now - R.start; this.bump('race:finish'); void this.questDone(a, 'race'); void this.eventDone(a, 'nightrace'); }
      this.raceSave(); this.raceSend();
      if (Object.values(R.racers).every((x) => x.done !== null)) void this.raceEnd();
    }
  }
  /** a racer out of the race: their car parked, the race ended or reset if nobody's left in it */
  private raceDrop(ws: WebSocket | null, a: Att, now: number, gone = false) {
    const R = this.race; if (!R.racers[a.id]) return;
    delete R.racers[a.id];
    if (!gone && ws) { a.a = 'idle'; a.spot = null; ws.serializeAttachment(a); this.broadcast({ t: 'a', id: a.id, a: 'idle', spot: null, x: a.x, z: a.z, ry: a.ry }); }
    if (!Object.keys(R.racers).length) { this.race = { start: null, racers: {} }; this.raceSave(); this.raceSend(); return; }
    if (R.start && now >= R.start && Object.values(R.racers).every((x) => x.done !== null)) { void this.raceEnd(); return; }
    this.raceSave(); this.raceSend();
  }
  /** a race that's run too long ends (whoever hasn't finished, didn't) */
  private raceTidy(now: number) { const R = this.race; if (R.start && now > R.start + RACE.maxRun) void this.raceEnd(); }
  private async raceEnd() {
    const R = this.race, results = Object.values(R.racers).map((r) => ({ name: r.name, car: r.car, ms: r.done }));
    this.race = { start: null, racers: {} }; this.raceSave();
    // the island's ten best times, kept: one write a race
    let best = (await this.ctx.storage.get<{ name: string; car: string; ms: number }[]>('raceTop')) ?? [];
    const fin = results.filter((r): r is { name: string; car: string; ms: number } => r.ms !== null);
    if (fin.length) { best = [...best, ...fin].sort((x, y) => x.ms - y.ms).slice(0, 10); await this.ctx.storage.put('raceTop', best); }
    this.broadcast({ t: 'raceEnd', results: results.sort((x, y) => (x.ms ?? 1e12) - (y.ms ?? 1e12)), best });
    // everyone off the grid: their cars parked
    for (const [w, p] of this.joined()) if (p.spot?.startsWith('car:')) { p.a = 'idle'; p.spot = null; w.serializeAttachment(p); this.broadcast({ t: 'a', id: p.id, a: 'idle', spot: null, x: p.x, z: p.z, ry: p.ry }); }
    this.raceSend();
  }
  // ---- 小雞海泳賽: the same way as the car race, round the buoys off the shell beach ----
  private swim: { start: number | null; racers: Record<string, { name: string; slot: number; cp: number; lx: number; lz: number; lt?: number; done: number | null }> } = { start: null, racers: {} };
  private swimState(now = Date.now()) {
    const R = this.swim, racers = Object.entries(R.racers).map(([id, r]) => ({ id, name: r.name, slot: r.slot, cp: r.cp, done: r.done }));
    return { start: R.start, laps: SWIM_RACE.laps, racers, ai: Math.max(0, SWIM_RACE.swimmers - racers.length), now };
  }
  /** something done in one of the island's timed events (a swim race in its hour …): its bonus, once a day */
  private async eventDone(a: Att, id: EventId) {
    if (!a.qKey || !eventOn(id, twMinute(Date.now()))) return;
    const market = this.env.MARKET.get(this.env.MARKET.idFromName('market'));
    const r = await market.eventPay(a.qKey, a.name, !!a.uid, id).catch(() => null); if (!r) return;
    const ws = this.joined().find(([, p]) => p.id === a.id)?.[0];
    if (ws) this.send(ws, { t: 'evPay', id, pay: r.pay, life: r.life });
    this.bump(`event:${id}`);
  }
  /** today's quests, as they stand, to this player */
  private async questSend(ws: WebSocket, a: Att) {
    if (!a.qKey) return;
    const market = this.env.MARKET.get(this.env.MARKET.idFromName('market'));
    const q = await market.quests(a.qKey).catch(() => null); if (!q) return;
    // (written onto the player as they are now, not the copy from before the wait)
    if (ws.readyState !== WebSocket.OPEN) return;
    const cur = this.att(ws); cur.qDay = q.day; cur.qDone = q.done; ws.serializeAttachment(cur);
    this.send(ws, { t: 'quests', ...q });
  }
  /** something done that may be one of today's quests: only then (and once) ask the Market to pay it */
  private async questDone(a: Att, q: QuestId) {
    if (!a.qKey || !a.joined) return;
    const today = twTime(Date.now() / 1000).date;
    if (!questsFor(a.qKey, today).includes(q)) return;
    if (a.qDay === today && a.qDone?.includes(q)) return;
    const ws = this.joined().find(([, p]) => p.id === a.id)?.[0];
    const market = this.env.MARKET.get(this.env.MARKET.idFromName('market'));
    const r = await market.quest(a.qKey, a.name, !!a.uid, q).catch(() => null);
    if (!r) return;
    if (ws && ws.readyState === WebSocket.OPEN) { const cur = this.att(ws); cur.qDay = r.day; cur.qDone = r.done; ws.serializeAttachment(cur); this.send(ws, { t: 'quests', ...r }); }
    this.bump(`quest:${q}`);
  }
  private swimSend() { this.broadcast({ t: 'swim', r: this.swimState() }); }
  private swimLoaded = false;
  private async swimEnsure() { if (this.swimLoaded) return; this.swimLoaded = true; const r = await this.ctx.storage.get<typeof this.swim>('swim'); if (r) this.swim = r; }
  private swimSave() { void this.ctx.storage.put('swim', this.swim); }
  /** round the buoys in order and back under the arch; no jumps, nothing counted before the horn */
  private swimMove(a: Att, now: number) {
    const R = this.swim, r = R.racers[a.id];
    if (!r || !R.start || r.done !== null) return;
    const jump = Math.hypot(a.x - r.lx, a.z - r.lz), dt = Math.min(2000, now - (r.lt || now)); r.lx = a.x; r.lz = a.z; r.lt = now;
    if (now < R.start) return;
    // a chick runs at most ~6.5 m/s on the sand and swims at 3.2: further than that is a teleport
    if (jump > 2 + 7 * (dt / 1000)) return;
    const c = swimCheckpoint(r.cp), reach = r.cp % 3 === 2 ? SWIM_RACE.reach.arch : SWIM_RACE.reach.buoy;
    if (Math.hypot(a.x - c.x, a.z - c.z) > reach) return;
    // (the arch counts coming up the beach, from the sea side)
    if (r.cp % 3 === 2 && swimLocal(a.x, a.z).r < SWIM_RACE.arch.r - 1.5) return;
    r.cp++;
    if (r.cp >= SWIM_CPS) { r.done = now - R.start; this.bump('swim:finish'); void this.questDone(a, 'swim'); void this.eventDone(a, 'swimgold'); }
    this.swimSave(); this.swimSend();
    if (Object.values(R.racers).every((x) => x.done !== null)) void this.swimEnd();
  }
  private swimDrop(ws: WebSocket | null, a: Att, now: number, gone = false) {
    const R = this.swim; if (!R.racers[a.id]) return;
    delete R.racers[a.id];
    if (!gone && ws) { a.swimR = false; ws.serializeAttachment(a); }
    if (!Object.keys(R.racers).length) { this.swim = { start: null, racers: {} }; this.swimSave(); this.swimSend(); return; }
    if (R.start && now >= R.start && Object.values(R.racers).every((x) => x.done !== null)) { void this.swimEnd(); return; }
    this.swimSave(); this.swimSend();
  }
  private swimTidy(now: number) { const R = this.swim; if (R.start && now > R.start + SWIM_RACE.maxRun) void this.swimEnd(); }
  private async swimEnd() {
    const R = this.swim, results = Object.values(R.racers).map((r) => ({ name: r.name, ms: r.done }));
    this.swim = { start: null, racers: {} }; this.swimSave();
    let best = (await this.ctx.storage.get<{ name: string; ms: number }[]>('swimTop')) ?? [];
    const fin = results.filter((r): r is { name: string; ms: number } => r.ms !== null);
    if (fin.length) { best = [...best, ...fin].sort((x, y) => x.ms - y.ms).slice(0, 10); await this.ctx.storage.put('swimTop', best); }
    this.broadcast({ t: 'swimEnd', results: results.sort((x, y) => (x.ms ?? 1e12) - (y.ms ?? 1e12)), best });
    for (const [w, p] of this.joined()) if (p.swimR) { p.swimR = false; w.serializeAttachment(p); }
    this.swimSend();
  }
  private courts: Record<string, VbState> = {};
  private vs(id: string) { return (this.courts[id] ??= emptyVb()); }

  private vbTeams(id: string, except?: WebSocket): [string[], string[]] {
    const t: [string[], string[]] = [[], []];
    for (const [, p] of this.joined(except)) if (p.court === id && (p.vb === 0 || p.vb === 1)) t[p.vb].push(p.id);
    return t;
  }
  private vbHuman = (id: string, s: Side) => this.vs(id).teams[s].length > 0;

  /** what happens when a flight lands on `cur.to`: the computer returns it, misses, or a player must hit it */
  private vbPlan(id: string) {
    const v = this.vs(id), c = v.cur, def = COURTS[id];
    v.next = null;
    if (!c) return;
    if (!this.vbHuman(id, 0) && !this.vbHuman(id, 1)) return;
    if (this.vbHuman(id, c.to)) {
      // short-handed: the computer partner takes what lands nearer to them than to the player(s)
      if (!needsPartner(def, v.teams[c.to].length)) return;
      const ph = partnerHome(def, c.to);
      const players = this.joined().filter(([, p]) => v.teams[c.to].includes(p.id)).map(([, p]) => Math.hypot(p.x - c.x1, p.z - c.z1));
      if (Math.hypot(ph.x - c.x1, ph.z - c.z1) + 0.5 >= Math.min(...players)) return; // yours to hit
      if (Math.random() < PARTNER_MISS) { v.pointAt = c.t1 + 0.4; v.pointTo = (1 - c.to) as Side; return; }
      v.next = flight(def, { x: c.x1, y: HIT_HEIGHT, z: c.z1 }, aimAt(def, (1 - c.to) as Side), c.t1, (1 - c.to) as Side, 'npc');
      return;
    }
    if (Math.random() < NPC_MISS) { v.pointAt = c.t1 + 0.4; v.pointTo = (1 - c.to) as Side; return; }
    v.next = flight(def, { x: c.x1, y: HIT_HEIGHT, z: c.z1 }, aimAt(def, (1 - c.to) as Side), c.t1, (1 - c.to) as Side, 'npc');
  }

  private vbServe(id: string, side: Side, at: number) {
    const v = this.vs(id), def = COURTS[id];
    // a player serves from where they stand (kept on their half); the computer from the baseline
    const who = v.teams[side][0];
    const p = who ? this.joined().find(([, q]) => q.id === who)?.[1] : undefined;
    const sign = side ? 1 : -1;
    const from = p
      ? { x: def.x + sign * Math.min(def.aimMax, Math.max(def.aimMin * 0.6, Math.abs(p.x - def.x))), y: def.ball === 'pingpong' ? 1.4 : 2.2, z: Math.max(def.z - def.w - 1, Math.min(def.z + def.w + 1, p.z)) }
      : serveFrom(def, side);
    v.cur = flight(def, from, aimAt(def, (1 - side) as Side), at, (1 - side) as Side, who ?? 'npc');
    v.pointAt = 0;
    this.vbPlan(id);
  }

  /** Move a court's game along to time `now`. Returns true if anything changed. */
  private vbSettle(id: string, now: number): boolean {
    const v = this.vs(id), def = COURTS[id];
    let changed = false;
    for (let guard = 0; guard < 20; guard++) {
      if (!v.cur) break;
      if (v.winner >= 0) {
        if (now < v.winAt + WIN_PAUSE) break;
        const serve = (1 - v.winner) as Side;
        v.winner = -1; v.score = [0, 0];
        this.vbServe(id, serve, now + 1); changed = true; continue;
      }
      if (v.pointAt && now >= v.pointAt) {
        const s = v.pointTo;
        v.score[s]++; v.pointAt = 0; v.next = null; changed = true;
        if (v.score[s] >= def.toWin) { v.winner = s; v.winAt = now; continue; }
        this.vbServe(id, s, now + SERVE_DELAY);
        continue;
      }
      if (v.next && now >= v.cur.t1) { v.cur = v.next; this.vbPlan(id); changed = true; continue; }
      break;
    }
    return changed;
  }

  private vbBroadcast(id: string, except?: WebSocket) { this.broadcast({ t: 'vb', c: id, s: this.vs(id) }, except); }

  /** a court's teams changed: start, stop or carry on */
  private vbChanged(id: string, now: number, except?: WebSocket) {
    const v = this.vs(id);
    v.teams = this.vbTeams(id, except);
    if (!this.vbHuman(id, 0) && !this.vbHuman(id, 1)) { this.courts[id] = emptyVb(); this.vbBroadcast(id, except); return; }
    this.vbSettle(id, now);
    if (!v.cur) { v.score = [0, 0]; v.winner = -1; this.vbServe(id, this.vbHuman(id, 0) && !this.vbHuman(id, 1) ? 1 : 0, now + 3); }
    else if (!v.pointAt && v.winner < 0) this.vbPlan(id); // a side may have switched between players and the computer
    this.vbBroadcast(id, except);
  }

  /** leave whatever court you're on */
  private vbLeave(ws: WebSocket, a: Att, now: number, except?: WebSocket) {
    const id = a.court;
    if (!id || a.vb == null) return;
    a.vb = null; a.court = null; ws.serializeAttachment(a);
    this.vbChanged(id, now, except);
  }

  private volley(ws: WebSocket, a: Att, k: string, courtId: string, side: number) {
    const now = Date.now() / 1000;
    if (k === 'join') {
      const def = COURTS[courtId];
      if (!def || (side !== 0 && side !== 1)) return;
      if (!nearCourt(def, a.x, a.z)) return this.send(ws, { t: 'deny', what: 'vb', msg: '走到球場旁邊才能加入喔' });
      if (a.court === courtId && a.vb === side) return;
      if (def.needs && a.item !== def.needs) return this.send(ws, { t: 'deny', what: 'vb', msg: def.needs === 'racket' ? '要先借羽毛球拍喔（1F 櫃台或狐狸教練）' : '要先借桌球拍喔（1F 櫃台或貓熊教練）' });
      if (this.vbTeams(courtId)[side].length >= def.teamMax) return this.send(ws, { t: 'deny', what: 'vb', msg: def.teamMax === 1 ? '這一邊有人了，換另一邊吧' : `${TEAM_NAMES[side]}已經滿了，加入另一隊吧` });
      if (a.court && a.court !== courtId) this.vbLeave(ws, a, now);
      a.court = courtId; a.vb = side as Side; ws.serializeAttachment(a);
      return this.vbChanged(courtId, now);
    }
    if (k === 'leave') return this.vbLeave(ws, a, now);
    // hits and landings are about the court you play on (or, for spectators, the one named)
    const id = a.court ?? (COURTS[courtId] ? courtId : null);
    if (!id) return;
    const v = this.vs(id), def = COURTS[id];
    if (!v.cur) {
      // the island was asleep and forgot the game: pick it up again
      if (this.vbTeams(id).some((t) => t.length)) this.vbChanged(id, now);
      return;
    }
    const changed = this.vbSettle(id, now);
    const c: Traj = v.cur;
    if (k === 'hit') {
      const hr = hitRules(def);
      const ok = a.court === id && a.vb === c.to && !v.next && !v.pointAt && v.winner < 0 && (canReach(def, c, now, a.x, a.z) || canReach(def, c, now - 0.15, a.x, a.z)); // a little grace for the network
      if (!ok) { if (changed) this.vbBroadcast(id); return; }
      // the return starts where the ball is now (no jump to the player)
      const bp = ballAt(def, c, Math.min(now, c.t1 + hitRules(def).late));
      const from = { x: bp.x, y: Math.max(bp.y, def.ball === 'pingpong' ? 0.95 : 0.6), z: bp.z };
      void hr; void HIT_HEIGHT;
      v.cur = flight(def, from, aimAt(def, (1 - c.to) as Side), now, (1 - c.to) as Side, a.id);
      this.vbPlan(id);
      return this.vbBroadcast(id);
    }
    if (k === 'land') {
      // nobody on the receiving team got to it
      if (this.vbHuman(id, c.to) && !v.next && !v.pointAt && v.winner < 0 && now >= c.t1 + hitRules(def).late + 0.1) {
        v.pointAt = now; v.pointTo = (1 - c.to) as Side;
        this.vbSettle(id, now);
        return this.vbBroadcast(id);
      }
      if (changed) this.vbBroadcast(id);
    }
  }

  /** Fold a mat away: everyone sitting on it stands up. */
  private foldMat(owner: string, except?: WebSocket) {
    for (const [ws, p] of this.joined(except)) {
      if (parseMatSeat(p.spot)?.owner !== owner) continue;
      p.a = 'idle'; p.spot = null;
      ws.serializeAttachment(p);
      this.broadcast({ t: 'a', id: p.id, a: 'idle', spot: null, x: p.x, z: p.z, ry: p.ry }, except);
    }
    this.broadcast({ t: 'mat', id: owner, mat: null }, except);
  }

  private async gone(ws: WebSocket) {
    const a = this.att(ws);
    if (a.joined && a.joinedAt) this.bump('playsec', Math.min(12 * 3600, Math.round((Date.now() - a.joinedAt) / 1000)));
    // a signed-in player's visit, for the owner's per-player page: one small write when they leave
    if (a.uid) await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')).release(a.uid, a.id).catch(() => {});
    if (a.hasFr && a.pk) await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')).leftPres(a.pk, a.id).catch(() => {});
    if (a.joined && a.joinedAt && a.uid) {
      const secs = Math.min(12 * 3600, Math.round((Date.now() - a.joinedAt) / 1000));
      await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts')).visited(a.uid, { secs, name: a.name, island: a.island, species: a.species }).catch(() => {});
    }
    if (a.joined) {
      if (a.mat) this.foldMat(a.id, ws);
      if (a.put) this.broadcast({ t: 'put', id: a.id, put: null }, ws);
      if (a.vb != null) this.vbLeave(ws, a, Date.now() / 1000, ws);
      if (a.spot?.startsWith('car:')) { await this.raceEnsure(); if (this.race.racers[a.id]) this.raceDrop(ws, a, Date.now(), true); }
      if (a.swimR) { await this.swimEnsure(); if (this.swim.racers[a.id]) this.swimDrop(ws, a, Date.now(), true); }
      this.broadcast({ t: 'leave', id: a.id }, ws);
      await this.reportCount(a.island, ws);
    }
    // nobody left: send what we counted before the island goes to sleep
    if (!this.joined(ws).length) void this.flush(true);
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch { /* already closed */ }
    await this.gone(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.gone(ws);
  }
}
