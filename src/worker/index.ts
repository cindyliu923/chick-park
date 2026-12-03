import { DurableObject } from 'cloudflare:workers';
import {
  ACCESSORIES, ACTIVITIES, COLORS, ITEM_IDS, SHOPS, SPOTS, colorFor, EMOTE_IDS, ISLAND_CAPACITY, QUICK_PHRASES, fromLegacyLook, isSpecies, isStyle,
  REPORT_REASONS, SPOT_BY_ID, SPOT_REACH, WALK_RADIUS, randomSpawn, ridePose, inHall,
  BOARD_COLORS, BOARD_MAX_STROKES, BOARD_SIZES, WHITEBOARD, type Stroke,
  MAT, matProblem, matSeats, parseMatSeat, type Mat,
  type Accessory, type Activity, type Species, type Style,
} from '../shared/constants';
import { cleanChat, cleanName } from '../shared/filter';
import type { ClientMsg, Parked, PublicPlayer, ServerMsg } from '../shared/protocol';

export interface Env {
  ISLAND: DurableObjectNamespace<Island>;
  LOBBY: DurableObjectNamespace<Lobby>;
  ASSETS: Fetcher;
}

// Only island-1 … island-999 exist, so nobody can make the server spin up endless islands.
const ISLAND_NAME = /^island-[1-9]\d{0,2}$/;
// Per island, per public address. Offices, schools and mobile networks put many people
// behind one address, so this is generous; it only stops one person opening hundreds.
const MAX_PER_IP = 20;
const MAX_SOCKETS = ISLAND_CAPACITY + 15;
const MAX_REPORTS = 300;
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const lobby = () => env.LOBBY.get(env.LOBBY.idFromName('lobby'));

    if (url.pathname === '/api/join') {
      const want = url.searchParams.get('island') ?? '';
      return lobby().fetch(`https://lobby/assign?want=${encodeURIComponent(want)}`);
    }
    if (url.pathname === '/api/islands') return lobby().fetch('https://lobby/list');

    const m = url.pathname.match(/^\/ws\/([a-z0-9-]{1,24})$/);
    if (m && !ISLAND_NAME.test(m[1])) return new Response('Unknown island', { status: 404 });
    if (m) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
      const stub = env.ISLAND.get(env.ISLAND.idFromName(m[1]));
      const fwd = new Request(req);
      fwd.headers.set('x-island', m[1]);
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
}

const rid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 10);
const num = (v: unknown, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
const r2 = (v: number) => Math.round(v * 100) / 100;

function pub(a: Att): PublicPlayer {
  return { id: a.id, name: a.name, species: a.species, style: a.style, color: a.color, acc: a.acc, x: a.x, z: a.z, ry: a.ry, a: a.a, spot: a.spot, item: a.item, mat: a.mat ?? null };
}

export class Island extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // keep-alive pings are answered without waking the object (and are not billed)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private lastCount = 0;
  private parked: Record<string, Parked> | null = null;

  /** where each scooter has been left on this island (kept in storage so it survives sleep) */
  private async scooters(): Promise<Record<string, Parked>> {
    if (!this.parked) this.parked = (await this.ctx.storage.get<Record<string, Parked>>('parked')) ?? {};
    return this.parked;
  }

  async fetch(req: Request): Promise<Response> {
    const island = req.headers.get('x-island') ?? 'island-1';
    // limit connections per address and per island before accepting anything
    const ip = req.headers.get('CF-Connecting-IP') ?? 'local';
    const open = this.ctx.getWebSockets().filter((w) => w.readyState === WebSocket.OPEN);
    if (open.length >= MAX_SOCKETS) return new Response('Island busy', { status: 503 });
    if (open.filter((w) => this.att(w).ip === ip).length >= MAX_PER_IP) return new Response('Too many connections', { status: 429 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const att: Att = {
      id: rid(), island, joined: false, guest: '', name: '', species: 'chick', style: 'mochi', color: COLORS[0], acc: 'none',
      x: 0, z: 0, ry: 0, a: 'idle', spot: null, item: null, lastChat: 0, lastEmote: 0, moveWin: 0, moveN: 0,
      chats: [], reportedBy: [], mutedUntil: 0, strokeWin: 0, strokeN: 0, ip, lastReport: 0, lastBoard: 0,
    };
    server.serializeAttachment(att);
    return new Response(null, { status: 101, webSocket: client });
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
    try { ws.send(JSON.stringify(msg)); } catch { /* socket closing */ }
  }

  private broadcast(msg: ServerMsg, except?: WebSocket) {
    const s = JSON.stringify(msg);
    for (const [ws] of this.joined(except)) {
      try { ws.send(s); } catch { /* ignore */ }
    }
  }

  private async reportCount(island: string, except?: WebSocket) {
    const n = this.joined(except).length;
    // the lobby only needs a rough count: skip updates that come in quick bursts
    const now = Date.now();
    if (n > 0 && n < ISLAND_CAPACITY - 6 && now - this.lastCount < 3000) return;
    this.lastCount = now;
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

    if (msg.t === 'hello') {
      if (a.joined) return;
      const name = cleanName(String(msg.name ?? ''));
      if (!name) return this.send(ws, { t: 'err', code: 'name', msg: '這個名字不能用，換一個吧' });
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
      Object.assign(a, randomSpawn());
      a.joined = true;
      ws.serializeAttachment(a);
      this.send(ws, { t: 'welcome', id: a.id, island: a.island, players: this.joined().map(([, p]) => pub(p)), parked: await this.scooters() });
      this.broadcast({ t: 'join', p: pub(a) }, ws);
      await this.reportCount(a.island);
      return;
    }
    if (!a.joined) return;

    switch (msg.t) {
      case 'move': {
        if (now - a.moveWin > 1000) { a.moveWin = now; a.moveN = 0; }
        if (++a.moveN > 20) return; // more than 20 updates a second: drop
        let x = num(msg.x, -400, 400), z = num(msg.z, -400, 400); // radius / hall checks below
        const ry = num(msg.ry, -100, 100);
        if (x === null || z === null || ry === null) return;
        const d = Math.hypot(x, z);
        if (inHall(x, z)) { /* inside the castle hall */ } else if (d > WALK_RADIUS) { x = (x / d) * WALK_RADIUS; z = (z / d) * WALK_RADIUS; }
        a.x = r2(x); a.z = r2(z); a.ry = r2(ry);
        if (a.a !== 'idle' && a.a !== 'drive') { a.a = 'idle'; a.spot = null; } // riding a scooter keeps going
        ws.serializeAttachment(a);
        this.broadcast({ t: 'm', id: a.id, x: a.x, z: a.z, ry: a.ry }, ws);
        return;
      }
      case 'act': {
        const act = String(msg.a) as Activity;
        if (!(ACTIVITIES as readonly string[]).includes(act)) return;
        if (act === 'idle') {
          if (a.a === 'drive' && a.spot) {
            // leave the scooter where you got off
            const p = await this.scooters();
            p[a.spot] = { x: a.x, z: a.z, ry: a.ry };
            await this.ctx.storage.put('parked', p);
            this.broadcast({ t: 'park', id: a.spot, x: a.x, z: a.z, ry: a.ry });
          }
          a.a = 'idle'; a.spot = null;
        } else if (act === 'lie') {
          a.a = 'lie'; a.spot = null; // lie down right where you are
        } else if (act === 'sit' && parseMatSeat(msg.spot)) {
          // a seat on someone's picnic mat
          const ms = parseMatSeat(msg.spot)!;
          const owner = this.joined().find(([, p]) => p.id === ms.owner)?.[1];
          if (!owner?.mat) return this.send(ws, { t: 'deny', what: 'act', msg: '野餐墊已經收起來了' });
          const seat = matSeats(owner.mat)[ms.k], id = `mat:${ms.owner}:${ms.k}`;
          if (Math.hypot(a.x - seat.x, a.z - seat.z) > SPOT_REACH + 1) return this.send(ws, { t: 'deny', what: 'act', msg: '再走近一點喔' });
          if (this.joined(ws).some(([, p]) => p.spot === id)) return this.send(ws, { t: 'deny', what: 'act', msg: '有小雞坐了，換個位子吧' });
          a.a = 'sit'; a.spot = id; a.x = r2(seat.x); a.z = r2(seat.z); a.ry = r2(seat.ry);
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
            if (spot.pool && best > 9) return this.send(ws, { t: 'deny', what: 'act', msg: '電車還沒到站喔，等一下' });
          } else if (taken.has(spot.id)) {
            return this.send(ws, { t: 'deny', what: 'act', msg: '有小雞在用了，等一下喔' });
          }
          a.a = act; a.spot = seat; a.x = spot.x; a.z = spot.z; a.ry = spot.ry;
        }
        ws.serializeAttachment(a);
        this.broadcast({ t: 'a', id: a.id, a: a.a, spot: a.spot, x: a.x, z: a.z, ry: a.ry });
        return;
      }
      case 'item': {
        const item = msg.item === null ? null : String(msg.item);
        if (item !== null) {
          if (!ITEM_IDS.includes(item)) return;
          // you must be at a shop that sells it
          const ok = SPOTS.some((sp) => sp.kind === 'shop' && SHOPS[sp.id]?.items.includes(item) && Math.hypot(a.x - sp.x, a.z - sp.z) <= SPOT_REACH + 1)
            // or from the basket, while near a picnic mat
            || (SHOPS.picnic.items.includes(item) && this.joined().some(([, p]) => p.mat && Math.hypot(a.x - p.mat.x, a.z - p.mat.z) < 3.8));
          if (!ok) return this.send(ws, { t: 'deny', what: 'item', msg: '要到店裡才能買喔' });
        }
        a.item = item;
        ws.serializeAttachment(a);
        this.broadcast({ t: 'i', id: a.id, item });
        return;
      }
      case 'emote': {
        const e = String(msg.e);
        if (!EMOTE_IDS.includes(e) || now - a.lastEmote < 700) return;
        if (e === 'sip' && !a.item) return;
        a.lastEmote = now;
        ws.serializeAttachment(a);
        this.broadcast({ t: 'e', id: a.id, e });
        return;
      }
      case 'chat':
      case 'quick': {
        if (a.mutedUntil > now) {
          const min = Math.ceil((a.mutedUntil - now) / 60000);
          return this.send(ws, { t: 'sys', text: `你被暫時禁言，${min} 分鐘後才能說話` });
        }
        if (now - a.lastChat < 1200) return this.send(ws, { t: 'sys', text: '說慢一點喔' });
        const text = msg.t === 'quick' ? QUICK_PHRASES[msg.q | 0] : cleanChat(String(msg.text ?? ''));
        if (!text) return;
        a.lastChat = now;
        a.chats = [...a.chats, text].slice(-5);
        ws.serializeAttachment(a);
        this.broadcast({ t: 'c', id: a.id, text });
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
        ws.serializeAttachment(a);
        this.broadcast({ t: 'mat', id: a.id, mat: a.mat });
        return;
      }
      case 'board': {
        if (now - a.lastBoard < 3000) return;
        a.lastBoard = now; ws.serializeAttachment(a);
        return this.send(ws, { t: 'board', strokes: await this.strokes() });
      }
      case 'stroke': {
        if (Math.hypot(a.x - WHITEBOARD.x, a.z - WHITEBOARD.z) > 9) return;
        if (now - a.strokeWin > 2000) { a.strokeWin = now; a.strokeN = 0; }
        if (++a.strokeN > 12) return this.send(ws, { t: 'sys', text: '畫慢一點喔' });
        ws.serializeAttachment(a);
        const c = msg.c | 0, w = msg.w | 0, p = msg.p;
        if (c < 0 || c >= BOARD_COLORS.length || w < 0 || w >= BOARD_SIZES.length) return;
        if (!Array.isArray(p) || p.length < 2 || p.length > 400 || p.length % 2) return;
        if (!p.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000)) return;
        const st: Stroke = { c, w, p };
        await this.ctx.storage.put(`bs:${now.toString(36).padStart(10, '0')}:${rid()}`, st);
        const n = ((await this.ctx.storage.get<number>('bscount')) ?? 0) + 1;
        if (n > BOARD_MAX_STROKES) {
          const old = await this.ctx.storage.list({ prefix: 'bs:', limit: n - BOARD_MAX_STROKES });
          await this.ctx.storage.delete([...old.keys()]);
        }
        await this.ctx.storage.put('bscount', Math.min(n, BOARD_MAX_STROKES));
        this.broadcast({ t: 'stroke', st }, ws);
        return;
      }
      case 'clearboard': {
        if (Math.hypot(a.x - WHITEBOARD.x, a.z - WHITEBOARD.z) > 9) return;
        for (;;) {
          const keys = [...(await this.ctx.storage.list({ prefix: 'bs:', limit: 128 })).keys()];
          if (!keys.length) break;
          await this.ctx.storage.delete(keys);
        }
        await this.ctx.storage.put('bscount', 0);
        this.broadcast({ t: 'board', strokes: [] });
        this.broadcast({ t: 'sys', text: `${a.name} 把白板擦乾淨了` });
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
          await this.ctx.storage.put(`report:${String(now).padStart(14, '0')}:${rid()}`, {
            at: new Date(now).toISOString(), island: a.island, reason,
            target: { name: t.name, guest: t.guest, recentChats: t.chats },
            reporter: { name: a.name, guest: a.guest },
          });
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

  private async strokes(): Promise<Stroke[]> {
    return [...(await this.ctx.storage.list<Stroke>({ prefix: 'bs:' })).values()];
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
    if (a.joined) {
      if (a.mat) this.foldMat(a.id, ws);
      this.broadcast({ t: 'leave', id: a.id }, ws);
      await this.reportCount(a.island, ws);
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch { /* already closed */ }
    await this.gone(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.gone(ws);
  }
}
