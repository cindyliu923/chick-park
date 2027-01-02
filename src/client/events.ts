import * as THREE from 'three';

// 夜市煙火: shells going up from behind the night market and bursting over it, for the quarter of
// an hour it's on. Six bursts of points in flight at a time, drawn only while the show is on.
export class Fireworks {
  private bursts: { pts: THREE.Points; pos: Float32Array; vel: Float32Array; mat: THREE.PointsMaterial; age: number; wait: number }[] = [];
  private on = false;
  constructor(scene: THREE.Scene, private at: { x: number; z: number }) {
    const P = 110;
    // each spark a soft round glow, bright in the middle (points are squares without one)
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d')!;
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    const spark = new THREE.CanvasTexture(c);
    for (let k = 0; k < 6; k++) {
      const pos = new Float32Array(P * 3), vel = new Float32Array(P * 3);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ size: 0.9, map: spark, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.visible = false; scene.add(pts);
      this.bursts.push({ pts, pos, vel, mat, age: 99, wait: k * 0.5 });
    }
  }
  /** `show`: the show is on now */
  update(dt: number, show: boolean) {
    if (!show && !this.on) return;
    let live = false;
    for (const b of this.bursts) {
      b.age += dt;
      if (b.age > 2.4) {
        b.pts.visible = false;
        if (!show) continue;
        b.wait -= dt; if (b.wait > 0) continue;
        // burst somewhere over the market, high up: round, in one colour, a few bigger ones
        // (high over the market and out towards the sea beyond it, never right on top of you)
        const cx = this.at.x + (Math.random() - 0.5) * 30, cy = 30 + Math.random() * 14, cz = this.at.z - 14 - Math.random() * 16;
        b.mat.color.setHSL(Math.random(), 0.95, 0.62); b.mat.size = Math.random() < 0.3 ? 1.3 : 0.9;
        const sp0 = 7 + Math.random() * 4, n = b.pos.length / 3;
        for (let i = 0; i < n; i++) {
          const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u), sp = sp0 * (0.92 + Math.random() * 0.08);
          b.pos.set([cx, cy, cz], i * 3); b.vel.set([s * Math.cos(th) * sp, u * sp, s * Math.sin(th) * sp], i * 3);
        }
        b.age = 0; b.wait = 0.4 + Math.random() * 1.6; b.pts.visible = true;
      }
      if (!b.pts.visible) continue;
      live = true;
      for (let i = 0; i < b.pos.length; i += 3) {
        b.vel[i + 1] -= 5 * dt; b.vel[i] *= 0.982; b.vel[i + 1] *= 0.982; b.vel[i + 2] *= 0.982;
        b.pos[i] += b.vel[i] * dt; b.pos[i + 1] += b.vel[i + 1] * dt; b.pos[i + 2] += b.vel[i + 2] * dt;
      }
      b.mat.opacity = Math.max(0, 1 - (b.age / 2.4) ** 1.6);
      b.pts.geometry.attributes.position.needsUpdate = true;
    }
    this.on = show || live;
  }
}
