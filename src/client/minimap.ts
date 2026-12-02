import { ISLAND_RADIUS, PATHS, ROADS, TRAM, ZONES } from '../shared/constants';
import { FONT } from './fx';

// Corner map: tap to enlarge. The island is drawn once; players are drawn ~8 times a second.
export class Minimap {
  private base = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private big = false;
  private last = 0;
  private size = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    canvas.addEventListener('click', () => { this.big = !this.big; canvas.classList.toggle('big', this.big); this.size = 0; });
  }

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
    if (this.big) {
      g.font = `900 ${Math.max(11, Math.round(px / 34))}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = px / 90; g.strokeStyle = '#ffffff'; g.fillStyle = '#4a3426'; g.lineJoin = 'round';
      for (const z of ZONES) { const [x, y] = P(z.x, z.z); g.strokeText(z.name, x, y); g.fillText(z.name, x, y); }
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
      const r = px / 22;
      g.fillStyle = '#ffe066'; g.strokeStyle = '#4a3426'; g.lineWidth = px / 90;
      g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r, r); g.lineTo(-r, r); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }
}
