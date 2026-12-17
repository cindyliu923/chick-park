import * as THREE from 'three';

// Game feel: the little things that make a hit land, a goal feel good, a win feel like a win.
// The layers, as action games stack them: the moment freezes on impact (hit stop), the one hit
// flashes white and is knocked back, the camera shakes, sparks and a star burst at the point
// of contact, the swing leaves an arc, and a number jumps out. A finishing blow gets the lot,
// a longer freeze and a stretch of slow motion. Everything here is cheap: a few sprites at once.

let starTex: THREE.CanvasTexture | null = null, arcTex: THREE.CanvasTexture | null = null;
function star() {
  if (starTex) return starTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  // a cartoon burst to match the toon look: a yellow star with a white heart and an ink edge, so
  // it reads on a white rabbit or a pale floor as well as on the dark
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 60); g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#fff3a0'); g.addColorStop(1, '#ffc23a');
  x.fillStyle = g; x.strokeStyle = 'rgba(74,52,38,.85)'; x.lineWidth = 5; x.lineJoin = 'round';
  // an eight-pointed burst: long spikes on the axes, short ones between
  x.beginPath();
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, r = k % 2 ? 16 : k % 4 === 0 ? 60 : 38; const px = 64 + Math.cos(a) * r, py = 64 + Math.sin(a) * r; if (k) x.lineTo(px, py); else x.moveTo(px, py); }
  x.closePath(); x.fill(); x.stroke();
  starTex = new THREE.CanvasTexture(c); starTex.colorSpace = THREE.SRGBColorSpace; return starTex;
}
function arc() {
  if (arcTex) return arcTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(255,214,90,0)'); g.addColorStop(0.6, 'rgba(255,226,120,.8)'); g.addColorStop(1, 'rgba(255,250,220,1)');
  x.fillStyle = g; x.fillRect(0, 4, 256, 24);
  const e = x.createLinearGradient(0, 0, 256, 0); e.addColorStop(0, 'rgba(74,52,38,0)'); e.addColorStop(1, 'rgba(74,52,38,.7)'); x.fillStyle = e; x.fillRect(0, 2, 256, 3); x.fillRect(0, 27, 256, 3);
  arcTex = new THREE.CanvasTexture(c); arcTex.colorSpace = THREE.SRGBColorSpace; return arcTex;
}

interface Live { o: THREE.Object3D; t: number; life: number; tick: (u: number) => void }

export class Juice {
  private live: Live[] = [];
  private freezeUntil = 0;
  private slowUntil = 0;
  private slowK = 1;
  shakeK = 0;
  constructor(private scene: THREE.Scene) {}

  /** how fast the world runs this frame (1 normal; near 0 during a hit stop) */
  scale(now = performance.now()) {
    if (now < this.freezeUntil) return 0.04;
    if (now < this.slowUntil) return this.slowK;
    return 1;
  }
  /** freeze the moment of impact for a few frames */
  hitStop(ms: number) { this.freezeUntil = Math.max(this.freezeUntil, performance.now() + ms); }
  /** everything runs slow for a while (a knockout, a winning shot) */
  slowmo(k: number, ms: number) { this.slowK = k; this.slowUntil = Math.max(this.slowUntil, performance.now() + ms); }
  /** no screen shake at all (comfort mode, for anyone it makes queasy) */
  calm = false;
  shake(k: number) { if (!this.calm) this.shakeK = Math.max(this.shakeK, k); }

  /** a bright star burst where something hit */
  spark(at: THREE.Vector3, size = 1, color = '#ffffff') {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: star(), color, transparent: true, depthWrite: false, depthTest: false }));
    sp.position.copy(at); sp.renderOrder = 12; sp.material.rotation = Math.random() * Math.PI; this.scene.add(sp);
    this.add(sp, 0.22, (u) => { const s = size * (0.4 + u * 1.2); sp.scale.set(s, s, 1); sp.material.opacity = 1 - u * u; });
  }
  /** a ring of light that spreads out on the ground or in the air (a goal, a pop, a landing) */
  ring(at: THREE.Vector3, color = '#ffffff', size = 1.6, flat = true) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(at); if (flat) m.rotation.x = -Math.PI / 2; m.renderOrder = 11; this.scene.add(m);
    this.add(m, 0.45, (u) => { const s = size * (0.2 + u); m.scale.set(s, s, s); (m.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.8; });
  }
  /** the arc a swing leaves in the air, in front of `who` (side: +1 right to left, -1 the other way) */
  swing(who: THREE.Object3D, side = 1, y = 1.3, radius = 1.0, color = '#ffffff') {
    const geo = new THREE.RingGeometry(radius * 0.8, radius, 24, 1, -0.9, 1.8);
    // the bright end where the blow lands, fading back along the arc
    const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const a = Math.atan2(pos.getY(i), pos.getX(i)); uv.setXY(i, side > 0 ? (a + 0.9) / 1.8 : 1 - (a + 0.9) / 1.8, 0.5); }
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: arc(), color, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide })); m.renderOrder = 11;
    const g = new THREE.Group(); g.add(m); m.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); m.position.z = 0.1; // (the arc faces forward, +z)
    g.position.copy(who.position); g.position.y += y; g.rotation.y = who.rotation.y; this.scene.add(g);
    this.add(g, 0.16, (u) => { (m.material as THREE.MeshBasicMaterial).opacity = 1 - u; m.rotation.z = -Math.PI / 2 + side * (u - 0.5) * 0.6; });
  }

  /** (testing) how many times longer effects last, to catch them in a screenshot */
  lifeK = 1;
  private add(o: THREE.Object3D, life: number, tick: (u: number) => void) {
    tick(0);
    this.live.push({ o, t: 0, life: life * this.lifeK, tick });
    if (this.live.length > 40) this.drop(this.live.shift()!); // (never a pile of them)
  }
  private drop(l: Live) { l.o.removeFromParent(); l.o.traverse((q) => { const m = q as THREE.Mesh; m.geometry?.dispose?.(); (m.material as THREE.Material | undefined)?.dispose?.(); }); }

  /** each frame, on real time (effects keep moving through a hit stop) */
  update(realDt: number) {
    for (const l of [...this.live]) {
      l.t += realDt; const u = Math.min(1, l.t / l.life); l.tick(u);
      if (u >= 1) { this.drop(l); this.live.splice(this.live.indexOf(l), 1); }
    }
  }
}
