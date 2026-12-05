import { ISLAND_RADIUS, PATHS, ROADS, TRAM, ZONES, type Zone } from '../shared/constants';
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
  onTravel: (z: Zone) => void = () => {};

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
    const g = this.base.getContext('2d')!, s = px / 2 / (ISLAND_RADIUS + 3), c = px / 2;
    const P = (x: number, z: number) => [c + x * s, c + z * s] as const;
    g.clearRect(0, 0, px, px);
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
      if (z.id === 'town' || z.id === 'nightmarket') continue; // drawn as streets
      g.fillStyle = z.floor; g.beginPath(); g.arc(...P(z.x, z.z), Math.max(3, z.r * s), 0, Math.PI * 2); g.fill();
    }
    this.labels = [];
    if (this.big) {
      // place names as little buttons: tap one to go there
      const fs = Math.max(11, Math.round(px / 38));
      g.font = `900 ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const tip = '點地點名稱就能直接過去', tw = g.measureText(tip).width + fs;
      const tipBox = { x: c, y: px * 0.06 + fs * 0.85, w: tw, h: fs * 1.7 };
      for (const z of ZONES) {
        const [x0, y0] = P(z.x, z.z);
        const w = g.measureText(z.name).width + fs * 0.9, h = fs * 1.6;
        // if it would cover another label, take the nearest free spot in any direction
        // (the hint banner across the top is kept clear too)
        const clash = (lx: number, ly: number) => Math.hypot(lx - c, ly - c) > c - w / 2 - 6 || [...this.labels, tipBox].some((l) => Math.abs(l.x - lx) < (l.w + w) / 2 + 2 && Math.abs(l.y - ly) < (l.h + h) / 2 + 1);
        let x = x0, y = y0;
        if (clash(x, y)) {
          let best: [number, number] | null = null, bestD = Infinity;
          for (let ring = 1; ring <= 6 && !best; ring++) for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2, cx = x0 + Math.cos(a) * ring * h * 0.9 * 1.6, cy = y0 + Math.sin(a) * ring * h * 0.9;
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

  draw(me: { x: number; z: number; ry: number } | null, others: { x: number; z: number }[]) {
    const now = performance.now();
    if (now - this.last < 120 || this.canvas.getClientRects().length === 0) return;
    this.last = now;
    this.layout();
    const g = this.ctx, px = this.size, s = px / 2 / (ISLAND_RADIUS + 3), c = px / 2;
    g.clearRect(0, 0, px, px);
    g.drawImage(this.base, 0, 0);
    g.fillStyle = '#ff7aa8';
    for (const o of others) { g.beginPath(); g.arc(c + o.x * s, c + o.z * s, px / 60, 0, Math.PI * 2); g.fill(); }
    if (me) {
      g.save();
      g.translate(c + me.x * s, c + me.z * s);
      g.rotate(-me.ry + Math.PI);
      const r = this.big ? px / 34 : px / 22; // smaller on the big map, so it does not hide the place names
      g.fillStyle = '#ffe066'; g.strokeStyle = '#4a3426'; g.lineWidth = px / 90;
      g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r, r); g.lineTo(-r, r); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }
}
