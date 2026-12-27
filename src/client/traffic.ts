import * as THREE from 'three';
import { TOWN, TRAFFIC, TRAFFIC_CARS, TRAFFIC_ROUTE, groundHeight, trafficPhase, type Species, type Style } from '../shared/constants';
import { Chick } from './chick';
import { carModel } from './race';
import { mergeGroup } from './bake';
import type { FX } from './fx';

// The town's traffic, run on each player's own screen: a few cars with their drivers going round
// the cross street's loop (see TRAFFIC_ROUTE). They start where the shared clock puts them, so
// everyone sees them in about the same places; they stop at the crossing's lights (on the shared
// clock too) and for whatever is in their lane, and give a toot when someone stands in their way.
// Each car and its driver, who sits still at the wheel, is merged into a handful of draws.

const ACC = 3, BRAKE = 8; // m/s²
const HALF_L = 2.3, HALF_W = 1.12;
export interface Blocker { x: number; z: number; r: number; person?: boolean }

export class Traffic {
  readonly cars: { g: THREE.Group; s: number; v: number; x: number; z: number; ry: number; waited: number; tooted: number }[] = [];
  private pts: { x: number; z: number; s: number }[] = [];
  readonly L: number;
  private started = false;
  constructor(scene: THREE.Scene, fx: FX) {
    const curve = new THREE.CatmullRomCurve3(TRAFFIC_ROUTE.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    const sp = curve.getSpacedPoints(600); let s = 0;
    sp.forEach((p, i) => { if (i) s += p.distanceTo(sp[i - 1]); this.pts.push({ x: p.x, z: p.z, s }); });
    this.L = s;
    for (const def of TRAFFIC_CARS) {
      // the driver, seated and posed once, then car and driver merged (nothing on them moves)
      const c = new Chick({ species: def.driver.species as Species, style: def.driver.style as Style, color: def.driver.color, acc: 'none', name: '', npc: true });
      c.setVehicle(carModel(def.id, true)); c.car = true; c.activity = 'drive';
      for (let k = 0; k < 4; k++) c.update(0.05, k * 0.05, fx, new THREE.Vector3(0, 0, -1));
      (c as unknown as { tag: THREE.Object3D }).tag.visible = false;
      const g = new THREE.Group(); g.add(c.root); c.root.position.set(0, 0, 0); c.root.rotation.set(0, 0, 0);
      // (a character's parts are kept apart for animating; this one sits still, so let them merge)
      g.traverse((o) => { o.userData.dynamic = false; });
      mergeGroup(g); g.visible = false; scene.add(g);
      this.cars.push({ g, s: 0, v: 0, x: 0, z: 0, ry: 0, waited: 0, tooted: 0 });
    }
  }
  /** the point at distance s round the loop, and which way it faces */
  at(s: number) {
    const L = this.L; s = ((s % L) + L) % L;
    let lo = 0, hi = this.pts.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.pts[m].s <= s) lo = m; else hi = m; }
    const a = this.pts[lo], b = this.pts[Math.min(hi, this.pts.length - 1)], f = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    const n = this.pts[(lo + 3) % this.pts.length], p = this.pts[(lo - 3 + this.pts.length) % this.pts.length];
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, ry: Math.atan2(n.x - p.x, n.z - p.z) };
  }
  /** where each car is now (for walking into, and for other cars to give way to) */
  bodies() { return this.cars.map((c) => ({ x: c.x, z: c.z, ry: c.ry })); }
  /**
   * @param now shared clock, ms
   * @param blockers what's about (people, parked or driven cars as a few round lumps)
   * @param show whether anyone's near enough to see them
   * @param toot a car's horn, at (x, z)
   */
  update(dt: number, now: number, blockers: Blocker[], show: boolean, toot: (x: number, z: number) => void) {
    if (!this.started) {
      this.started = true;
      this.cars.forEach((c, k) => { c.s = ((now / 1000) * TRAFFIC.speed * 0.8 + (k * this.L) / this.cars.length) % this.L; const p = this.at(c.s); c.x = p.x; c.z = p.z; c.ry = p.ry; c.v = TRAFFIC.speed; });
    }
    const ph = trafficPhase(now).cross, X = TOWN.crossX, stopZ = TRAFFIC.stopFront;
    for (const c of this.cars) {
      const dx = Math.sin(c.ry), dz = Math.cos(c.ry);
      let room = 30, person = false;
      // anything in the lane ahead
      const look = (x: number, z: number, r: number, isPerson: boolean) => {
        const ox = x - c.x, oz = z - c.z, f = ox * dx + oz * dz, l = Math.abs(ox * dz - oz * dx);
        if (f > 0 && f < 30 && l < HALF_W + r + 0.35) { const d = f - HALF_L - r; if (d < room) { room = d; person = isPerson; } }
      };
      for (const b of blockers) look(b.x, b.z, b.r, !!b.person);
      for (const o of this.cars) if (o !== c) { look(o.x - Math.sin(o.ry) * 1.2, o.z - Math.cos(o.ry) * 1.2, 1.1, false); look(o.x + Math.sin(o.ry) * 1.2, o.z + Math.cos(o.ry) * 1.2, 1.1, false); }
      // the stop line, heading into the crossing on the cross street, unless the light lets it through
      if (Math.abs(c.x - X) < 3 && Math.abs(dz) > 0.8 && ph !== 0) {
        const front = c.z + dz * HALF_L, toLine = dz < 0 ? front - stopZ : -stopZ - front; // (north- or southbound)
        const brakeD = (c.v * c.v) / (2 * BRAKE * 0.6);
        if (toLine > -0.2 && (ph === 2 || toLine > brakeD)) room = Math.min(room, toLine);
      }
      const want = Math.min(TRAFFIC.speed, Math.sqrt(Math.max(0, 2 * BRAKE * 0.7 * (room - 1.0))));
      c.v = want > c.v ? Math.min(want, c.v + ACC * dt) : Math.max(want, c.v - BRAKE * dt);
      if (room < 1.2) c.v = 0;
      // someone standing in front of it a while: a polite toot
      if (c.v < 0.3 && person) { c.waited += dt; if (c.waited > 2 && now - c.tooted > 6000) { c.tooted = now; toot(c.x, c.z); } } else c.waited = 0;
      c.s = (c.s + c.v * dt) % this.L;
      const p = this.at(c.s); c.x = p.x; c.z = p.z; c.ry = p.ry;
      c.g.visible = show;
      if (show) { c.g.position.set(c.x, groundHeight(c.x, c.z), c.z); c.g.rotation.y = c.ry; }
    }
  }
}
