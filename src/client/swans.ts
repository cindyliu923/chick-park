import { SEA_Y, SWAN_BERTHS, SWAN_JETTY, SWAN_LAKE, SWAN_R, shoreLocal, wfAt } from '../shared/constants';

// The swan pedal boats, steered by whoever sits at the stick. Each player pedals their own boat on
// their own device and sends its position like walking; everyone else sees it where it's sent.
// A boat nobody is steering glides back to its berth (the attendant pulls it in and ties it up).
// Boats that touch rock, on every screen alike, because every screen sees the same two boats touch.

export interface Pose { x: number; z: number; ry: number }
export interface SwanView extends Pose { y: number; roll: number; pitch: number; speed: number }

const MAX = 1.6; // m/s, a brisk pedal
const angDiff = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export class SwanFleet {
  private disp: Pose[] = SWAN_BERTHS.map((b) => ({ ...b }));
  private rock = SWAN_BERTHS.map(() => ({ amp: 0, ph: 0, side: 1, last: 0 }));
  private speeds = SWAN_BERTHS.map(() => 0);
  /** your own boat's speed along its heading */
  private v = 0;
  views: SwanView[] = [];

  /** where boat k is drawn right now */
  pose(k: number): Pose { return this.disp[k]; }

  /** each frame: who steers which boat (null: nobody, so it heads home), and the shared clock */
  update(dt: number, now: number, pilots: (Pose | null)[]) {
    const k1 = 1 - Math.exp(-1.2 * dt);
    this.disp.forEach((d, k) => {
      const want = pilots[k] ?? SWAN_BERTHS[k], ox = d.x, oz = d.z;
      if (pilots[k]) { d.x = want.x; d.z = want.z; d.ry = want.ry; }
      else { d.x += (want.x - d.x) * k1; d.z += (want.z - d.z) * k1; d.ry += angDiff(d.ry, want.ry) * k1; }
      const sp = dt > 0 ? Math.hypot(d.x - ox, d.z - oz) / dt : 0;
      this.speeds[k] += (Math.min(sp, 3) - this.speeds[k]) * (1 - Math.exp(-4 * dt));
    });
    // two boats touching: both rock, rolled away from each other
    for (let i = 0; i < this.disp.length; i++) for (let j = i + 1; j < this.disp.length; j++) {
      const a = this.disp[i], b = this.disp[j], d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d > SWAN_R * 2 + 0.08) continue;
      const hit = Math.min(1, (this.speeds[i] + this.speeds[j]) / 1.5);
      if (hit > 0.15) { this.bump(i, hit, b, now); this.bump(j, hit, a, now); }
    }
    this.views = this.disp.map((d, k) => {
      const r = this.rock[k];
      r.amp *= Math.exp(-1.1 * dt); r.ph += dt * 4.2;
      const swell = Math.sin(now * 1.4 + k * 2.1);
      return {
        ...d, speed: this.speeds[k],
        y: SEA_Y + 0.12 + swell * 0.04 - r.amp * 0.15 * Math.abs(Math.sin(r.ph)),
        roll: r.amp * r.side * Math.sin(r.ph) + Math.sin(now * 1.1 + k) * 0.015,
        pitch: r.amp * 0.4 * Math.sin(r.ph * 0.8 + 1) + swell * 0.012 - Math.min(this.speeds[k], MAX) * 0.012, // bow lifts a touch under way
      };
    });
  }

  /** boat k knocked (0..1), from the side where `from` is */
  private bump(k: number, hit: number, from: { x: number; z: number }, now: number) {
    const r = this.rock[k];
    if (now - r.last < 0.6) return;
    r.last = now; r.amp = Math.max(r.amp, 0.06 + hit * 0.14); r.ph = 0;
    const d = this.disp[k], side = (from.x - d.x) * Math.cos(d.ry) - (from.z - d.z) * Math.sin(d.ry);
    r.side = side > 0 ? -1 : 1;
    this.onBump(k, hit);
  }
  /** a boat bumped something (for a sound, or a word from the attendant) */
  onBump: (k: number, hit: number) => void = () => {};

  /** start steering boat k: from rest */
  board() { this.v = 0; }

  /** your boat, one step: `dir` is where the stick points (on the ground, length 0..1). The boat
   *  turns toward it at a boat's pace and you pedal harder the more it already faces that way. */
  steer(k: number, dt: number, dir: { x: number; z: number }, now: number): Pose & { pedal: number } {
    const p = { ...this.disp[k] }, mag = Math.min(1, Math.hypot(dir.x, dir.z));
    let pedal = 0;
    if (mag > 0.1) {
      const want = Math.atan2(dir.x, dir.z), diff = angDiff(p.ry, want);
      // the rudder only bites when the boat is moving; at rest pedalling turns it slowly
      const rate = 0.45 + 0.75 * Math.min(1, Math.abs(this.v) / 0.9);
      p.ry += Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
      pedal = mag;
      this.v += 1.3 * mag * Math.max(0.2, Math.cos(diff)) * dt;
    }
    this.v -= this.v * 0.85 * dt; // water drag
    this.v = Math.max(-0.5, Math.min(MAX, this.v));
    p.x += Math.sin(p.ry) * this.v * dt; p.z += Math.cos(p.ry) * this.v * dt;
    // keep inside the ropes, off the jetty, clear of other boats; a knock sends you back a little
    let knock = 0;
    const L = SWAN_LAKE, J = SWAN_JETTY;
    let { r, l } = shoreLocal(p.x, p.z);
    const rr = Math.max(L.r0 + SWAN_R, Math.min(L.r1 - SWAN_R, r)), ll = Math.max(L.l0 + SWAN_R, Math.min(L.l1 - SWAN_R, l));
    if (rr !== r || ll !== l) { knock = Math.max(knock, Math.abs(this.v)); r = rr; l = ll; }
    // the jetty: a long post-and-plank box (with its tyres), the boat no nearer its middle than this
    const jr = Math.max(J.r0, Math.min(J.r1, r)), dl = l - J.l, dr = r - jr, dj = Math.hypot(dl, dr), min = J.hw + 0.1 + SWAN_R * 0.8;
    if (dj < min) { knock = Math.max(knock, Math.abs(this.v)); const f = dj > 1e-3 ? min / dj : 1; l = J.l + (dj > 1e-3 ? dl * f : min); r = jr + dr * f; }
    const w = wfAt(r, l); p.x = w.x; p.z = w.z;
    this.disp.forEach((o, j) => {
      if (j === k) return;
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = SWAN_R * 2;
      if (d < m && d > 1e-3) { p.x = o.x + (dx / d) * m; p.z = o.z + (dz / d) * m; knock = Math.max(knock, Math.abs(this.v)); }
    });
    if (knock > 0.25) { this.v *= -0.35; const r0 = this.rock[k]; if (now - r0.last > 0.6) { r0.last = now; r0.amp = Math.max(r0.amp, 0.05 + knock * 0.08); r0.ph = 0; r0.side = Math.random() < 0.5 ? 1 : -1; this.onBump(k, knock / MAX); } }
    else if (knock > 0) this.v *= 0.6;
    this.disp[k] = { x: p.x, z: p.z, ry: p.ry };
    return { ...p, pedal: Math.max(pedal * 0.7, Math.min(1, Math.abs(this.v) / MAX)) };
  }

  /** Pedalling home by itself: where the stick would point to bring boat k back alongside its
   *  berth (going round the end of the jetty first if it's on the other side), or null once it's
   *  there. */
  homeDir(k: number): { x: number; z: number } | null {
    const p = this.disp[k], b = SWAN_BERTHS[k], J = SWAN_JETTY;
    const here = shoreLocal(p.x, p.z), home = shoreLocal(b.x, b.z);
    if (Math.hypot(p.x - b.x, p.z - b.z) < 0.5) { this.v *= 0.5; return null; }
    let to = { x: b.x, z: b.z };
    // the other side of the jetty: out round its end first
    if (Math.sign(here.l - J.l) !== Math.sign(home.l - J.l) && here.r < J.r1 + SWAN_R + 1.5) {
      const w = wfAt(J.r1 + SWAN_R + 2.5, here.r < J.r1 + SWAN_R ? here.l : home.l); to = { x: w.x, z: w.z };
    }
    const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz);
    const ease = Math.min(1, d / 4); // slow down coming in
    return { x: (dx / d) * Math.max(0.35, ease), z: (dz / d) * Math.max(0.35, ease) };
  }

  /** how far boat k is from the jetty's planks (you can get off within reach of them) */
  fromJetty(k: number) {
    const { r, l } = shoreLocal(this.disp[k].x, this.disp[k].z), J = SWAN_JETTY;
    const jr = Math.max(J.r0, Math.min(J.r1 - 0.5, r));
    return Math.max(0, Math.hypot(l - J.l, r - jr) - J.hw);
  }
  /** where you step up onto the jetty from boat k */
  stepOff(k: number) {
    const { r, l } = shoreLocal(this.disp[k].x, this.disp[k].z), J = SWAN_JETTY;
    return wfAt(Math.max(J.r0 + 1, Math.min(J.r1 - 1, r)), J.l + Math.sign(l - J.l || 1) * 0.6);
  }
}
