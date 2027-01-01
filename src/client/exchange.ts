import {
  DAILY_GIFT, RESCUE_BELOW, RESCUE_TO, LOT, START_CASH, STOCKS, STOCK_BY_CODE, SESSION_TEXT, tickSize, indexAt, limitDown, limitUp, pathSoFar, phaseOf, priceAt,
  tickOf, tradeCost, twTime, roundTick, MAX_ORDERS, type MarketDay,
} from '../shared/stocks';
import * as THREE from 'three';
import { quoteBoards } from './quoteboard';
import { FONT } from './fx';

// 小雞證券 on the phone: the quotes, your account and the leaderboard, and buying and selling. The
// day being played comes from the server once (it's the same for everyone); every price after that
// is worked out here from the shared path, so watching the market sends nothing. A trade goes to the
// server, which checks it at its own price. Taiwan's colours: red is up, green is down.

interface Order { id: string; code: string; side: 'buy' | 'sell'; qty: number; limit: number | null; for: string; /** a bid during the session */ tick?: number }
interface OrderResult { code: string; side: 'buy' | 'sell'; qty: number; ok: boolean; price?: number; why?: string; for?: string; bid?: boolean }
interface Acc { done?: OrderResult[]; bonus?: number; orders?: Order[]; div?: number; divTotal?: number; cash: number; pos: Record<string, { q: number; cost: number }>; pl: number; n: number; log: { t: number; code: string; side: 'buy' | 'sell'; qty: number; price: number; total: number; pre?: boolean }[] }
const fmt = (n: number, d = 0) => n.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d });
const priceText = (p: number) => fmt(p, p < 100 ? 2 : p < 1000 ? 1 : 0).replace(/\.0$/, '');
const sign = (d: number) => (d > 0 ? 'up' : d < 0 ? 'down' : 'flat');
const arrow = (d: number) => (d > 0 ? '▲' : d < 0 ? '▼' : '－');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const MARKET_KEY = 'chick.market';
export class Exchange {
  day: MarketDay | null = null;
  sample = false;
  private acc: Acc | null = null;
  private rank = 0;
  private tab: 'list' | 'mine' | 'top' | 'rules' = 'list';
  private pick: string | null = null; // the stock open in detail
  private lotMode = true; // 張 (true) or 零股
  private qty = 1;
  private limitOn = false; private limitPx: number | null = null;
  /** during the session: trading at today's price, or a bid (出價) at your own */
  private bidOn = false; private lastMe = 0;
  private busy = false;
  private accErr = false;
  private canRescue = false;
  private lastTick = -1;
  private lastSec = -1;
  private loaded = 0;
  private tickerFrom = 0;
  private tickerShift = 0;
  private el = document.getElementById('stockPanel')!;
  private body = this.el.querySelector('.st-body') as HTMLElement;

  constructor(private who: { guest: string; name: () => string; signedIn: () => boolean; toast: (s: string, ms?: number) => void; now: () => number; cheer?: () => void; /** (testing, on a local server only) the time to trade at */ at?: () => number | undefined }) {
    this.el.querySelectorAll<HTMLButtonElement>('.st-tabs button').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.tab as typeof this.tab; this.pick = null; this.render(); }));
    // the day last read (kept on this device), so the panel opens at once; then the fresh one
    try { const c = JSON.parse(localStorage.getItem(MARKET_KEY) ?? 'null') as { day: MarketDay; sample: boolean } | null; if (c?.day?.q) { this.day = c.day; this.sample = c.sample; } } catch { /* none kept */ }
    void this.load();
  }

  /** the day being played (again every ten minutes, and when the date turns) */
  async load() {
    this.loaded = Date.now();
    try {
      const r = await fetch('/api/market').then((x) => (x.ok ? x.json() : null)) as { day: MarketDay; sample: boolean } | null;
      if (r?.day) { this.day = r.day; this.sample = r.sample; this.lastTick = -1; try { localStorage.setItem(MARKET_KEY, JSON.stringify(r)); } catch { /* private mode */ } }
    } catch { /* offline: try again later */ }
  }

  get open() { return !this.el.hidden; }

  /** show the panel (at the counter or a terminal) */
  async show() {
    this.pick = null; this.tab = 'list'; this.render();
    // both at once: the day (if there's none yet, or the one kept is an old one) and your account
    const stale = !this.day || Date.now() - this.loaded > 10 * 60_000;
    await Promise.all([stale ? this.load().then(() => this.render()) : null, this.refreshMe()]);
  }
  /** how many 啾幣 you have in hand (null until the account has been read) */
  get cash() { return this.acc ? this.acc.cash : null; }
  /** 零用錢: the wallet for life on the island (apart from the stock account's cash) */
  get life() { return this.acc ? (this.acc as { life?: number }).life ?? 0 : null; }
  private hdrs(): Record<string, string> { const t = this.who.at?.(); return { 'content-type': 'application/json', ...(t ? { 'x-market-at': String(Math.round(t)) } : {}) }; }
  /** read your account without opening the panel (for the 啾幣 shown top right) */
  async refreshWallet() { await this.refreshMe(); }
  /** 零用錢 as the island just said (after buying something), without asking the exchange again */
  setLife(n: number) { if (this.acc) (this.acc as { life?: number }).life = n; }
  private async refreshMe() {
    try {
      const r = await fetch('/api/stock/me', { method: 'POST', headers: this.hdrs(), credentials: 'same-origin', body: JSON.stringify({ guest: this.who.guest, name: this.who.name() }) }).then((x) => (x.ok ? x.json() : null));
      if (r?.acc) {
        this.acc = r.acc; this.rank = r.rank ?? 0; this.accErr = false; this.canRescue = !!r.rescue;
        if (r.paid > 0) this.who.toast(`💰 股利入帳 ${fmt(r.paid)} 啾幣（持有的股票每週一發）`, 4000);
        // what became of your reserved orders since you last looked
        const news = (r.news ?? []) as OrderResult[];
        if (news.length) this.showResults(news);
      } else this.accErr = true;
    } catch { this.accErr = true; }
    this.render();
  }

  /** walking into the exchange: the day's first visit brings a gift */
  async checkIn() {
    try {
      const r = await fetch('/api/stock/checkin', { method: 'POST', headers: this.hdrs(), credentials: 'same-origin', body: JSON.stringify({ guest: this.who.guest, name: this.who.name() }) }).then((x) => (x.ok ? x.json() : null));
      if (r?.got > 0) { this.acc = r.acc; this.who.toast(`🎁 今天第一次來交易所，送你 ${fmt(r.got)} 啾幣！`, 4000); }
    } catch { /* offline */ }
  }
  private async askRescue() {
    try {
      const r = await fetch('/api/stock/rescue', { method: 'POST', headers: this.hdrs(), credentials: 'same-origin', body: JSON.stringify({ guest: this.who.guest, name: this.who.name() }) }).then((x) => x.json());
      if (r.got > 0) { this.acc = r.acc; this.canRescue = false; this.who.toast(`🆘 救濟金 ${fmt(r.got)} 啾幣入帳，總資產補到 ${fmt(RESCUE_TO)}，加油！`, 4000); }
      else this.who.toast(r.error ?? '現在不能申請', 3000);
    } catch { this.who.toast('連不上交易所，再試一次', 3000); }
    this.render();
  }

  /** what became of your reserved orders: a card for each, green for filled and red for not, so
   *  you can't miss it (and they stay listed under 我的股票) */
  private showResults(news: OrderResult[]) {
    let box = document.querySelector<HTMLDivElement>('.order-results');
    if (!box) { box = document.createElement('div'); box.className = 'order-results'; document.body.append(box); }
    box.innerHTML = '';
    const ok = news.filter((n) => n.ok).length;
    const head = document.createElement('div'); head.className = 'or-head';
    const what = news.every((n) => n.bid) ? '出價' : news.some((n) => n.bid) ? '出價和預約單' : '預約單';
    head.textContent = ok === news.length ? `📮 ${what}全部成交！` : ok ? `📮 ${what}：${ok} 筆成交、${news.length - ok} 筆沒成交` : `📮 ${what}沒有成交`;
    box.append(head);
    for (const n of news.slice(-4)) {
      const c = document.createElement('div'); c.className = `or-card ${n.ok ? 'ok' : 'no'}`;
      const name = STOCK_BY_CODE[n.code]?.name ?? n.code;
      c.innerHTML = `<b class="or-mark">${n.ok ? '✅' : '❌'}</b><div><b>${n.ok ? '成交' : '沒有成交'}：${n.side === 'buy' ? '買進' : '賣出'} ${esc(name)} ${fmt(n.qty)} 股</b>`
        + `<small>${n.ok ? `${n.bid ? '價格到了！以' : '以開盤價'} ${priceText(n.price!)} ${n.side === 'buy' ? '買到了，已放進庫存' : '賣掉了，啾幣入帳'}` : esc(n.why ?? '')}</small></div>`;
      box.append(c);
    }
    const close = document.createElement('button'); close.className = 'or-close'; close.textContent = '知道了'; close.onclick = () => box!.remove(); box.append(close);
    if (ok) this.who.cheer?.();
    box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
    setTimeout(() => box?.remove(), 12000);
  }

  /** each frame: the screens round the shop, the panel's prices, the ticker sliding along */
  update(dt: number) {
    const now = this.who.now();
    // a bid waiting while you watch: look in every 20 s to see if the price has come to it
    if (this.open && this.acc?.orders?.some((o) => o.tick !== undefined) && Date.now() - this.lastMe > 20_000) { this.lastMe = Date.now(); void this.refreshMe().then(() => this.render()); }
    if (Date.now() - this.loaded > 10 * 60_000) void this.load();
    if (!this.day) return;
    const tick = phaseOf(this.day, now) === 'open' ? tickOf(now) : -2 - ['pre', 'closed'].indexOf(phaseOf(this.day, now));
    const sec = Math.floor(now);
    if (tick !== this.lastTick) { this.lastTick = tick; this.paintBoards(now); if (this.open) this.render(); }
    else if (sec !== this.lastSec) { this.lastSec = sec; this.paintClock(now); }
    this.tickerShift += dt * 0.035;
    for (const b of quoteBoards) if (b.kind === 'ticker') b.tex.offset.x = this.tickerShift % 1;
  }

  // ---- the LED screens ----
  private quotes(now: number) {
    return STOCKS.map((s) => { const p = priceAt(this.day, s.code, now); return p && { ...s, price: p.price, prev: p.prev, d: p.price - p.prev }; }).filter((x): x is NonNullable<typeof x> => !!x);
  }
  private paintBoards(now: number) {
    const qs = this.quotes(now), col = (d: number) => (d > 0 ? '#ff4040' : d < 0 ? '#2fe06f' : '#f2f2f2');
    for (const b of quoteBoards) {
      const g = b.canvas.getContext('2d')!, W = b.canvas.width, H = b.canvas.height;
      if (b.kind === 'hall') {
        g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
        const half = Math.ceil(qs.length / 2), rowH = H / (half + 1.2), colW = W / 2;
        g.textBaseline = 'middle';
        for (let c = 0; c < 2; c++) {
          const x0 = c * colW + 18, hy = rowH * 0.6;
          g.font = `700 ${Math.round(rowH * 0.5)}px ${FONT}`; g.fillStyle = '#8a8f99';
          g.textAlign = 'left'; g.fillText('代號　名稱', x0, hy); g.textAlign = 'right'; g.fillText('成交', x0 + colW * 0.66, hy); g.fillText('漲跌', x0 + colW - 40, hy);
          for (let i = 0; i < half; i++) {
            const q = qs[c * half + i]; if (!q) continue;
            const y = rowH * (i + 1.7);
            if (i % 2 === 0) { g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(c * colW + 6, y - rowH / 2, colW - 12, rowH); }
            g.font = `800 ${Math.round(rowH * 0.6)}px ${FONT}`;
            g.textAlign = 'left'; g.fillStyle = '#ffcf4a'; g.fillText(`${q.code}　${q.name}`, x0, y);
            g.textAlign = 'right'; g.fillStyle = col(q.d); g.fillText(priceText(q.price), x0 + colW * 0.66, y);
            g.fillText(`${arrow(q.d)}${q.d ? priceText(Math.abs(q.d)) : ''}`, x0 + colW - 40, y);
          }
        }
        g.fillStyle = '#c8323a'; g.fillRect(W / 2 - 2, 8, 4, H - 16);
      } else if (b.kind === 'terminal') {
        // each terminal shows one stock (the next one every 15 s), like a broker's trading screen: a
        // title bar, the stock and its price, the day's line with volume under it, and the five best
        // bids and asks beside it
        const listed = STOCKS.filter((x) => this.day?.q[x.code]); if (!listed.length) continue;
        const k = (quoteBoards.indexOf(b) + Math.max(0, this.lastTick)) % listed.length, s = listed[k], path = pathSoFar(this.day, s.code, now), p = priceAt(this.day, s.code, now), q = this.day?.q[s.code];
        g.fillStyle = '#0b1220'; g.fillRect(0, 0, W, H);
        if (!p || !q) continue;
        const u = H / 100, d = p.price - p.prev, tw = twTime(now);
        g.fillStyle = '#1c3a66'; g.fillRect(0, 0, W, 9 * u);
        g.font = `700 ${6 * u}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#e6eef8'; g.fillText('小雞證券　看盤系統', 2 * u, 4.6 * u, W * 0.6);
        g.textAlign = 'right'; g.fillText(`${String(Math.floor(tw.sec / 3600)).padStart(2, '0')}:${String(Math.floor((tw.sec % 3600) / 60)).padStart(2, '0')}`, W - 2 * u, 4.6 * u);
        g.textAlign = 'left'; g.fillStyle = '#ffcf4a'; g.font = `800 ${9 * u}px ${FONT}`; g.fillText(`${s.code} ${s.name}`, 2 * u, 17 * u, W * 0.4);
        g.fillStyle = col(d); g.font = `900 ${12 * u}px ${FONT}`; g.fillText(priceText(p.price), W * 0.42, 17 * u, W * 0.24);
        g.font = `700 ${6.5 * u}px ${FONT}`; g.fillText(`${arrow(d)}${d ? priceText(Math.abs(d)) : ''} ${(d / p.prev * 100).toFixed(2)}%`, W * 0.67, 17 * u, W * 0.32);
        const cw = W * 0.64;
        this.chart(g, 2 * u, 26 * u, cw - 4 * u, 50 * u, path, p.prev, q);
        // volume: bigger where the price moved more
        g.fillStyle = 'rgba(120,160,220,.6)';
        for (let i = 1; i < path.length; i += 6) { const v = Math.min(1, Math.abs(path[i] - path[i - 1]) / (tickSize(p.price) * 2) * 0.6 + 0.15 + ((i * 7919) % 13) / 40); g.fillRect(2 * u + (i / 1080) * (cw - 4 * u), 97 * u - v * 16 * u, Math.max(1, (cw / 1080) * 4), v * 16 * u); }
        // the order book: five asks over five bids, one price step apart
        const t = tickSize(p.price, s.etf), bx = cw + 2 * u, bw = W - bx - 2 * u, rh = 6.4 * u;
        g.fillStyle = '#132038'; g.fillRect(bx, 24 * u, bw, 75 * u);
        g.font = `700 ${5.2 * u}px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#9fb3cc'; g.fillText('委賣', bx + bw / 2, 28 * u);
        const vol = (n: number) => 5 + (Math.imul(Math.round(n * 100), 2654435761) >>> 0) % 180;
        for (let i = 0; i < 5; i++) {
          const ap = p.price + (5 - i) * t, bp = p.price - (i + 1) * t, y1 = 33 * u + i * rh, y2 = 71.5 * u + i * rh;
          g.textAlign = 'left'; g.fillStyle = col(ap - p.prev); g.fillText(priceText(ap), bx + 2 * u, y1, bw * 0.55);
          g.textAlign = 'right'; g.fillStyle = '#e6eef8'; g.fillText(String(vol(ap)), bx + bw - 2 * u, y1);
          g.textAlign = 'left'; g.fillStyle = col(bp - p.prev); g.fillText(priceText(bp), bx + 2 * u, y2, bw * 0.55);
          g.textAlign = 'right'; g.fillStyle = '#e6eef8'; g.fillText(String(vol(bp)), bx + bw - 2 * u, y2);
        }
        g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(bx + 2 * u, 62 * u, bw - 4 * u, Math.max(1, 0.4 * u));
        g.textAlign = 'center'; g.fillStyle = '#9fb3cc'; g.fillText('委買', bx + bw / 2, 65.8 * u);
      } else if (b.kind === 'ticker') {
        // a strip no wider than a phone's graphics can hold (4096 px): the stocks take turns on it,
        // a stretch of them each time the prices move, and the strip repeats round the band
        g.font = `800 ${Math.round(H * 0.72)}px ${FONT}`;
        const all = qs.map((q) => ({ q, w: g.measureText(`${q.code} ${q.name} ${priceText(q.price)} ${arrow(q.d)}${q.d ? priceText(Math.abs(q.d)) : ''}`).width + H * 1.6 }));
        const pick: typeof all = []; let total = 10;
        for (let k = 0; k < all.length; k++) { const e = all[(this.tickerFrom + k) % all.length]; if (total + e.w > 4096 && pick.length) break; pick.push(e); total += e.w; }
        if (b === quoteBoards.filter((x) => x.kind === 'ticker').at(-1)) this.tickerFrom = (this.tickerFrom + pick.length) % Math.max(1, all.length);
        total = Math.ceil(total);
        if (b.canvas.width !== total) { b.canvas.width = total; b.tex.repeat.x = Math.max(0.05, ((b.mesh.userData.w as number | undefined) ?? (b.mesh.geometry as THREE.PlaneGeometry).parameters.width) * 200 / total); }
        const tq = pick.map((e) => e.q);
        const g2 = b.canvas.getContext('2d')!; g2.fillStyle = '#05070a'; g2.fillRect(0, 0, b.canvas.width, H);
        g2.font = `800 ${Math.round(H * 0.72)}px ${FONT}`; g2.textBaseline = 'middle'; g2.textAlign = 'left';
        let x = 10; tq.forEach((q, i) => { g2.fillStyle = '#ffcf4a'; g2.fillText(`${q.code} ${q.name}`, x, H / 2); const w1 = g2.measureText(`${q.code} ${q.name} `).width; g2.fillStyle = col(q.d); g2.fillText(`${priceText(q.price)} ${arrow(q.d)}${q.d ? priceText(Math.abs(q.d)) : ''}`, x + w1, H / 2); x += pick[i].w; });
      }
      b.tex.needsUpdate = true;
    }
    this.paintClock(now);
  }
  private paintClock(now: number) {
    for (const b of quoteBoards) {
      if (b.kind === 'promo') { this.paintPromo(b, now); continue; }
      if (b.kind !== 'index') continue;
      const g = b.canvas.getContext('2d')!, W = b.canvas.width, H = b.canvas.height, ix = indexAt(this.day, now), tw = twTime(now);
      g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
      // two lines: what it is and the time above; the index and its move, big, below
      const ph = phaseOf(this.day, now), hh = Math.floor(tw.sec / 3600), mm = Math.floor((tw.sec % 3600) / 60), ss = Math.floor(tw.sec % 60);
      g.font = `700 ${Math.round(H * 0.2)}px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#ffcf4a'; g.fillText('加權指數', 14, H * 0.2, W * 0.35);
      g.textAlign = 'right'; g.fillStyle = '#9fd3f0';
      g.fillText(`${tw.date.slice(5).replace('-', '/')} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}　${ph === 'open' ? '● 開盤中' : ph === 'pre' ? '開盤前' : '已收盤'}`, W - 14, H * 0.2, W * 0.6);
      if (ix) {
        const d = ix.value - ix.prev, c = d > 0 ? '#ff4040' : d < 0 ? '#2fe06f' : '#f2f2f2';
        g.fillStyle = c; g.textAlign = 'left'; g.font = `900 ${Math.round(H * 0.38)}px ${FONT}`; g.fillText(fmt(ix.value, 2), 14, H * 0.66, W * 0.56 - 14);
        g.textAlign = 'right'; g.font = `800 ${Math.round(H * 0.21)}px ${FONT}`; g.fillText(`${arrow(d)}${fmt(Math.abs(d), 2)}（${(d / ix.prev * 100).toFixed(2)}%）`, W - 14, H * 0.68, W * 0.4 - 14);
      }
      b.tex.needsUpdate = true;
    }
  }
  /** the big screen on the exchange's front: the mascot on a sky-blue panel beside the index */
  private paintPromo(b: (typeof quoteBoards)[number], now: number) {
    const g = b.canvas.getContext('2d')!, W = b.canvas.width, H = b.canvas.height, ix = indexAt(this.day, now), L = W * 0.42;
    g.fillStyle = '#0c1a2c'; g.fillRect(0, 0, W, H);
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#8fd8ff'); sky.addColorStop(1, '#3aa0e0'); g.fillStyle = sky; g.fillRect(0, 0, L, H);
    g.fillStyle = 'rgba(255,255,255,.18)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, L, 1); // the LED rows
    const r = Math.min(L, H) * 0.3, cx = L / 2, cy = H * 0.56;
    g.fillStyle = '#e8473f'; for (const [dx, dy, rr] of [[-0.2, -0.98, 0.2], [0.04, -1.06, 0.25], [0.27, -0.97, 0.18]]) { g.beginPath(); g.arc(cx + dx * r, cy + dy * r, rr * r, 0, 7); g.fill(); }
    g.fillStyle = '#ffd84a'; g.beginPath(); g.ellipse(cx, cy, r * 1.1, r, 0, 0, 7); g.fill(); g.strokeStyle = '#6b4a2a'; g.lineWidth = r * 0.07; g.stroke();
    g.fillStyle = '#3b2a20'; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * r * 0.38, cy - r * 0.08, r * 0.11, 0, 7); g.fill(); }
    g.fillStyle = '#ff9a4a'; g.beginPath(); g.moveTo(cx - r * 0.16, cy + r * 0.12); g.lineTo(cx + r * 0.16, cy + r * 0.12); g.lineTo(cx, cy + r * 0.34); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,140,160,.7)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * r * 0.62, cy + r * 0.2, r * 0.15, r * 0.09, 0, 0, 7); g.fill(); }
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#ffffff'; g.font = `900 ${Math.round(H * 0.15)}px ${FONT}`; g.fillText('小雞證券', L + W * 0.05, H * 0.15, W - L - W * 0.08);
    g.fillStyle = '#9fd3f0'; g.font = `700 ${Math.round(H * 0.09)}px ${FONT}`; g.fillText('加權指數', L + W * 0.05, H * 0.31, W - L - W * 0.08);
    if (ix) {
      const d = ix.value - ix.prev, c = d > 0 ? '#ff4a4a' : d < 0 ? '#2fe06f' : '#f2f2f2';
      g.fillStyle = c; g.font = `900 ${Math.round(H * 0.19)}px ${FONT}`; g.fillText(fmt(ix.value, 0), L + W * 0.05, H * 0.5, W - L - W * 0.08);
      // a little trend line, up or down with the day
      g.strokeStyle = c; g.lineWidth = H * 0.025; g.lineJoin = 'round'; g.beginPath();
      const x0 = L + W * 0.06, x1 = W - W * 0.06, yb = H * 0.74, amp = H * 0.08 * Math.sign(d || 0.0001);
      [0, 0.3, 0.2, 0.55, 0.45, 1].forEach((v, i) => { const x = x0 + ((x1 - x0) * i) / 5, y = yb - amp * v + (d ? 0 : 0); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
      g.font = `800 ${Math.round(H * 0.1)}px ${FONT}`; g.fillText(`${arrow(d)}${fmt(Math.abs(d), 0)}（${(d / ix.prev * 100).toFixed(2)}%）`, L + W * 0.05, H * 0.9, W - L - W * 0.08);
    }
    b.tex.needsUpdate = true;
  }
  /** a day's price line against the close before (dashed), filled under it */
  private chart(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, path: number[], prev: number, q?: { h: number; l: number }, bids: Order[] = []) {
    const hi = Math.max(q?.h ?? prev, prev, ...path, ...bids.map((b) => b.limit!)), lo = Math.min(q?.l ?? prev, prev, ...path, ...bids.map((b) => b.limit!)), pad = (hi - lo) * 0.08 || prev * 0.005;
    const Y = (v: number) => y + h - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * h, X = (i: number) => x + (i / 1080) * w;
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(x, Y(prev)); g.lineTo(x + w, Y(prev)); g.stroke(); g.setLineDash([]);
    if (path.length < 2) return;
    const last = path[path.length - 1], c = last > prev ? '#ff4040' : last < prev ? '#2fe06f' : '#f2f2f2';
    g.beginPath(); path.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)))); g.strokeStyle = c; g.lineWidth = 2; g.stroke();
    g.lineTo(X(path.length - 1), y + h); g.lineTo(x, y + h); g.closePath(); g.fillStyle = last >= prev ? 'rgba(255,64,64,.15)' : 'rgba(47,224,111,.15)'; g.fill();
    // your bids: a dashed line at each price, labelled, waiting for the price to come to it
    for (const b of bids) {
      const yy = Y(b.limit!), col = b.side === 'buy' ? '#ffcf4a' : '#7ec8ff';
      g.strokeStyle = col; g.setLineDash([6, 4]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke(); g.setLineDash([]);
      g.fillStyle = col; g.font = '700 11px sans-serif'; g.textAlign = 'right'; g.fillText(`${b.side === 'buy' ? '出價買' : '出價賣'} ${priceText(b.limit!)}`, x + w - 2, yy - 3); g.textAlign = 'left';
    }
  }

  // ---- the panel ----
  private worth(now: number) {
    if (!this.acc) return null;
    let v = this.acc.cash;
    for (const [code, h] of Object.entries(this.acc.pos)) v += h.q * (priceAt(this.day, code, now)?.price ?? 0);
    return v;
  }
  render() {
    if (!this.open) return;
    const now = this.who.now(), ph = this.day ? phaseOf(this.day, now) : 'closed', ix = indexAt(this.day, now);
    const top = this.el.querySelector('.st-top') as HTMLElement;
    const idxHtml = ix ? (() => { const d = ix.value - ix.prev; return `加權指數 <b class="${sign(d)}">${fmt(ix.value, 2)}</b> <span class="${sign(d)}">${arrow(d)}${fmt(Math.abs(d), 2)}（${(d / ix.prev * 100).toFixed(2)}%）</span>`; })() : '';
    top.innerHTML = `<div>${idxHtml}</div><div class="st-phase ${ph}">${ph === 'open' ? '● 開盤中' : ph === 'pre' ? '開盤前' : '已收盤'}・${SESSION_TEXT}</div>`;
    const w = this.worth(now), acc = this.el.querySelector('.st-acct') as HTMLElement;
    acc.innerHTML = this.acc && w !== null
      ? (() => { const bonus = this.acc.bonus ?? 0, pl = w - START_CASH - bonus; // profit and loss from trading (and dividends), not counting gifts
        return `啾幣 <b>${fmt(this.acc.cash)}</b>・總資產 <b>${fmt(w)}</b>・投資損益 <b class="${sign(pl)}">${pl >= 0 ? '+' : ''}${fmt(pl)}</b>${bonus ? `・領到的獎勵 ${fmt(bonus)}` : ''}${this.rank ? `・排行第 <b>${this.rank}</b> 名` : ''}`; })()
      : this.accErr ? '帳戶讀取失敗，關掉再打開試試看' : '讀取帳戶中…';
    if (this.acc && w !== null && w < RESCUE_BELOW && this.canRescue) { acc.insertAdjacentHTML('beforeend', ` <button class="st-rescue">🆘 申請救濟金</button>`); (acc.querySelector('.st-rescue') as HTMLButtonElement).onclick = () => void this.askRescue(); }
    this.el.querySelectorAll<HTMLButtonElement>('.st-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const d = this.day;
    (this.el.querySelector('.st-foot') as HTMLElement).textContent = d ? `${this.sample ? '示範資料・' : ''}以 ${d.date.slice(5).replace('-', '/')} 的真實行情模擬（每 15 秒一跳）・資料來源：臺灣證券交易所・遊戲幣，不是投資建議` : '';
    if (!d) { this.body.innerHTML = '<p class="muted">交易所資料讀取中…</p>'; if (Date.now() - this.loaded > 8000) void this.load().then(() => this.render()); return; }
    if (this.pick) return this.renderDetail(this.pick, now, ph);
    if (this.tab === 'list') {
      this.body.innerHTML = `<div class="st-list">${this.quotes(now).map((q) => `<button class="st-row" data-code="${q.code}"><span class="nm"><b>${esc(q.name)}</b><small>${q.code}・${esc(q.tag)}</small></span><span class="px ${sign(q.d)}">${priceText(q.price)}</span><span class="ch ${sign(q.d)}">${arrow(q.d)}${q.d ? priceText(Math.abs(q.d)) : ''}<small>${(q.d / q.prev * 100).toFixed(2)}%</small></span></button>`).join('')}</div>`;
    } else if (this.tab === 'mine') {
      const pos = Object.entries(this.acc?.pos ?? {});
      this.body.innerHTML = (pos.length ? `<div class="st-list">${pos.map(([code, h]) => { const p = priceAt(d, code, now)?.price ?? 0, v = h.q * p, pl = v - h.cost; return `<button class="st-row" data-code="${code}"><span class="nm"><b>${esc(STOCK_BY_CODE[code]?.name ?? code)}</b><small>${fmt(h.q)} 股・均價 ${priceText(h.cost / h.q)}・殖利率 ${((STOCK_BY_CODE[code]?.yld ?? 0) * 100).toFixed(1)}%</small></span><span class="px">${fmt(v)}</span><span class="ch ${sign(pl)}">${pl >= 0 ? '+' : ''}${fmt(pl)}<small>${(pl / h.cost * 100).toFixed(1)}%</small></span></button>`; }).join('')}</div>` : `<p class="muted">目前沒有持股：你的 <b>${fmt(this.acc?.cash ?? 0)}</b> 啾幣都是現金（排行榜算的是總資產，現金也算在內）。到「行情」點一支股票就能買。</p>`)
        + (this.acc?.orders?.length ? `<h4>📮 出價和預約單（等成交）</h4><div class="st-log">${this.acc.orders.map((o) => `<div><span class="${o.side === 'buy' ? 'up' : 'down'}">${o.side === 'buy' ? '買' : '賣'}</span> ${esc(STOCK_BY_CODE[o.code]?.name ?? o.code)} ${fmt(o.qty)} 股 ${o.tick !== undefined ? `出價 ${priceText(o.limit!)}` : o.limit === null ? '開盤價' : `限價 ${priceText(o.limit)}`}<small>${o.tick !== undefined ? '今天收盤前' : `${o.for.slice(5).replace('-', '/')} 09:00`}</small> <button class="st-cancel" data-id="${o.id}">取消</button></div>`).join('')}</div>` : '')
        + (this.acc?.done?.length ? `<h4>📮 出價和預約單結果</h4><div class="st-log st-done">${this.acc.done.slice(0, 6).map((n) => `<div class="${n.ok ? 'ok' : 'no'}"><b>${n.ok ? '✅ 成交' : '❌ 沒成交'}</b> ${n.side === 'buy' ? '買' : '賣'} ${esc(STOCK_BY_CODE[n.code]?.name ?? n.code)} ${fmt(n.qty)} 股${n.ok ? ` @ ${priceText(n.price!)}` : `<em>${esc(n.why ?? '')}</em>`}<small>${(n.for ?? '').slice(5).replace('-', '/')}</small></div>`).join('')}</div>` : '')
        + (this.acc?.log.length ? `<h4>最近成交</h4><div class="st-log">${this.acc.log.slice(0, 8).map((f) => `<div><span class="${f.side === 'buy' ? 'up' : 'down'}">${f.side === 'buy' ? '買' : '賣'}</span> ${esc(STOCK_BY_CODE[f.code]?.name ?? f.code)} ${fmt(f.qty)} 股 @ ${priceText(f.price)}${f.pre ? '（掛單）' : ''}<small>${new Date(f.t).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })}</small></div>`).join('')}</div>` : '')
        + (this.acc ? `<p class="muted">💰 股利每週一發：持有的股票依殖利率發一週的份（以昨收計）。照現在的持股，下週約 <b>${fmt(pos.reduce((a, [code, h]) => a + Math.floor(h.q * (d.q[code]?.p ?? 0) * ((STOCK_BY_CODE[code]?.yld ?? 0) / 52)), 0))}</b> 啾幣${this.acc.divTotal ? `・累計已領 ${fmt(this.acc.divTotal)}` : ''}</p>` : '')
        + (this.acc ? `<p class="muted">已實現損益 <b class="${sign(this.acc.pl)}">${this.acc.pl >= 0 ? '+' : ''}${fmt(this.acc.pl)}</b>・成交 ${this.acc.n} 筆</p>` : '');
    } else if (this.tab === 'rules') {
      const dd = d.date.slice(5).replace('-', '/');
      this.body.innerHTML = `<div class="st-rules">
        <h4>💰 啾幣</h4><p>這裡是你的<b>證券帳戶</b>，跟島上用的 👛 零用錢分開，兩邊不互通。每個人一開始有 <b>100 萬啾幣</b>。啾幣是遊戲幣：不能用真錢買，也不能換成真錢或任何東西。這裡只是模擬，不是投資建議。</p>
        <h4>🕘 交易時間</h4><p>週一到週五 <b>${SESSION_TEXT}</b>（台灣時間）。開盤前和收盤後可以看盤，也可以下預約單。</p>
        <h4>📈 股價從哪來</h4><p>用<b>前一個交易日的真實行情</b>（臺灣證券交易所公開資料）：開盤價、最高價、最低價、收盤價都是真的，中間每 15 秒的跳動是模擬的。現在播放的是 ${dd} 的行情，所以價格會晚真實的台股一天。</p>
        <h4>🧾 怎麼買賣</h4><p>可以買<b>整張</b>（1 張 = 1,000 股）或<b>零股</b>（1～999 股）。用按下去那一刻的價格成交。手上有的股票才能賣，不能放空，也不能借錢買。</p>
        <h4>🎯 出價（限價）</h4><p>開盤中可以出自己想要的價格：買進要等價格<b>跌到</b>你出的價、賣出要等價格<b>漲到</b>你出的價，就會自動成交（價格比你出的還好也算）。當天收盤前沒成交就自動取消。出的價已經比現價好的話，會直接用現價成交。</p>
        <h4>📮 預約單</h4><p>沒開盤的時候（開盤前、收盤後、週末）也可以下<b>預約單</b>，等下一次開盤 09:00 用<b>開盤價</b>成交。可以選「開盤價」直接成交，或設<b>限價</b>：買進時開盤價要不高於限價、賣出時要不低於限價才會成交，不然就不成交。成交時才扣錢或股票，到時候不夠也不會成交。最多同時 ${MAX_ORDERS} 筆，開盤前都可以在「庫存」取消；結果下次打開交易畫面時告訴你。</p>
        <h4>💸 手續費和稅（照台股）</h4><p>買和賣都要付手續費 <b>0.1425%</b>，最少 20 啾幣；賣出時再付證交稅 <b>0.3%</b>（ETF 是 0.1%）。下單前畫面會先算給你看。</p>
        <h4>🔴🟢 顏色</h4><p>跟台股一樣：<span class="up">紅色是漲</span>、<span class="down">綠色是跌</span>。每天最多漲跌 10%（漲停、跌停）。</p>
        <h4>🏆 排行榜</h4><p>用總資產（啾幣＋股票現值）排名。用 Google 或 LINE 登入的人才會上榜；每天收盤資料進來後重新計算。</p>
        <h4>🎁 每日簽到</h4><p>每天第一次走進交易所，送你 <b>${fmt(DAILY_GIFT)} 啾幣</b>。</p>
        <h4>💰 股利</h4><p>有股票就有股利：每週一依你持有的股票發放，金額是「股數 × 昨收 × 殖利率 ÷ 52」（殖利率在每支股票的詳細資料裡）。下次打開交易畫面時自動入帳；最多補發 4 週。</p>
        <h4>🆘 救濟金</h4><p>總資產（啾幣＋股票現值）低於 <b>${fmt(RESCUE_BELOW)}</b> 時，每週可以申請一次，幫你補到 <b>${fmt(RESCUE_TO)}</b>。</p>
        <h4>⏱️ 限制</h4><p>每 1.5 秒最多下一單、每天最多 300 單、一單最多 100 張。</p>
      </div>`;
    } else {
      this.body.innerHTML = '<p class="muted">讀取中…</p>';
      void fetch('/api/stock/top').then((r) => (r.ok ? r.json() : [])).then((list: { rank: number; name: string; total: number }[]) => {
        if (this.tab !== 'top' || this.pick) return;
        this.body.innerHTML = (list.length ? `<div class="st-top-list">${list.map((x) => `<div class="${x.rank <= 3 ? 'medal' : ''}"><span>${x.rank <= 3 ? ['🥇', '🥈', '🥉'][x.rank - 1] : x.rank}</span><b>${esc(x.name)}</b><span class="${sign(x.total - START_CASH)}">${fmt(x.total)}</span></div>`).join('')}</div>` : '<p class="muted">還沒有人上榜，快來當第一名！</p>')
          + `<p class="muted">${this.who.signedIn() ? '以總資產（啾幣＋股票市值）排名，每天收盤後重新計算' : '用 Google 或 LINE 登入後，你的成績才會上排行榜'}</p>`;
      }).catch(() => {});
    }
    this.body.querySelectorAll<HTMLButtonElement>('.st-cancel').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); void this.cancelOrder(b.dataset.id!); }));
    this.body.querySelectorAll<HTMLButtonElement>('.st-row').forEach((b) => b.addEventListener('click', () => { this.pick = b.dataset.code!; this.qty = 1; this.lotMode = (priceAt(d, this.pick, now)?.price ?? 0) * LOT <= (this.acc?.cash ?? START_CASH); this.render(); }));
  }

  private renderDetail(code: string, now: number, ph: string) {
    const d = this.day!, s = STOCK_BY_CODE[code], q = d.q[code], p = priceAt(d, code, now)!, path = pathSoFar(d, code, now);
    const hi = Math.max(...path), lo = Math.min(...path), dd = p.price - p.prev, held = this.acc?.pos[code]?.q ?? 0;
    const shares = this.lotMode ? this.qty * LOT : this.qty, buy = tradeCost('buy', p.price, shares, s.etf), sell = tradeCost('sell', p.price, shares, s.etf);
    const ref = ph === 'pre' ? q.p : q.c; // what the next session's limits are counted from
    // the most you can buy at this price with the fee: whole lots, or odd shares (up to 999)
    const cash = this.acc?.cash ?? 0, unit = this.lotMode ? LOT : 1;
    let canBuy = Math.floor(cash / (p.price * unit * (1 + 0.001425)));
    while (canBuy > 0 && tradeCost('buy', p.price, canBuy * unit, s.etf).total > cash) canBuy--;
    canBuy = Math.min(canBuy, this.lotMode ? 100 : 999);
    const canSell = this.lotMode ? Math.floor(held / LOT) : Math.min(999, held);
    this.body.innerHTML = `<button class="st-back">‹ 返回</button>
      <div class="st-head"><div><b>${esc(s.name)}</b> <small>${s.code}・${esc(s.tag)}</small></div><div class="st-big ${sign(dd)}">${priceText(p.price)} <span>${arrow(dd)}${dd ? priceText(Math.abs(dd)) : ''}（${(dd / p.prev * 100).toFixed(2)}%）</span></div></div>
      <canvas class="st-chart"></canvas>
      <div class="st-stats"><span>昨收 <b>${priceText(q.p)}</b></span><span>開盤 <b>${ph === 'pre' ? '－' : priceText(q.o)}</b></span><span>最高 <b class="up">${ph === 'pre' ? '－' : priceText(hi)}</b></span><span>最低 <b class="down">${ph === 'pre' ? '－' : priceText(lo)}</b></span><span>漲停 <b class="up">${priceText(limitUp(q.p, s.etf))}</b></span><span>跌停 <b class="down">${priceText(limitDown(q.p, s.etf))}</b></span><span>殖利率 <b>${(s.yld * 100).toFixed(1)}%</b></span></div>
      <div class="st-order">
        <div class="seg"><button data-m="lot" class="${this.lotMode ? 'on' : ''}">整張（1,000 股）</button><button data-m="odd" class="${this.lotMode ? '' : 'on'}">零股</button></div>
        <div class="st-qty"><button data-q="-">－</button><input type="number" min="1" value="${this.qty}"><span>${this.lotMode ? '張' : '股'}</span><button data-q="+">＋</button></div>
        <div class="st-est">買進約 <b>${fmt(buy.total)}</b>（含手續費 ${fmt(buy.fee)}）・賣出約 <b>${fmt(sell.total)}</b>（扣手續費 ${fmt(sell.fee)}、稅 ${fmt(sell.tax)}）</div>
        <div class="st-cash">可用啾幣 <b>${fmt(cash)}</b>・現價最多可買 <b>${fmt(canBuy)}</b> ${this.lotMode ? '張' : '股'}${!canBuy && this.lotMode ? '（一張太貴了，改買零股看看）' : ''}</div>
        <div class="st-held">${held ? `持有 ${fmt(held)} 股・可賣 ${fmt(canSell)} ${this.lotMode ? '張' : '股'}` : '還沒有持股'}</div>
        <div class="st-quick"><button data-set="max">最多可買</button>${canSell ? '<button data-set="all">全部可賣</button>' : ''}</div>
        ${ph === 'open' ? `<div class="seg st-mode"><button data-bid="0" class="${this.bidOn ? '' : 'on'}">現價買賣</button><button data-bid="1" class="${this.bidOn ? 'on' : ''}">出價（限價）</button></div>`
          + (this.bidOn
            ? `<div class="st-qty st-limit"><button data-l="-">－</button><input type="number" step="any" value="${this.limitPx ?? p.price}"><span>元</span><button data-l="+">＋</button></div>
               <p class="muted">出一個你想要的價格：買要等價格跌到這裡、賣要等漲到這裡才會成交（今天收盤前有效，沒成交就自動取消）。可出 ${priceText(limitDown(ref, s.etf))}～${priceText(limitUp(ref, s.etf))}</p>
               <div class="st-btns"><button class="pbuy" ${this.busy ? 'disabled' : ''}>出價買進</button><button class="psell" ${this.busy || held < shares ? 'disabled' : ''}>出價賣出</button></div>`
            : `<div class="st-btns"><button class="buy" ${this.busy ? 'disabled' : ''}>買進</button><button class="sell" ${this.busy || held < shares ? 'disabled' : ''}>賣出</button></div>`)
        : `<div class="st-pre"><p class="muted">${ph === 'pre' ? '還沒開盤' : '今天已收盤'}（交易時間 ${SESSION_TEXT}）・可以下<b>預約單</b>，下次開盤 09:00 用開盤價成交</p>
          <div class="seg"><button data-pt="open" class="${this.limitOn ? '' : 'on'}">開盤價</button><button data-pt="limit" class="${this.limitOn ? 'on' : ''}">限價</button></div>
          ${this.limitOn ? `<div class="st-qty st-limit"><button data-l="-">－</button><input type="number" step="any" value="${this.limitPx ?? ref}"><span>元</span><button data-l="+">＋</button></div><p class="muted">可設 ${priceText(limitDown(ref, s.etf))}～${priceText(limitUp(ref, s.etf))}（${ph === 'pre' ? '昨收' : '今天收盤'} ${priceText(ref)} 的跌停到漲停）</p>` : ''}
          <div class="st-btns"><button class="pbuy" ${this.busy ? 'disabled' : ''}>預約買進</button><button class="psell" ${this.busy || held < shares ? 'disabled' : ''}>預約賣出</button></div></div>`}
      </div>`;
    const cv = this.body.querySelector('.st-chart') as HTMLCanvasElement, dpr = Math.min(devicePixelRatio, 2);
    cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
    const g = cv.getContext('2d')!; g.scale(dpr, dpr); g.fillStyle = '#0b1220'; g.fillRect(0, 0, cv.clientWidth, cv.clientHeight);
    this.chart(g, 6, 8, cv.clientWidth - 12, cv.clientHeight - 16, path, p.prev, ph === 'closed' ? q : undefined, (this.acc?.orders ?? []).filter((o) => o.code === code && o.tick !== undefined && o.limit !== null));
    (this.body.querySelector('.st-back') as HTMLElement).onclick = () => { this.pick = null; this.render(); };
    this.body.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => b.onclick = () => { this.lotMode = b.dataset.m === 'lot'; this.qty = 1; this.render(); });
    const input = this.body.querySelector('.st-qty input') as HTMLInputElement;
    input.onchange = () => { this.qty = Math.max(1, Math.min(this.lotMode ? 100 : 999, Math.floor(Number(input.value) || 1))); this.render(); };
    this.body.querySelectorAll<HTMLButtonElement>('.st-quick button').forEach((b) => b.onclick = () => { this.qty = Math.max(1, b.dataset.set === 'max' ? canBuy : canSell); this.render(); });
    this.body.querySelectorAll<HTMLButtonElement>('.st-qty button').forEach((b) => b.onclick = () => { this.qty = Math.max(1, Math.min(this.lotMode ? 100 : 999, this.qty + (b.dataset.q === '+' ? 1 : -1))); this.render(); });
    const bb = this.body.querySelector('.buy') as HTMLButtonElement | null, sb = this.body.querySelector('.sell') as HTMLButtonElement | null;
    if (bb) bb.onclick = () => void this.trade(code, 'buy', shares);
    if (sb) sb.onclick = () => void this.trade(code, 'sell', shares);
    // the reserved order form
    this.body.querySelectorAll<HTMLButtonElement>('[data-pt]').forEach((b) => b.onclick = () => { this.limitOn = b.dataset.pt === 'limit'; this.limitPx = this.limitOn ? this.limitPx ?? ref : null; this.render(); });
    // during the session: today's price, or a bid (it starts at today's price, to move from)
    this.body.querySelectorAll<HTMLButtonElement>('[data-bid]').forEach((b) => b.onclick = () => { this.bidOn = b.dataset.bid === '1'; this.limitPx = this.bidOn ? p.price : null; this.render(); });
    const base = ph === 'open' ? p.price : ref;
    const li = this.body.querySelector('.st-limit input') as HTMLInputElement | null;
    const clampL = (v: number) => Math.max(limitDown(ref, s.etf), Math.min(limitUp(ref, s.etf), roundTick(v, s.etf)));
    if (li) li.onchange = () => { this.limitPx = clampL(Number(li.value) || base); this.render(); };
    this.body.querySelectorAll<HTMLButtonElement>('[data-l]').forEach((b) => b.onclick = () => { const cur = this.limitPx ?? base; this.limitPx = clampL(cur + (b.dataset.l === '+' ? 1 : -1) * tickSize(cur, s.etf)); this.render(); });
    const pb = this.body.querySelector('.pbuy') as HTMLButtonElement | null, ps = this.body.querySelector('.psell') as HTMLButtonElement | null;
    const lim = () => (ph === 'open' ? this.limitPx ?? p.price : this.limitOn ? this.limitPx ?? ref : null);
    if (pb) pb.onclick = () => void this.reserve(code, 'buy', shares, lim());
    if (ps) ps.onclick = () => void this.reserve(code, 'sell', shares, lim());
  }

  /** a reserved order, for the next session's open */
  private async reserve(code: string, side: 'buy' | 'sell', qty: number, limit: number | null) {
    if (this.busy) return;
    this.busy = true; this.render();
    try {
      const r = await fetch('/api/stock/order', { method: 'POST', headers: this.hdrs(), credentials: 'same-origin', body: JSON.stringify({ guest: this.who.guest, name: this.who.name(), code, side, qty, limit }) }).then((x) => x.json());
      if (r.ok && r.fill) { this.acc = r.acc; this.who.cheer?.(); this.who.toast(`✅ 價格已經到了！直接以 ${priceText(r.fill.price)} ${side === 'buy' ? '買進' : '賣出'} ${STOCK_BY_CODE[code].name} ${fmt(qty)} 股`, 4000); }
      else if (r.ok && r.order.tick !== undefined) { this.acc = r.acc; this.who.toast(`📮 已出價${side === 'buy' ? '買進' : '賣出'} ${STOCK_BY_CODE[code].name} ${fmt(qty)} 股 ${priceText(limit!)} 元：價格${side === 'buy' ? '跌' : '漲'}到這裡就成交（今天收盤前）。可以在「庫存」取消`, 4500); }
      else if (r.ok) { this.acc = r.acc; this.who.toast(`📮 已預約${side === 'buy' ? '買進' : '賣出'} ${STOCK_BY_CODE[code].name} ${fmt(qty)} 股（${limit === null ? '開盤價' : `限價 ${priceText(limit)}`}），${r.order.for.slice(5).replace('-', '/')} 09:00 開盤時成交。可以在「庫存」取消`, 4500); }
      else this.who.toast(r.error ?? '預約失敗，再試一次', 3000);
    } catch { this.who.toast('連不上交易所，再試一次', 3000); }
    this.busy = false; this.render();
  }
  private async cancelOrder(id: string) {
    try {
      const r = await fetch('/api/stock/cancel', { method: 'POST', headers: this.hdrs(), credentials: 'same-origin', body: JSON.stringify({ guest: this.who.guest, name: this.who.name(), id }) }).then((x) => x.json());
      if (r.ok) { this.acc = r.acc; this.who.toast('已取消這筆預約單', 2000); } else this.who.toast(r.error ?? '取消失敗', 2500);
    } catch { this.who.toast('連不上交易所，再試一次', 3000); }
    this.render();
  }

  private async trade(code: string, side: 'buy' | 'sell', qty: number) {
    if (this.busy) return;
    this.busy = true; this.render();
    try {
      const r = await fetch('/api/stock/trade', { method: 'POST', headers: this.hdrs(), credentials: 'same-origin', body: JSON.stringify({ guest: this.who.guest, name: this.who.name(), code, side, qty }) }).then((x) => x.json());
      if (r.ok) {
        this.acc = r.acc;
        this.who.toast(`${side === 'buy' ? '買進' : '賣出'} ${STOCK_BY_CODE[code].name} ${fmt(qty)} 股，成交價 ${priceText(r.fill.price)}，${side === 'buy' ? '付出' : '收到'} ${fmt(r.fill.total)} 啾幣`, 3500);
        void this.refreshMe();
      } else this.who.toast(r.error ?? '下單失敗，再試一次', 3000);
    } catch { this.who.toast('連不上交易所，再試一次', 3000); }
    this.busy = false; this.render();
  }
}
