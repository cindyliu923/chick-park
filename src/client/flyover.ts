import * as THREE from 'three';

// 雞TA's opening flight: the camera on a smooth path over the real island (the sea, the swim
// beach, the night market, the Ferris wheel, down the main street), ending exactly where the
// character screen's camera sits, so it runs straight on into it. Each key: when (s), where the
// camera is, what it looks at.
export interface FlyKey { t: number; p: THREE.Vector3; look: THREE.Vector3 }
export class Flyover {
  private pos: THREE.CatmullRomCurve3; private look: THREE.CatmullRomCurve3;
  readonly length: number;
  constructor(private keys: FlyKey[]) {
    this.pos = new THREE.CatmullRomCurve3(keys.map((k) => k.p), false, 'centripetal');
    this.look = new THREE.CatmullRomCurve3(keys.map((k) => k.look), false, 'centripetal');
    this.length = keys[keys.length - 1].t;
  }
  /** where the camera is at time `s`, and what it looks at (eased in and out at each key a little) */
  at(s: number, pos: THREE.Vector3, look: THREE.Vector3) {
    const K = this.keys, n = K.length;
    s = Math.max(0, Math.min(this.length, s));
    let i = 0; while (i < n - 2 && s > K[i + 1].t) i++;
    const f = (s - K[i].t) / (K[i + 1].t - K[i].t || 1);
    // (a gentle ease only at the very start and end, steady flight between)
    const e = i === 0 ? f * f * (1.5 - 0.5 * f) : i === n - 2 ? 1 - (1 - f) ** 3 : f;
    const u = (i + Math.min(1, Math.max(0, e))) / (n - 1);
    this.pos.getPoint(u, pos); this.look.getPoint(u, look);
  }
}
