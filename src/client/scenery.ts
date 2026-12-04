import * as THREE from 'three';

// Painted scenery: far-off islands, lighthouses, boats and a whale on the horizon, and
// fluffy clouds drifting overhead. The pictures were painted with an image model
// (FLUX.2 [klein] 4B, Apache-2.0, on Cloudflare Workers AI) and cut out by hand; they live in /public/scenery.
// They're flat sprites that always face you, hazed toward the sky colour so they sit
// in the distance, and dimmed at night.

/** where each picture sits: compass angle (degrees), distance, width. Chosen to stay clear of
 *  the rooms built off the island (the gym floors, the halls), which are hidden but still there. */
const HORIZON: { a: number; r: number; w: number; pic: string; bob?: number; sail?: number }[] = [
  { a: 64, r: 300, w: 46, pic: 'island-palm' },
  { a: 74, r: 330, w: 50, pic: 'island-volcano' }, // behind the water park
  { a: 100, r: 175, w: 6, pic: 'sailboat', sail: 1 },
  { a: 130, r: 320, w: 30, pic: 'island-lighthouse' },
  { a: 160, r: 200, w: 9, pic: 'whale', bob: 1 },
  { a: 205, r: 330, w: 60, pic: 'island-palm' },
  { a: 245, r: 230, w: 9, pic: 'lighthouse' },
  { a: 280, r: 340, w: 40, pic: 'island-mountain' },
  { a: 300, r: 180, w: 5.5, pic: 'sailboat', sail: -1 },
  { a: 322, r: 310, w: 52, pic: 'island-palm' },
  { a: 342, r: 350, w: 32, pic: 'island-lighthouse' },
];
export class Scenery {
  readonly group = new THREE.Group();
  private far: { s: THREE.Sprite; a: number; r: number; y: number; bob?: number; sail?: number }[] = [];
  private clouds: { s: THREE.Sprite; speed: number }[] = [];
  private loader = new THREE.TextureLoader();
  private tex = new Map<string, { t: THREE.Texture | null; waiting: ((t: THREE.Texture) => void)[] }>();
  private tint = new THREE.Color();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    for (const h of HORIZON) {
      // islands sit low in the water (their painted dirt base goes under the sea), boats a little
      const s = this.sprite(h.pic, h.w, h.pic.startsWith('island') ? 0.02 : h.pic === 'lighthouse' ? 0.16 : 0.1);
      const y = h.pic === 'whale' ? -0.8 : h.r > 230 ? -0.6 : -0.5; // past the near sea, the open sea is a little lower
      this.far.push({ s, a: (h.a * Math.PI) / 180, r: h.r, y, bob: h.bob, sail: h.sail });
    }
    // a sky full of clouds, the same every visit
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 7; i++) {
      const s = this.sprite(`cloud-${i % 5}`, 30 + rnd() * 34, 0.5);
      (s.material as THREE.SpriteMaterial).opacity = 0.88;
      const a = (i / 7) * Math.PI * 2 + rnd() * 0.5, r = 130 + rnd() * 130;
      s.position.set(Math.cos(a) * r, 42 + rnd() * 38, Math.sin(a) * r);
      this.clouds.push({ s, speed: 0.5 + rnd() * 0.8 });
    }
  }

  private sprite(pic: string, width: number, anchorY: number) {
    const m = new THREE.SpriteMaterial({ transparent: true, fog: false, depthWrite: false, visible: false });
    const s = new THREE.Sprite(m);
    s.center.set(0.5, anchorY);
    this.group.add(s);
    // once the picture arrives, show it at its own shape
    const show = (t: THREE.Texture) => {
      const img = t.image as { width: number; height: number };
      s.scale.set(width, (width * img.height) / img.width, 1);
      m.map = t; m.visible = true; m.needsUpdate = true;
    };
    let entry = this.tex.get(pic);
    if (!entry) {
      entry = { t: null, waiting: [] };
      this.tex.set(pic, entry);
      const e = entry;
      this.loader.load(`/scenery/${pic}.webp`, (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        e.t = t; for (const f of e.waiting) f(t); e.waiting = [];
      });
    }
    if (entry.t) show(entry.t); else entry.waiting.push(show);
    return s;
  }

  /** `horizon` is the sky's colour at the horizon right now; `night` 0..1 */
  update(t: number, horizon: THREE.Color, night: number, indoors: boolean) {
    this.group.visible = !indoors;
    if (indoors) return;
    // far things take on the haze of the sky behind them, and darken after sunset
    this.tint.set('#ffffff').lerp(horizon, 0.42 + night * 0.3).multiplyScalar(1 - night * 0.62);
    for (const f of this.far) {
      const a = f.a + (f.sail ? Math.sin(t * 0.01) * 0.06 * f.sail + t * 0.002 * f.sail : 0);
      let y = f.y;
      if (f.bob) y = -3.2 + Math.max(0, Math.sin(t * 0.25)) * 3.0; // the whale comes up now and then
      f.s.position.set(Math.sin(a) * f.r, y, Math.cos(a) * f.r);
      (f.s.material as THREE.SpriteMaterial).color.copy(this.tint);
    }
    const cloudTint = this.tint.clone().lerp(new THREE.Color('#ffffff'), 0.5).lerp(new THREE.Color('#8a90c8'), night * 0.6);
    for (const c of this.clouds) {
      c.s.position.x += c.speed * 0.02;
      if (c.s.position.x > 260) c.s.position.x = -260;
      (c.s.material as THREE.SpriteMaterial).color.copy(cloudTint);
    }
  }
}
