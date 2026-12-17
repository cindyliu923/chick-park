import * as THREE from 'three';
import { ISLAND_RADIUS, groundHeight } from '../shared/constants';
import type { FX } from './fx';

// Clover on the lawns: low patches of white clover (three heart-shaped leaflets on a stem, each with
// a pale chevron, and a few round white flower heads). Each day five of the patches hide a
// four-leaf clover, a little taller and brighter, and it catches the light now and then. Pick one
// and it's yours: kept on this device (and your account, signed in), nothing is sent to the island.

const PATCHES = 48, STEMS = 38, LUCKY = 5;
const KEY = 'chick.clover';
/** 0..1 from a whole number, the same in every browser (whole-number arithmetic only), so friends
 *  looking for clovers on the same day are looking in the same places */
const hash = (n: number) => { let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
export interface CloverSave { total: number; day: number; got: number[] }

/** today, by the clock in Taiwan (from the shared clock, in seconds) */
export const cloverDay = (now: number) => Math.floor((now + 8 * 3600) / 86_400);

function load(): CloverSave {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (v && typeof v.total === 'number') return { total: v.total, day: v.day ?? 0, got: Array.isArray(v.got) ? v.got : [] }; } catch { /* */ }
  return { total: 0, day: 0, got: [] };
}
function save(s: CloverSave) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }

/** a leaflet: wider at its tip, with the little notch of a real clover leaf (unit length, along +x) */
function leafletShape() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.12, 0.5, 0.78, 0.88, 1.0, 0.42);
  s.quadraticCurveTo(1.06, 0.12, 0.88, 0);
  s.quadraticCurveTo(1.06, -0.12, 1.0, -0.42);
  s.bezierCurveTo(0.78, -0.88, 0.12, -0.5, 0, 0);
  return s;
}
/** the pale V across the middle of each leaflet */
function chevronShape() {
  const s = new THREE.Shape();
  s.moveTo(0.36, 0.42); s.lineTo(0.56, 0.02); s.lineTo(0.36, -0.42); s.lineTo(0.41, -0.42); s.lineTo(0.61, 0); s.lineTo(0.41, 0.42); s.lineTo(0.36, 0.42);
  return s;
}

export class Clovers {
  readonly spots: { x: number; z: number }[] = [];
  private luckyMesh: { stem: THREE.InstancedMesh; leaf: THREE.InstancedMesh; mark: THREE.InstancedMesh };
  private day = -1;
  private lucky: { i: number; x: number; z: number }[] = [];
  private got = new Set<number>();
  private glint = 0;

  constructor(scene: THREE.Scene, ok: (x: number, z: number) => boolean) {
    // the same patches for everyone: placed from a fixed seed
    let seed = 777;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let tries = 0; this.spots.length < PATCHES && tries < 4000; tries++) {
      const a = rnd() * Math.PI * 2, r = 9 + Math.sqrt(rnd()) * (ISLAND_RADIUS - 24), x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (!ok(x, z) || this.spots.some((p) => Math.hypot(p.x - x, p.z - z) < 7)) continue;
      this.spots.push({ x, z });
    }

    const leafG = new THREE.ShapeGeometry(leafletShape(), 3); leafG.rotateX(-Math.PI / 2);
    const markG = new THREE.ShapeGeometry(chevronShape(), 1); markG.translate(0, 0, 0.035); markG.rotateX(-Math.PI / 2);
    const stemG = new THREE.CylinderGeometry(0.012, 0.016, 1, 5).translate(0, 0.5, 0);
    const headG = new THREE.SphereGeometry(1, 8, 6);
    const leafM = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    const markM = new THREE.MeshLambertMaterial({ color: '#7fb05e', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const stemM = new THREE.MeshLambertMaterial({ color: '#6fa64a' });
    const headM = new THREE.MeshLambertMaterial({ color: '#fbf7ee' }), baseM = new THREE.MeshLambertMaterial({ color: '#e7cfc0' });

    const n = this.spots.length * STEMS;
    const stems = new THREE.InstancedMesh(stemG, stemM, n + this.spots.length * 3);
    const leaves = new THREE.InstancedMesh(leafG, leafM, n * 3), marks = new THREE.InstancedMesh(markG, markM, n * 3);
    const heads = new THREE.InstancedMesh(headG, headM, this.spots.length * 3), bases = new THREE.InstancedMesh(headG, baseM, this.spots.length * 3);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    let si = 0, li = 0, hi = 0;
    const tint = new THREE.Color();
    const leafAt = (mesh: THREE.InstancedMesh, mk: THREE.InstancedMesh, k: number, x: number, y: number, z: number, a: number, tilt: number, size: number) => {
      e.set(0, a, tilt, 'YXZ'); q.setFromEuler(e); m.compose(p.set(x, y, z), q, s.set(size, size, size));
      mesh.setMatrixAt(k, m); mk.setMatrixAt(k, m);
    };
    for (const sp of this.spots) {
      const gy = groundHeight(sp.x, sp.z);
      for (let k = 0; k < STEMS; k++) {
        // a loose round clump, thicker in the middle
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.95, x = sp.x + Math.sin(a) * r, z = sp.z + Math.cos(a) * r;
        const h = 0.04 + rnd() * 0.07 * (1 - r), lean = (rnd() - 0.5) * 0.3; // lowest at the edge of the mat
        e.set(lean, 0, (rnd() - 0.5) * 0.3); q.setFromEuler(e);
        stems.setMatrixAt(si++, m.compose(p.set(x, gy, z), q, s.set(1, h, 1)));
        const turn = rnd() * Math.PI * 2, size = 0.13 + rnd() * 0.06;
        tint.setHSL(0.29 + rnd() * 0.04, 0.62 + rnd() * 0.12, 0.17 + rnd() * 0.05);
        for (let j = 0; j < 3; j++) { leaves.setColorAt(li, tint); leafAt(leaves, marks, li++, x, gy + h, z, turn + (j / 3) * Math.PI * 2, 0.08 + rnd() * 0.14, size); }
      }
      // a couple of white flower heads standing above the leaves
      for (let k = 0; k < 3; k++) {
        const a = rnd() * Math.PI * 2, r = 0.15 + rnd() * 0.6, x = sp.x + Math.sin(a) * r, z = sp.z + Math.cos(a) * r, h = 0.2 + rnd() * 0.07;
        stems.setMatrixAt(si++, m.compose(p.set(x, gy, z), q.identity(), s.set(1, h, 1)));
        heads.setMatrixAt(hi, m.compose(p.set(x, gy + h + 0.035, z), q, s.set(0.055, 0.045, 0.055)));
        bases.setMatrixAt(hi++, m.compose(p.set(x, gy + h + 0.01, z), q, s.set(0.045, 0.03, 0.045)));
      }
    }
    for (const im of [stems, leaves, marks, heads, bases]) { im.count = im === stems ? si : im === heads || im === bases ? hi : li; im.computeBoundingSphere(); im.receiveShadow = true; scene.add(im); }

    // today's four-leaf clovers: a stem each, four leaflets, a shade brighter
    const luckyLeafM = new THREE.MeshLambertMaterial({ color: '#3b8f2e', side: THREE.DoubleSide });
    this.luckyMesh = {
      stem: new THREE.InstancedMesh(stemG, stemM, LUCKY),
      leaf: new THREE.InstancedMesh(leafG, luckyLeafM, LUCKY * 4),
      mark: new THREE.InstancedMesh(markG, markM, LUCKY * 4),
    };
    for (const im of Object.values(this.luckyMesh)) { im.count = 0; im.frustumCulled = false; scene.add(im); }
  }

  private place() {
    const L = this.luckyMesh, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    let k = 0;
    for (const c of this.lucky) {
      if (this.got.has(c.i)) continue;
      const gy = groundHeight(c.x, c.z), h = 0.15, turn = hash(c.i * 13 + this.day) * Math.PI;
      L.stem.setMatrixAt(k, m.compose(p.set(c.x, gy, c.z), q.identity(), s.set(1.1, h, 1.1)));
      for (let j = 0; j < 4; j++) {
        e.set(0, turn + (j / 4) * Math.PI * 2, 0.22, 'YXZ'); q.setFromEuler(e);
        m.compose(p.set(c.x, gy + h, c.z), q, s.set(0.19, 0.19, 0.19));
        L.leaf.setMatrixAt(k * 4 + j, m); L.mark.setMatrixAt(k * 4 + j, m);
      }
      k++;
    }
    L.stem.count = k; L.leaf.count = L.mark.count = k * 4;
    for (const im of Object.values(L)) im.instanceMatrix.needsUpdate = true;
  }

  /** each frame: a new day brings new clovers; a glint now and then on one near you */
  update(now: number, t: number, me: { x: number; z: number } | null, fx: FX) {
    const day = cloverDay(now);
    if (day !== this.day) {
      this.day = day;
      const picks = new Set<number>();
      for (let k = 0; picks.size < Math.min(LUCKY, this.spots.length) && k < 200; k++) picks.add(Math.floor(hash(day * 31 + k * 7) * this.spots.length));
      this.lucky = [...picks].map((i) => {
        const a = hash(day + i * 3) * Math.PI * 2, r = 0.2 + hash(day * 5 + i) * 0.5;
        return { i, x: this.spots[i].x + Math.sin(a) * r, z: this.spots[i].z + Math.cos(a) * r };
      });
      const sv = load(); this.got = new Set(sv.day === day ? sv.got : []);
      this.place();
    }
    // the ones not yet found catch the light: a sparkle every second or two, seen from across the lawn
    if (me && t > this.glint) {
      this.glint = t + 1.2 + Math.random() * 0.8;
      for (const c of this.lucky) {
        if (this.got.has(c.i) || Math.hypot(c.x - me.x, c.z - me.z) > 28) continue;
        const y = groundHeight(c.x, c.z);
        fx.spawn('✦', '#fff6a0', new THREE.Vector3(c.x, y + 0.45, c.z), new THREE.Vector3(0, 0.5, 0), 0.9, 0.6);
        if (Math.random() < 0.5) fx.spawn('✧', '#e8ffd0', new THREE.Vector3(c.x + (Math.random() - 0.5) * 0.5, y + 0.8, c.z + (Math.random() - 0.5) * 0.5), new THREE.Vector3(0, 0.4, 0), 0.8, 0.4);
      }
    }
  }

  /** how many of today's are found, and how many there are */
  progress() { return { got: this.got.size, of: this.lucky.length }; }
  /** how far the nearest one still to find is (Infinity if none left) */
  nearest(x: number, z: number) { let d = Infinity; for (const l of this.lucky) if (!this.got.has(l.i)) d = Math.min(d, Math.hypot(l.x - x, l.z - z)); return d; }

  /** today's, for testing (window.__chick.clovers) */
  today() { return { patches: this.spots.length, lucky: this.lucky.map((l) => ({ ...l, got: this.got.has(l.i) })) }; }

  /** a four-leaf clover at your feet, still there to pick */
  near(x: number, z: number) { return this.lucky.find((l) => !this.got.has(l.i) && Math.hypot(l.x - x, l.z - z) < 1.4) ?? null; }

  /** pick it: today's count and your total */
  pick(i: number, fx: FX) {
    const c = this.lucky.find((l) => l.i === i);
    if (!c || this.got.has(i)) return null;
    this.got.add(i);
    const sv = load(), today = sv.day === this.day ? sv.got : [];
    const next: CloverSave = { total: Math.min(99999, sv.total + 1), day: this.day, got: [...new Set([...today, i])] };
    save(next); this.place();
    for (let k = 0; k < 6; k++) fx.spawn(k % 2 ? '✨' : '🍀', '#7ed957', new THREE.Vector3(c.x, 0.6, c.z), new THREE.Vector3(Math.cos(k) * 0.5, 1.0, Math.sin(k) * 0.5), 1.4, 0.7);
    return { today: next.got.length, of: this.lucky.length, total: next.total };
  }
}
