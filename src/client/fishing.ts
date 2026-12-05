import * as THREE from 'three';
import { markDynamic } from './bake';
import { softCone } from './soft';
import { DOCK, FISH_SPOTS, dockAt } from '../shared/constants';
import { Chick, INK, outline, toon } from './chick';
import { FONT, type FX } from './fx';
import type { Colliders } from './world';

// 啾啾釣魚碼頭: a wooden pier out over the sea. Sit on the edge, wait for the float to
// dip, and reel in at the right moment. What you catch goes in your own fish book.
// Fishing is all on your screen; others only see you cast, wait and celebrate.

export interface FishKind { id: string; name: string; stars: number; min: number; max: number; weight: number; night?: boolean; color: string; junk?: boolean }
export const FISH: FishKind[] = [
  { id: 'clown', name: '小丑魚', stars: 1, min: 8, max: 12, weight: 22, color: '#ff8a3c' },
  { id: 'puffer', name: '河豚', stars: 1, min: 15, max: 30, weight: 18, color: '#f2d38b' },
  { id: 'bream', name: '鯛魚', stars: 1, min: 20, max: 45, weight: 16, color: '#ff8fa3' },
  { id: 'mackerel', name: '竹筴魚', stars: 1, min: 15, max: 30, weight: 14, color: '#9fb8d6' },
  { id: 'star', name: '海星', stars: 2, min: 10, max: 25, weight: 8, color: '#ffb347' },
  { id: 'crab', name: '螃蟹', stars: 2, min: 8, max: 20, weight: 8, color: '#e8473f' },
  { id: 'octopus', name: '章魚', stars: 2, min: 30, max: 80, weight: 6, color: '#c97bd6' },
  { id: 'seahorse', name: '海馬', stars: 3, min: 5, max: 15, weight: 4, color: '#ffd447' },
  { id: 'tuna', name: '鮪魚', stars: 3, min: 80, max: 200, weight: 3, color: '#3b5bb5' },
  { id: 'lantern', name: '燈籠魚', stars: 3, min: 10, max: 25, weight: 6, night: true, color: '#7ee7d6' },
  { id: 'swordfish', name: '劍魚', stars: 4, min: 150, max: 300, weight: 1.5, color: '#5b8def' },
  { id: 'whaleshark', name: '鯨鯊', stars: 4, min: 400, max: 900, weight: 0.6, color: '#7f9fb8' },
  { id: 'boot', name: '舊靴子', stars: 0, min: 25, max: 30, weight: 6, color: '#8a5a3b', junk: true },
  { id: 'treasure', name: '寶箱', stars: 4, min: 40, max: 60, weight: 0.8, color: '#e2b23c' },
];

/** your fish book: how many of each and the biggest, kept on this device */
type Dex = Record<string, { n: number; best: number }>;
function loadDex(): Dex { try { return JSON.parse(localStorage.getItem('chick.fishdex') || '{}') as Dex; } catch { return {}; } }
function saveDex(d: Dex) { try { localStorage.setItem('chick.fishdex', JSON.stringify(d)); } catch { /* private mode */ } }

function label(text: string, w: number, h: number, bg: string, fg: string, size: number) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 128); c.height = Math.round(h * 128);
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#4a3426'; x.lineWidth = 8; x.strokeRect(4, 4, c.width - 8, c.height - 8);
  x.fillStyle = fg; x.font = `900 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2 + 4, c.width - 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
}

type Phase = 'off' | 'casting' | 'waiting' | 'bite' | 'done';

export class Fishing {
  /** a float and a line for everyone sitting on the pier, keyed by player id */
  private lines = new Map<string, { line: THREE.Line; bob: THREE.Mesh }>();
  private phase: Phase = 'off';
  private timer = 0;
  private mySpot: (typeof FISH_SPOTS)[number] | null = null;
  private fisherman: Chick;
  private greeted = -1e9;
  dex = loadDex();
  onCatch: (f: FishKind, size: number, isNew: boolean) => void = () => {};
  onMiss: (why: 'early' | 'late') => void = () => {};
  onBite: () => void = () => {};

  constructor(private scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
    // the pier: planks on posts, a railing along the shore end, lamps, and a sign
    const g = new THREE.Group(); scene.add(g); markDynamic(g);
    const ry = Math.atan2(DOCK.dir.x, DOCK.dir.z);
    const plankM = [toon('#c08d58'), toon('#b07a4a')];
    for (let t = -1; t < DOCK.len; t += 0.7) {
      const p = dockAt(t + 0.35), plank = new THREE.Mesh(new THREE.BoxGeometry(DOCK.w, 0.12, 0.62), plankM[Math.round(t / 0.7) & 1]);
      plank.position.set(p.x, 0.02, p.z); plank.rotation.y = ry; plank.receiveShadow = true; g.add(plank);
    }
    const postM = toon('#8a5a3b');
    for (let t = 1; t <= DOCK.len; t += 3.5) for (const s of [-1, 1]) {
      const p = dockAt(t, s * (DOCK.w / 2 + 0.05));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.6, 8), postM); post.position.set(p.x, -0.6, p.z); g.add(outline(post, 1.06));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 8), postM); cap.position.set(p.x, 0.2, p.z); g.add(cap);
    }
    // lamps at the far end, a ring buoy and a sign at the start
    for (const s of [-1, 1]) {
      const p = dockAt(DOCK.len - 0.5, s * (DOCK.w / 2 - 0.2));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 8), INK); pole.position.set(p.x, 1.2, p.z); g.add(pole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe9a8 })); lamp.position.set(p.x, 2.5, p.z); g.add(lamp);
      glow.push(new THREE.Vector3(p.x, 2.5, p.z));
    }
    const buoyP = dockAt(DOCK.len - 1.5, -(DOCK.w / 2 - 0.1));
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.1, 8, 20), toon('#ff5a4f')); buoy.position.set(buoyP.x, 0.7, buoyP.z); buoy.rotation.y = ry + Math.PI / 2; g.add(outline(buoy, 1.08));
    const sp = dockAt(-2.2, DOCK.w / 2 + 1.2);
    const sign = label('啾啾釣魚碼頭 🎣', 2.8, 0.7, '#fff6df', '#3b5bb5', 70); sign.position.set(sp.x, 1.8, sp.z); sign.rotation.y = ry; g.add(sign);
    for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6), postM); leg.position.set(sp.x + DOCK.side.x * s * 1.2, 0.9, sp.z + DOCK.side.z * s * 1.2); g.add(leg); }
    // keep you on the planks: low edges down both sides and across the far end
    const a = dockAt(-0.5, -DOCK.w / 2 - 0.25), b = dockAt(DOCK.len, -DOCK.w / 2 - 0.25), c = dockAt(-0.5, DOCK.w / 2 + 0.25), d = dockAt(DOCK.len, DOCK.w / 2 + 0.25);
    col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 0.1 }, { ax: c.x, az: c.z, bx: d.x, bz: d.z, r: 0.1 }, { ax: b.x, az: b.z, bx: d.x, bz: d.z, r: 0.1 });
    // the fisherman's hut on the sand, and the old penguin who runs it
    const hp = dockAt(-3, -(DOCK.w / 2 + 3.4));
    const hut = new THREE.Group(); hut.position.set(hp.x, 0, hp.z); hut.rotation.y = ry + Math.PI / 2; g.add(hut);
    hut.add(outline(new THREE.Mesh(new THREE.BoxGeometry(3, 2.2, 2.4), toon('#7fb3d6')), 1.03)).position.y = 1.1;
    const roof = outline(new THREE.Mesh(softCone(2.3, 1.1, 4), toon('#e8473f')), 1.04); roof.position.y = 2.75; roof.rotation.y = Math.PI / 4; hut.add(roof);
    const hutSign = label('漁具・魚圖鑑', 1.8, 0.45, '#ffffff', '#3b5bb5', 50); hutSign.position.set(0, 1.9, 1.22); hut.add(hutSign);
    for (let k = 0; k < 3; k++) { const fsh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), toon(['#ff8a3c', '#5b8def', '#ffd447'][k])); fsh.scale.set(1.8, 0.8, 0.5); fsh.position.set(-0.8 + k * 0.8, 1.3, 1.25); hut.add(fsh); }
    col.circles.push({ x: hp.x, z: hp.z, r: 1.8 });
    const fp = dockAt(-1.5, -(DOCK.w / 2 + 1.6));
    this.fisherman = new Chick({ species: 'penguin', style: 'mochi', color: '#34406a', acc: 'hat', name: '企鵝漁夫', npc: true });
    this.fisherman.root.position.set(fp.x, 0, fp.z); this.fisherman.root.rotation.y = ry + Math.PI / 2;
    this.fisherman.setInstrument('rod'); scene.add(this.fisherman.root);
    col.circles.push({ x: fp.x, z: fp.z, r: 0.7 });
  }

  /** start fishing from a spot (after the server lets you sit there) */
  start(spotId: string) {
    this.mySpot = FISH_SPOTS.find((f) => f.id === spotId) ?? null;
    this.phase = 'casting'; this.timer = 1.0;
  }
  stop() { this.phase = 'off'; this.mySpot = null; }
  get active() { return this.phase !== 'off'; }

  /** the big button's text */
  label() {
    if (this.phase === 'bite') return '收竿！';
    if (this.phase === 'casting' || this.phase === 'done') return '拋竿中…';
    return '等魚上鉤…';
  }

  /** the big button: reel in */
  press(night: boolean) {
    if (this.phase === 'bite') {
      const f = this.pick(night), size = Math.round(f.min + Math.random() ** 2 * (f.max - f.min));
      const had = this.dex[f.id];
      this.dex[f.id] = { n: (had?.n ?? 0) + 1, best: Math.max(had?.best ?? 0, size) };
      saveDex(this.dex);
      this.onCatch(f, size, !had);
      this.phase = 'done'; this.timer = 1.8;
    } else if (this.phase === 'waiting') {
      this.onMiss('early');
      this.timer += 2; // you scared them off a little
    }
  }

  private pick(night: boolean) {
    const pool = FISH.filter((f) => !f.night || night);
    let r = Math.random() * pool.reduce((a, f) => a + f.weight, 0);
    for (const f of pool) { r -= f.weight; if (r <= 0) return f; }
    return pool[0];
  }

  /** where a float sits for someone at a spot */
  private bobberAt(spotId: string | null) {
    const s = FISH_SPOTS.find((f) => f.id === spotId);
    if (!s) return null;
    return new THREE.Vector3(s.x + Math.sin(s.ry) * 3.4, -0.32, s.z + Math.cos(s.ry) * 3.4);
  }

  update(dt: number, t: number, fishers: { id: string; chick: Chick; spot: string | null; me: boolean }[], fx: FX, camDir: THREE.Vector3, me: { x: number; z: number } | null) {
    // my own fishing: cast, wait, bite, and back again
    if (this.phase !== 'off') {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.phase === 'casting' || this.phase === 'done') { this.phase = 'waiting'; this.timer = 4 + Math.random() * 8; }
        else if (this.phase === 'waiting') { this.phase = 'bite'; this.timer = 1.3; this.onBite(); }
        else if (this.phase === 'bite') { this.onMiss('late'); this.phase = 'waiting'; this.timer = 3 + Math.random() * 6; }
      }
    }
    // lines and floats for everyone fishing
    const seen = new Set<string>();
    const tip = new THREE.Vector3();
    for (const f of fishers) {
      const bob = this.bobberAt(f.spot);
      if (!bob || !f.chick.rodTip(tip)) continue;
      seen.add(f.id);
      let l = this.lines.get(f.id);
      if (!l) {
        const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
        const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffffff }));
        line.frustumCulled = false;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), toon('#ff5a4f')); b.add(outline(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), toon('#ffffff')), 1.0)).position.y = 0.09;
        this.scene.add(line, b); markDynamic(line, b);
        l = { line, bob: b }; this.lines.set(f.id, l);
      }
      // the float bobs; it dips hard when a fish bites (and ripples)
      const biting = f.me && this.phase === 'bite';
      const cast = f.me && this.phase === 'casting' ? 1 - Math.max(0, this.timer) : 1;
      bob.lerpVectors(tip.clone().setY(tip.y - 0.5), bob, Math.min(1, cast));
      bob.y += biting ? -0.18 + Math.sin(t * 30) * 0.06 : Math.sin(t * 2 + f.id.length) * 0.04;
      l.bob.position.copy(bob);
      const pos = l.line.geometry.attributes.position as THREE.BufferAttribute;
      const mid = tip.clone().lerp(bob, 0.5); mid.y -= 0.35;
      pos.setXYZ(0, tip.x, tip.y, tip.z); pos.setXYZ(1, mid.x, mid.y, mid.z); pos.setXYZ(2, bob.x, bob.y, bob.z); pos.needsUpdate = true;
      if (biting && Math.random() < dt * 6) fx.spawn('!', '#ffffff', bob.clone().add(new THREE.Vector3(0, 0.4, 0)), new THREE.Vector3(0, 0.6, 0), 0.5, 0.5);
    }
    for (const [id, l] of this.lines) if (!seen.has(id)) { this.scene.remove(l.line, l.bob); this.lines.delete(id); }
    // the fisherman greets you
    const fp = this.fisherman.root.position;
    if (me && Math.hypot(me.x - fp.x, me.z - fp.z) < 4 && t - this.greeted > 40) {
      this.greeted = t;
      const lines = ['坐在碼頭邊就能釣魚喔！', '浮標往下沉的時候，趕快收竿！', '晚上會有發光的燈籠魚喔', '聽說有人釣到過寶箱……'];
      this.fisherman.say(lines[Math.floor(Math.random() * lines.length)]); this.fisherman.playEmote('wave');
    }
    if (me && Math.hypot(me.x - fp.x, me.z - fp.z) < 40) this.fisherman.update(dt, t, fx, camDir);
  }
}
