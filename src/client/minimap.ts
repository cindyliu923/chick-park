import { CIRCUIT, FERRY, HOME_PLOTS, HOME_SIZE, ISLAND_RADIUS, PATHS, RACE_ARRIVE, ROADS, TRACK, TRAM, VILLAGE, ZONES, type Zone } from '../shared/constants';

/** the places on 小雞賽車場's own island, for its map */
const C = CIRCUIT;
export const CIRCUIT_ZONES: Zone[] = [
  { id: 'cferry', name: '⛴ 回遊樂園', x: FERRY.circuit.head.x, z: FERRY.circuit.head.z, r: 3, floor: '' },
  { id: 'pits', name: '🏎️ 車庫', x: C.x - 54, z: C.z + 62, r: 4, floor: '' },
  { id: 'stand', name: '看台', x: C.x + 20, z: C.z + 59, r: 4, floor: '' },
];
void RACE_ARRIVE;
/** and on 小雞村's islet */
const V = VILLAGE;
export const VILLAGE_ZONES: Zone[] = [
  { id: 'vgreen', name: '村子廣場', x: V.green.x, z: V.green.z, r: 3, floor: '' },
  { id: 'vlane', name: '村口', x: V.lane.x0 - 2, z: 0, r: 2, floor: '' },
  { id: 'vback', name: '回遊樂園（過橋）', x: V.bx0 + 2, z: 0, r: 2, floor: '' },
];
import { FONT } from './fx';

// Corner map: tap to enlarge. On the big map every place name is a button that takes you
// straight there. The island is drawn once; players are drawn ~8 times a second.
export class Minimap {
  private base = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private big = false;
  private last = 0;
  private size = 0;
  /** where each place name is drawn on the big map, in canvas pixels */
  private labels: { zone: Zone; x: number; y: number; w: number; h: number }[] = [];
  /** boxes the place names keep clear of (the direction tags) */
  private reserved: { x: number; y: number; w: number; h: number }[] = [];
  onTravel: (z: Zone) => void = () => {};
  /** who lives in 小雞村's houses as you see it (yours first, if you're signed in), for the map */
  private homes: ({ name: string; kind: string } | null)[] = [];
  /** where an errand sends you next (or nothing) */
  target: { x: number; z: number } | null = null;
  setHomes(list: ({ name: string; kind: string } | null)[]) {
    const key = (l: typeof list) => l.map((o) => (o ? o.kind + o.name : '')).join('|');
    if (key(list) !== key(this.homes)) { this.homes = list.slice(); this.size = 0; }
  }
  /** the houses with someone in them, as places to go: your own as 我的家 */
  private homeZones(): Zone[] {
    const out: Zone[] = [];
    HOME_PLOTS.forEach((h, i) => {
      const o = this.homes[i]; if (!o) return;
      out.push({ id: `home${i}`, name: o.kind === 'me' ? '🏠 我的家' : o.kind === 'spouse' ? `💍 ${o.name}家` : `${o.name}家`, x: h.x, z: h.z, r: 2, floor: '' });
    });
    return out;
  }
  /** which island the map shows: the park, or the circuit's (while you're over there) */
  private mode: 'main' | 'circuit' | 'village' = 'main';
  setMode(m: 'main' | 'circuit' | 'village') { if (m !== this.mode) { this.mode = m; this.size = 0; } }
  /** the map's middle (world) and its scale (pixels a metre) */
  private frame(px: number) { return this.mode === 'circuit' ? { cx: C.x, cz: C.z, s: px / 2 / (C.w / 2 + 14) } : this.mode === 'village' ? { cx: -146, cz: 0, s: px / 2 / 50 } : { cx: 0, cz: 0, s: px / 2 / (ISLAND_RADIUS + 3) }; }

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    canvas.addEventListener('click', (e) => this.tapAt(e.clientX, e.clientY));
    // a tap anywhere else folds the big map away (and does nothing else, so it can't walk you
    // off or press a button by accident); so does Esc
    let swallow = false;
    document.addEventListener('pointerdown', (e) => {
      if (!this.big || e.target === canvas) return;
      e.stopPropagation(); e.preventDefault(); swallow = true;
      // the round map's corners (and a label poking past its edge) still count as the map
      const r = canvas.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) this.tapAt(e.clientX, e.clientY);
      else this.setBig(false);
    }, true);
    document.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
    document.addEventListener('pointerup', () => setTimeout(() => (swallow = false), 400), true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.big) this.setBig(false); });
  }

  /** a tap on the map: on the big map, go to the place name nearest the finger (a little slack
   *  for fingers), then fold the map; on the small one, open it */
  private tapAt(clientX: number, clientY: number) {
    if (this.big) {
      const r = this.canvas.getBoundingClientRect(), k = this.size / (r.width || 1), px = (clientX - r.left) * k, py = (clientY - r.top) * k;
      let hit: (typeof this.labels)[number] | null = null, best = Infinity;
      for (const l of this.labels) {
        const d = Math.hypot(Math.max(0, Math.abs(px - l.x) - l.w / 2), Math.max(0, Math.abs(py - l.y) - l.h / 2));
        if (d < best) { best = d; hit = l; }
      }
      if (hit && best <= hit.h * 0.6) this.onTravel(hit.zone);
    }
    this.setBig(!this.big);
  }

  setBig(on: boolean) { this.big = on; this.canvas.classList.toggle('big', on); this.size = 0; }

  private layout() {
    const css = this.canvas.clientWidth || 132;
    const px = Math.round(css * Math.min(devicePixelRatio, 2));
    if (px === this.size) return;
    this.size = px;
    this.canvas.width = this.canvas.height = this.base.width = this.base.height = px;
    const g = this.base.getContext('2d')!, c = px / 2, { cx, cz, s } = this.frame(px);
    const P = (x: number, z: number) => [c + (x - cx) * s, c + (z - cz) * s] as const;
    g.clearRect(0, 0, px, px);
    this.reserved = [];
    // (your own home goes on the park's map too, out past the bridge)
    const mine = this.homeZones().find((z) => z.id === 'home0' && this.homes[0]?.kind === 'me');
    const zones = this.mode === 'circuit' ? CIRCUIT_ZONES : this.mode === 'village' ? [...this.homeZones(), ...VILLAGE_ZONES] : [...ZONES, ...(mine ? [{ ...mine, x: VILLAGE.bx0 + 1.5, z: 6 }] : [])];
    if (this.mode === 'circuit') this.circuitBase(g, px, P, s);
    else if (this.mode === 'village') this.villageBase(g, px, P, s);
    else {
    g.fillStyle = '#8fd3f0'; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f6e3b0'; g.beginPath(); g.arc(c, c, ISLAND_RADIUS * s, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#a8e48a'; g.beginPath(); g.arc(c, c, (ISLAND_RADIUS - 5.5) * s, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#f6e8c0'; g.lineCap = 'round';
    for (const [ax, az, bx, bz, w] of PATHS) {
      g.lineWidth = Math.max(2, w * s);
      g.beginPath(); g.moveTo(...P(ax, az)); g.lineTo(...P(bx, bz)); g.stroke();
    }
    g.strokeStyle = '#a8784a'; g.lineWidth = Math.max(1.5, px / 160);
    g.beginPath(); g.arc(c, c, TRAM.r * s, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#868d99';
    for (const [ax, az, bx, bz, w] of ROADS) {
      g.lineWidth = Math.max(2, w * s);
      g.beginPath(); g.moveTo(...P(ax, az)); g.lineTo(...P(bx, bz)); g.stroke();
    }
    for (const z of ZONES) {
      if (z.id === 'town' || z.id === 'nightmarket' || !z.floor) continue; // drawn as streets; (or a place on the open beach)
      g.fillStyle = z.floor; g.beginPath(); g.arc(...P(z.x, z.z), Math.max(3, z.r * s), 0, Math.PI * 2); g.fill();
    }
    // the bridge out to 小雞村, west off the beach
    g.strokeStyle = '#a8784a'; g.lineWidth = Math.max(3, V.bw * s); g.beginPath(); g.moveTo(...P(V.bx0 + 2, 0)); g.lineTo(...P(-200, 0)); g.stroke();
    // the ferry's jetty, and which way the circuit's island lies out at sea
    g.strokeStyle = '#a8784a'; g.lineWidth = Math.max(2, 2.5 * s); g.beginPath(); g.moveTo(...P(FERRY.main.head.x, FERRY.main.head.z)); g.lineTo(...P(FERRY.main.end.x, FERRY.main.end.z)); g.stroke();
    if (this.big) {
      const a = Math.atan2(C.z, C.x), fs = Math.max(10, Math.round(px / 44)), rx = c + Math.cos(a) * (c - fs * 1.6), ry = c + Math.sin(a) * (c - fs * 1.6);
      g.save(); g.translate(rx, ry); g.font = `900 ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(30,79,154,0.9)'; const t = '⛴ 賽車島在這方向', tw = g.measureText(t).width + fs; g.beginPath(); g.roundRect(-tw / 2, -fs * 0.8, tw, fs * 1.6, fs * 0.8); g.fill(); this.reserved.push({ x: rx, y: ry, w: tw, h: fs * 1.6 });
      g.fillStyle = '#fff'; g.fillText(t, 0, 1); g.restore();
    }
    }
    this.labels = [];
    if (this.big) {
      // place names as little buttons: tap one to go there
      const fs = Math.max(11, Math.round(px / 38));
      g.font = `900 ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const tip = '點地點名稱就能直接過去', tw = g.measureText(tip).width + fs;
      const tipBox = { x: c, y: px * 0.06 + fs * 0.85, w: tw, h: fs * 1.7 };
      for (const z of zones) {
        const [x0, y0] = P(z.x, z.z);
        const w = g.measureText(z.name).width + fs * 0.9, h = fs * 1.6;
        // if it would cover another label, take the nearest free spot in any direction
        // (the hint banner across the top is kept clear too)
        const clash = (lx: number, ly: number) => Math.hypot(lx - c, ly - c) > c - w / 2 - 6 || [...this.labels, ...this.reserved, tipBox].some((l) => Math.abs(l.x - lx) < (l.w + w) / 2 + 2 && Math.abs(l.y - ly) < (l.h + h) / 2 + 1);
        let x = x0, y = y0;
        if (clash(x, y)) {
          let best: [number, number] | null = null, bestD = Infinity;
          for (let ring = 1; ring <= 10 && !best; ring++) for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2, cx = x0 + Math.cos(a) * ring * h * 0.9 * 1.6, cy = y0 + Math.sin(a) * ring * h * 0.9;
            if (clash(cx, cy)) continue;
            const d = Math.hypot(cx - x0, cy - y0); if (d < bestD) { bestD = d; best = [cx, cy]; }
          }
          if (best) [x, y] = best;
        }
        // never let a label hang past the round edge, where it can't be tapped
        const out = Math.hypot(x - c, y - c) - (c - Math.hypot(w / 2, h / 2) - 4);
        if (out > 0) { const d = Math.hypot(x - c, y - c); x -= ((x - c) / d) * out; y -= ((y - c) / d) * out; }
        // a dot where the place really is, and a short line to the label if it had to move
        g.fillStyle = '#4a3426'; g.beginPath(); g.arc(x0, y0, Math.max(2.5, px / 220), 0, Math.PI * 2); g.fill();
        if (x !== x0 || y !== y0) { g.strokeStyle = 'rgba(74,52,38,0.7)'; g.lineWidth = Math.max(1, px / 400); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke(); }
        g.fillStyle = 'rgba(255,255,255,0.92)'; g.strokeStyle = '#4a3426'; g.lineWidth = Math.max(1.5, px / 260);
        g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h / 2); g.fill(); g.stroke();
        g.fillStyle = '#4a3426'; g.fillText(z.name, x, y + 1);
        this.labels.push({ zone: z, x, y, w, h });
      }
      g.font = `900 ${fs}px ${FONT}`;
      g.fillStyle = 'rgba(74,52,38,0.85)'; g.beginPath(); g.roundRect(c - tw / 2, px * 0.06, tw, fs * 1.7, fs * 0.85); g.fill();
      g.fillStyle = '#ffffff'; g.fillText(tip, c, px * 0.06 + fs * 0.88);
    }
    g.strokeStyle = '#4a3426'; g.lineWidth = Math.max(2, px / 70);
    g.beginPath(); g.arc(c, c, c - g.lineWidth / 2, 0, Math.PI * 2); g.stroke();
  }

  /** 小雞村's islet: sand and grass, the lane with the eight houses either side, the green at the
   *  far end, the bridge back to the park */
  private villageBase(g: CanvasRenderingContext2D, px: number, P: (x: number, z: number) => readonly [number, number], s: number) {
    const c = px / 2;
    g.fillStyle = '#8fd3f0'; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
    // (the edge of the park's island, off to the east)
    g.fillStyle = '#f6e3b0'; g.beginPath(); g.arc(...P(0, 0), ISLAND_RADIUS * s, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#a8e48a'; g.beginPath(); g.arc(...P(0, 0), (ISLAND_RADIUS - 5.5) * s, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f6e3b0'; g.beginPath(); g.arc(...P(V.x, V.z), V.R * s, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#a8e48a'; g.beginPath(); g.arc(...P(V.x, V.z), V.grass * s, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#a8784a'; g.lineWidth = V.bw * s; g.beginPath(); g.moveTo(...P(V.bx0 + 3, 0)); g.lineTo(...P(V.bx1, 0)); g.stroke();
    g.strokeStyle = '#efe2c4'; g.lineWidth = V.lane.w * s; g.beginPath(); g.moveTo(...P(V.lane.x0, 0)); g.lineTo(...P(V.lane.x1, 0)); g.stroke();
    g.fillStyle = '#efe2c4'; g.beginPath(); g.arc(...P(V.green.x, V.green.z), V.green.r * s, 0, Math.PI * 2); g.fill();
    for (const h of HOME_PLOTS) {
      // each house behind its garden, its roof in a warm colour; its number at the gate
      const [x, y] = P(h.x - HOME_SIZE.w / 2, h.z - HOME_SIZE.d / 2);
      g.fillStyle = ['#e8846b', '#7fb3d9', '#f0c35a', '#9ccf8c'][h.i % 4]; g.strokeStyle = '#4a3426'; g.lineWidth = Math.max(1, px / 300);
      g.beginPath(); g.roundRect(x, y, HOME_SIZE.w * s, HOME_SIZE.d * s, 2); g.fill(); g.stroke();
      const fs = Math.max(9, Math.round(px / 50)); g.font = `900 ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#4a3426';
      if (!this.homes[h.i]) g.fillText(String(h.i + 1), ...P(h.x, h.z));
      else if (this.homes[h.i]?.kind === 'me') { g.strokeStyle = '#ff5a8a'; g.lineWidth = Math.max(2, px / 160); g.beginPath(); g.roundRect(x - 2, y - 2, HOME_SIZE.w * s + 4, HOME_SIZE.d * s + 4, 4); g.stroke(); }
    }
  }

  /** 小雞賽車場's island: sand and grass, the track, the garages and the stand, the ferry's jetty */
  private circuitBase(g: CanvasRenderingContext2D, px: number, P: (x: number, z: number) => readonly [number, number], s: number) {
    const c = px / 2;
    g.fillStyle = '#8fd3f0'; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
    const rr = (w: number, d: number, r: number, col: string) => { const [x, y] = P(C.x - w / 2, C.z - d / 2); g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w * s, d * s, r * s); g.fill(); };
    rr(C.w + 10, C.d + 10, 48, '#f6e3b0'); rr(C.w - 6, C.d - 6, 42, '#a8e48a');
    const loop = () => { g.beginPath(); TRACK.pts.forEach((q, i) => { const [x, y] = P(C.x + q.x, C.z + q.z); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
    g.lineJoin = 'round'; g.strokeStyle = '#ffffff'; g.lineWidth = (C.width + 1.4) * s; loop(); g.stroke();
    g.strokeStyle = '#6b6f78'; g.lineWidth = C.width * s; loop(); g.stroke();
    const rect = (x: number, z: number, w: number, d: number, col: string) => { const [a, b] = P(C.x + x - w / 2, C.z + z - d / 2); g.fillStyle = col; g.fillRect(a, b, w * s, d * s); };
    rect(-54, 65.5, 34, 9, '#f4f4f1'); rect(-54, 61.2, 34, 0.8, '#3b6fd8'); // the garages
    rect(20, 59, 46, 7, '#e8473f'); // the stand
    g.strokeStyle = '#a8784a'; g.lineWidth = Math.max(2, 2.5 * s); g.beginPath(); g.moveTo(...P(FERRY.circuit.head.x, FERRY.circuit.head.z)); g.lineTo(...P(FERRY.circuit.end.x, FERRY.circuit.end.z)); g.stroke();
    if (this.big) {
      // which way the park is, back across the sea
      const an = Math.atan2(-C.z, -C.x), fs = Math.max(10, Math.round(px / 44)), rx = c + Math.cos(an) * (c - fs * 1.6), ry = c + Math.sin(an) * (c - fs * 1.6);
      g.save(); g.translate(rx, ry); g.font = `900 ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(30,79,154,0.9)'; const t = '⛴ 小雞遊樂園在這方向', tw = g.measureText(t).width + fs; g.beginPath(); g.roundRect(-tw / 2, -fs * 0.8, tw, fs * 1.6, fs * 0.8); g.fill(); this.reserved.push({ x: rx, y: ry, w: tw, h: fs * 1.6 });
      g.fillStyle = '#fff'; g.fillText(t, 0, 1); g.restore();
    }
  }

  draw(me: { x: number; z: number; ry: number } | null, others: { x: number; z: number }[]) {
    const now = performance.now();
    if (now - this.last < 120 || this.canvas.getClientRects().length === 0) return;
    this.last = now;
    this.layout();
    const g = this.ctx, px = this.size, c = px / 2, { cx, cz, s } = this.frame(px);
    g.clearRect(0, 0, px, px);
    g.drawImage(this.base, 0, 0);
    g.fillStyle = '#ff7aa8';
    for (const o of others) { g.beginPath(); g.arc(c + (o.x - cx) * s, c + (o.z - cz) * s, px / 60, 0, Math.PI * 2); g.fill(); }
    // an errand's next stop: a red pin, its rings pulsing (kept to the map's edge if it's off it)
    if (this.target && this.mode === 'main') {
      let tx = c + (this.target.x - cx) * s, ty = c + (this.target.z - cz) * s;
      const d = Math.hypot(tx - c, ty - c), lim = c - px / 14; if (d > lim) { tx = c + ((tx - c) / d) * lim; ty = c + ((ty - c) / d) * lim; }
      const r = px / (this.big ? 40 : 26), k = (now % 1200) / 1200;
      g.strokeStyle = `rgba(232,64,64,${0.8 * (1 - k)})`; g.lineWidth = px / 120; g.beginPath(); g.arc(tx, ty, r * (1 + k * 1.6), 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#e84040'; g.strokeStyle = '#ffffff'; g.lineWidth = px / 110;
      g.beginPath(); g.moveTo(tx, ty); g.arc(tx, ty - r * 1.5, r, Math.PI * 0.8, Math.PI * 0.2); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(tx, ty - r * 1.5, r * 0.38, 0, Math.PI * 2); g.fill();
    }
    if (me) {
      g.save();
      g.translate(c + (me.x - cx) * s, c + (me.z - cz) * s);
      g.rotate(-me.ry + Math.PI);
      const r = this.big ? px / 34 : px / 22; // smaller on the big map, so it does not hide the place names
      g.fillStyle = '#ffe066'; g.strokeStyle = '#4a3426'; g.lineWidth = px / 90;
      g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r, r); g.lineTo(-r, r); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }
}
