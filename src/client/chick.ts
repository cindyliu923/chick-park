import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Accessory, Activity, Species, Style } from '../shared/constants';
import { ALCOHOL, BOULDER, ITEMS, SWIMWEAR } from '../shared/constants';
import { BITES, eatPlan, eatTick, setLeft, type EatPlan } from './eating';
import { buildItem, mouthPoint } from './items';
import { heldModel } from './instruments';
import { gloveModel } from './boxing';
import { FX, chatBubble, nameTag } from './fx';
import { mergeGroup } from './bake';

// ---------------------------------------------------------------------------
// Shared materials and geometry
// ---------------------------------------------------------------------------
const ramp = new THREE.DataTexture(new Uint8Array([165, 215, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;
export const toon = (c: THREE.ColorRepresentation, o: THREE.MeshToonMaterialParameters = {}) => {
  const m = new THREE.MeshToonMaterial({ color: c, gradientMap: ramp, ...o });
  m.userData.plain = true; // one of many look-alikes: the baker may merge meshes that share its look
  return m;
};
/** a material whose colour changes while the game runs (night glow, flicker): never shared */
export function live<T extends THREE.Material>(m: T): T { m.userData.plain = false; return m; }
export const INK = new THREE.MeshBasicMaterial({ color: 0x3b2a20 });
export const OUT = new THREE.MeshBasicMaterial({ color: 0x4a3426, side: THREE.BackSide });
const WHITE = new THREE.MeshBasicMaterial({ color: 0xffffff });
const EYE = new THREE.MeshBasicMaterial({ color: 0x2b1d14 });
const BLUSH = new THREE.MeshBasicMaterial({ color: 0xff8fa3, transparent: true, opacity: 0.6, depthWrite: false });
// (the other animals' blush: pink in the middle, fading out to nothing at its edge)
const SOFT_BLUSH = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,120,150,0.85)'); g.addColorStop(0.55, 'rgba(255,135,160,0.55)'); g.addColorStop(1, 'rgba(255,150,170,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  // and three little strokes across it, as a blush is drawn
  x.strokeStyle = 'rgba(235,90,120,0.55)'; x.lineWidth = 2.2; x.lineCap = 'round';
  for (const dx of [-9, 0, 9]) { x.beginPath(); x.moveTo(32 + dx - 3, 36); x.lineTo(32 + dx + 3, 28); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
})();
/** the warm brown low in each eye, under the sparkles, that gives it depth */
const IRIS = new THREE.MeshBasicMaterial({ color: 0x6e4630 });
// (the panda's and penguin's eyes are a cool dark grey-blue inside, the rabbit's a rosy brown)
const IRIS_COOL = new THREE.MeshBasicMaterial({ color: 0x4d5566 }), IRIS_ROSE = new THREE.MeshBasicMaterial({ color: 0x8a4a4e });
const TONGUE = toon('#ff8fa0'), MOUTH_IN = toon('#a8323f');

const DOT = new THREE.MeshBasicMaterial({ color: 0xff4d4d });
const RED = toon('#ff5a4f');
const DARK = toon('#3a3a40');
const PATCH = new THREE.MeshBasicMaterial({ color: 0x55555c });
const BEAK = toon('#ff8a3d');

export function outline<T extends THREE.Mesh>(mesh: T, s: number): T {
  const o = new THREE.Mesh(mesh.geometry, OUT);
  o.scale.setScalar(s);
  mesh.add(o);
  return mesh;
}

export const BODY_Y = 1.1;

/** Body with a pale front: white face and tummy for penguins, a cream tummy for squirrels. Painted
 *  onto a texture wrapped round the body (worked out per texel from the same shape), so its edge is
 *  smooth instead of stepping along the body's facets. */
const bellyTexes = new Map<string, THREE.Texture>();
function bellyTex(base: THREE.Color, pale: THREE.Color, face: boolean) {
  const key = `${base.getHexString()}|${pale.getHexString()}|${face}`;
  let t = bellyTexes.get(key); if (t) return t;
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x2 = c.getContext('2d')!, img = x2.createImageData(W, H), col = new THREE.Color();
  // (the penguin's face rounds up into two lobes over the eyes, like a heart; the squirrel's is a
  // plain oval on its tummy)
  const cy = face ? -0.05 : -0.32, ry = face ? 0.62 : 0.42, rx = face ? 0.7 : 0.5;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const phi = ((i + 0.5) / W) * Math.PI * 2, th = ((j + 0.5) / H) * Math.PI;
    const ux = -Math.cos(phi) * Math.sin(th), uy = Math.cos(th), uz = Math.sin(phi) * Math.sin(th);
    // (the body's shape, as bodyGeo makes it)
    const k = 1 - 0.07 * uy; let y = uy * 0.86; if (uy < -0.35) y = -0.35 * 0.86 + (uy + 0.35) * 0.86 * 0.55;
    const x = ux * k, z = uz * 0.94 * k;
    let d = Math.sqrt((x / rx) ** 2 + ((y - cy) / ry) ** 2);
    if (face) for (const sx of [-1, 1]) d = Math.min(d, Math.hypot(x - sx * 0.3, y - 0.33) / 0.36);
    const a = z > 0.15 ? Math.min(1, Math.max(0, (1 - d) / 0.035 + 0.5)) * Math.min(1, (z - 0.15) / 0.05) : 0;
    col.copy(base).lerp(pale, a);
    const o = (j * W + i) * 4; img.data[o] = col.r * 255; img.data[o + 1] = col.g * 255; img.data[o + 2] = col.b * 255; img.data[o + 3] = 255;
  }
  x2.putImageData(img, 0, 0);
  t = new THREE.CanvasTexture(c); t.anisotropy = 4; bellyTexes.set(key, t);
  return t;
}

const bodyGeo = (() => {
  const g = new THREE.SphereGeometry(1, 32, 24), P = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const k = 1 - 0.07 * v.y;
    let y = v.y * 0.86;
    if (v.y < -0.35) y = -0.35 * 0.86 + (v.y + 0.35) * 0.86 * 0.55; // soft flat bottom
    P.setXYZ(i, v.x * k, y, v.z * 0.94 * k);
  }
  g.computeVertexNormals();
  return g;
})();

// rounded leaf / flame shape with a round tip
const leafGeo = new THREE.LatheGeometry(
  Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    return new THREE.Vector2(Math.max(0.001, 0.5 * Math.pow(Math.sin(Math.PI * t), 0.6) * (1 - 0.25 * t)), t);
  }),
  16,
);

export const heartGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.15, -0.3, -0.55, -0.1, -0.5, 0.2);
  s.bezierCurveTo(-0.45, 0.5, -0.08, 0.52, 0, 0.25);
  s.bezierCurveTo(0.08, 0.52, 0.45, 0.5, 0.5, 0.2);
  s.bezierCurveTo(0.55, -0.1, 0.15, -0.3, 0, -0.5);
  return new THREE.ShapeGeometry(s, 16);
})();
const circle = new THREE.CircleGeometry(1, 24);

const furTex = (() => {
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const v = (Math.random() * 255) | 0;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 3);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
})();

const shellGeo = (() => {
  const prof: THREE.Vector2[] = [];
  for (let j = 0; j <= 12; j++) {
    const a = (j / 12) * Math.PI / 2;
    prof.push(new THREE.Vector2(Math.max(0.001, 1.1 * Math.sin(a)), -0.85 * Math.cos(a)));
  }
  const g = new THREE.LatheGeometry(prof, 24), P = g.attributes.position, per = prof.length;
  for (let s = 0; s <= 24; s++) {
    const i = s * per + per - 1;
    P.setY(i, P.getY(i) + (s % 2 ? 0.16 : 0));
  }
  g.computeVertexNormals();
  return g;
})();

const isMobile = matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------------------
// Hand-held drinks: a clear plastic cup with the drink, toppings you can see
// through the side, a sealed film lid and a fat straw.
// ---------------------------------------------------------------------------
const GLASS = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: ramp, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
const CUP_H = 0.5, CUP_R1 = 0.18, CUP_R0 = 0.14;
const DRINK_LOOK: Record<string, { tea: string; straw: string; topping: 'pearls' | 'mango' | 'corn' | 'pudding' | 'marshmallow' | 'none'; film: string }> = {
  boba: { tea: '#d6ad84', straw: '#ff7aa8', topping: 'pearls', film: '#fff0f5' },
  mango: { tea: '#ffc65c', straw: '#7ec8ff', topping: 'mango', film: '#fff8e6' },
  corn: { tea: '#f6e2a0', straw: '#a8e48a', topping: 'corn', film: '#fffbe8' },
  pudding: { tea: '#fff6e6', straw: '#ffd447', topping: 'pudding', film: '#fff8e6' },
  cloud: { tea: '#8a5a3b', straw: '#ff7aa8', topping: 'marshmallow', film: '#ffffff' },
  blacktea: { tea: '#b5652b', straw: '#ffd447', topping: 'pearls', film: '#fff6e6' },
  soymilk: { tea: '#fff4dc', straw: '#7ec8ff', topping: 'none', film: '#ffffff' },
  lemonade: { tea: '#fff27a', straw: '#4fbf6a', topping: 'none', film: '#ffffff' },
  coffee: { tea: '#c9a27a', straw: '#ffffff', topping: 'none', film: '#fff6e6' },
};
const pearlGeo = new THREE.SphereGeometry(0.036, 10, 8);
const cubeGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);

export function buildCup(id: string) {
  const look = DRINK_LOOK[id] ?? DRINK_LOOK.boba;
  const g = new THREE.Group();
  const bottom = -CUP_H / 2;
  const radiusAt = (y: number) => CUP_R0 + (CUP_R1 - CUP_R0) * ((y - bottom) / CUP_H);
  // the drink
  const fillTop = bottom + CUP_H * 0.82;
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(radiusAt(fillTop) * 0.9, CUP_R0 * 0.88, fillTop - bottom - 0.01, 24), toon(look.tea));
  fill.position.y = (bottom + fillTop) / 2; fill.userData.liquid = true; // (it goes down as you drink)
  g.add(fill);
  // toppings sit at the bottom and poke out of the drink so you see them through the cup
  const rnd = (i: number) => { const x = Math.sin(i * 91.7) * 43758.5; return x - Math.floor(x); };
  if (look.topping === 'pearls' || look.topping === 'corn') {
    const m = toon(look.topping === 'pearls' ? '#2b1d14' : '#ffd447');
    for (let i = 0; i < 22; i++) {
      const a = (i / 11) * Math.PI * 2 + (i > 10 ? 0.3 : 0), r = i % 3 === 0 ? 0.05 : CUP_R0 * 0.82;
      const p = new THREE.Mesh(pearlGeo, m);
      if (look.topping === 'corn') p.scale.setScalar(0.75);
      p.position.set(Math.cos(a) * r, bottom + 0.045 + (i > 10 ? 0.06 : 0) + rnd(i) * 0.02, Math.sin(a) * r);
      g.add(p);
    }
  } else if (look.topping === 'mango') {
    const m = toon('#ff9f1c');
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, c = new THREE.Mesh(cubeGeo, m);
      c.position.set(Math.cos(a) * CUP_R0 * 0.78, bottom + 0.05 + rnd(i) * 0.12, Math.sin(a) * CUP_R0 * 0.78);
      c.rotation.set(rnd(i + 3) * 3, rnd(i + 5) * 3, 0); g.add(c);
    }
  } else if (look.topping === 'pudding') {
    const pud = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.13, 20), toon('#ffd166'));
    pud.position.y = bottom + 0.075; g.add(pud);
    const caramel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 20), toon('#c97b2a'));
    caramel.position.y = bottom + 0.15; g.add(caramel);
  }
  // clear cup with dark rims for the cartoon outline
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(CUP_R1, CUP_R0, CUP_H, 28, 1, true), GLASS);
  cup.renderOrder = 2; g.add(cup);
  const base = new THREE.Mesh(new THREE.CircleGeometry(CUP_R0, 24), GLASS);
  base.rotation.x = Math.PI / 2; base.position.y = bottom; g.add(base);
  for (const [y, r] of [[CUP_H / 2, CUP_R1], [bottom, CUP_R0]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 32), INK);
    ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring);
  }
  for (const s of [-1, 1]) { // side outlines so the cup still reads at a distance
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, CUP_H, 4), INK);
    edge.position.set(s * (CUP_R0 + CUP_R1) / 2, 0, 0); edge.rotation.z = -s * Math.atan2(CUP_R1 - CUP_R0, CUP_H);
    g.add(edge);
  }
  // lid: sealed film, or whipped cream with marshmallows for the cocoa
  if (look.topping === 'marshmallow') {
    const cream = new THREE.Mesh(new THREE.SphereGeometry(CUP_R1 * 0.98, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#ffffff'));
    cream.scale.y = 0.8; cream.position.y = CUP_H / 2; g.add(outline(cream, 1.06));
    const mm = [toon('#ffd1dc'), toon('#ffffff'), toon('#c4e4ff')];
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(cubeGeo, mm[i % 3]);
      const a = (i / 5) * Math.PI * 2;
      c.position.set(Math.cos(a) * 0.08, CUP_H / 2 + 0.1, Math.sin(a) * 0.08); c.rotation.y = a; g.add(c);
    }
  } else {
    const film = new THREE.Mesh(new THREE.CircleGeometry(CUP_R1, 28), toon(look.film));
    film.rotation.x = -Math.PI / 2; film.position.y = CUP_H / 2 + 0.002; g.add(film);
    const heart = new THREE.Mesh(heartGeo, toon('#ff8fa3'));
    heart.scale.setScalar(0.09); heart.rotation.x = -Math.PI / 2; heart.position.set(-0.07, CUP_H / 2 + 0.004, 0.06); g.add(heart);
  }
  // fat boba straw
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.72, 12), toon(look.straw));
  straw.position.set(0.05, CUP_H / 2 + 0.06, -0.02); straw.rotation.z = -0.22;
  g.add(outline(straw, 1.18));
  // a small heart sticker on the front
  const sticker = new THREE.Mesh(heartGeo, toon('#ff7aa8'));
  sticker.scale.setScalar(0.11); sticker.position.set(0, -0.02, CUP_R0 + (CUP_R1 - CUP_R0) / 2 + 0.006); g.add(sticker);
  return g;
}

function orient(m: THREE.Object3D, dir: THREE.Vector3, normal: THREE.Vector3) {
  const y = dir.clone().normalize();
  const z = normal.clone().sub(y.clone().multiplyScalar(normal.dot(y))).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

function leaf(len: number, wid: number, flat: number, mat: THREE.Material, ol = 1.08) {
  const m = new THREE.Mesh(leafGeo, mat);
  m.scale.set(wid, len, wid * flat);
  m.castShadow = true;
  return ol ? outline(m, ol) : m;
}

const damp = (cur: number, target: number, k: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-k * dt));
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface ChickOpts {
  species: Species;
  style: Style;
  color: string;
  acc: Accessory;
  name: string;
  isMe?: boolean;
  npc?: boolean;
}

const EMOTE_DUR: Record<string, number> = { ollie: 0.75, catch: 1.0, swing: 0.75, shoot: 0.9, bow: 1.6, trip: 1.7, wave: 1.6, heart: 1.6, dance: 2.2, kiss: 1.4, jump: 0.8, sip: 1.4, angry: 1.8, bump: 0.6, set: 0.8, cheers: 1.7 };

// ---------------------------------------------------------------------------
// Chick
// ---------------------------------------------------------------------------
/** seasonal hats everyone wears: set before chicks are built */
let festiveWear: 'santa' | 'witch' | null = null;
export function setFestiveWear(w: 'santa' | 'witch' | null) { festiveWear = w; }

/** where the camera is, so name tags and speech bubbles can keep a readable size */
export const labelCam = new THREE.Vector3();
const _wp = new THREE.Vector3(), _hp = new THREE.Vector3();

export class Chick {
  readonly root = (() => { const g = new THREE.Group(); g.userData.dynamic = true; return g; })(); // positioned by the game
  private rig = new THREE.Group(); // bob / squash / emote motion
  private bodyG = new THREE.Group();
  private body!: THREE.Mesh;
  /** a white shell over the body that flashes when it's hit */
  private flashMesh: THREE.Mesh | null = null;
  private flashT = 0;
  private eyes: THREE.Object3D[] = [];
  private combG = new THREE.Group();
  private wings: THREE.Group[] = [];
  private gloves: THREE.Object3D[] = [];
  /** a fight move playing on top of everything (Thai boxing): set by the fight, timed here */
  fight: { move: 'guard' | 'jab' | 'cross' | 'kick' | 'knee' | 'block' | 'hit' | 'ko' | 'win' | 'raised' | 'ref'; t: number } | null = null;
  private legs: THREE.Group[] = [];
  private sticks: THREE.Group[] = [];
  private hands: THREE.Mesh[] = [];
  private tail: THREE.Object3D | null = null;
  private vehicle: THREE.Object3D | null = null;
  private held = new THREE.Group();
  /** the tip of the right wing (or the right paw): whatever you hold sits here */
  private hand = new THREE.Object3D();
  private wearG = new THREE.Group();
  /** hats and the head tuft: hidden under a swim cap */
  private headwear: THREE.Object3D[] = [];
  wear: string | null = null;
  /** in the water: only the head shows, wings paddle */
  swimming = false;
  /** under the sea: float above the sand, lean into a swim, kick, and breathe bubbles */
  diving = false;
  /** which band part this chick plays while its activity is 'play' */
  instrument: string | null = null;
  /** where food meets the face: the beak tip, or the front of the muzzle */
  private mouth = new THREE.Vector3(0, -0.04, 1.05);
  private beak: THREE.Mesh | null = null;
  private biteT = 0;
  private cup = new THREE.Group();
  /** how what's in the hand goes down as it's eaten, and how many bites so far */
  private eat: EatPlan | null = null;
  private bites = 0;
  /** something hugged to the chest in both wings (a fish just caught) */
  readonly hug = new THREE.Group();
  private tag: THREE.Sprite;
  private bubble: THREE.Sprite | null = null;
  private bubbleT = 0;
  private emote: { id: string; t: number; fired: boolean } | null = null;
  private blinkT = 2 + Math.random() * 3;
  private spawnT = 0;
  readonly egg: boolean;
  activity: Activity = 'idle';
  moving = false;
  running = false;
  /** seconds left of a smooth hop between the ground and a ride seat */
  blend = 0;
  item: string | null = null;
  /** seconds of a rosy, swaying glow left after a drink with alcohol in it */
  tipsy = 0;
  /** in the band rhythm game: the instrument moves on each note really played, not on its own */
  rhythm = false;
  /** fluffy fur grows only between these heights of the body (a swimsuit below, a cap above) */
  private furCut = { value: new THREE.Vector2(-9, 9) };
  /** sitting in a swan boat: where on the bench (local x across, z along), and how hard you pedal (0..1) */
  boat: { x: number; z: number } | null = null;
  pedal = 0;
  /** at the wheel of a race car: sat low in the cockpit, wings on the wheel, legs out of sight */
  car = false;
  /** standing on a skateboard (riding one): sideways on the deck, pushing off with a foot now and then */
  skate = false;
  private pedalPh = 0;
  private strikeAge = 9;
  private strikeLane = 0;
  private strikeNew = false;
  /** a note played (lane 0 the left button, 1 the right) */
  strike(lane: number) { this.strikeAge = 0; this.strikeLane = lane; this.strikeNew = true; }
  private flush: THREE.MeshBasicMaterial | null = null;

  constructor(readonly opts: ChickOpts) {
    this.egg = opts.style === 'egg';
    this.root.add(this.rig);
    this.bodyG.position.y = BODY_Y;
    this.rig.add(this.bodyG);
    this.build();
    this.mergeParts();
    this.tag = nameTag(opts.npc ? `★ ${opts.name}` : opts.name, !!opts.isMe, !!opts.npc);
    this.tag.center.set(0.5, 0); this.tag.position.y = 2.75;
    this.tag.userData.base = this.tag.scale.clone();
    this.root.add(this.tag);
  }

  /** fewer draw calls: within each part that moves on its own (the body, each wing, leg and eye, the
   *  comb, the tail, what's held...), the pieces that never move apart are merged, one mesh per look,
   *  instead of every bead, blush and outline drawn by itself. (Each chick was ~50 draws.) */
  private mergeParts() {
    const moving = [this.rig, this.bodyG, this.body, this.combG, this.tail, this.cup, this.hug, this.held, this.hand, this.wearG, this.beak,
      ...this.eyes, ...this.wings, ...this.gloves, ...this.legs, ...this.sticks, ...this.hands, ...this.headwear].filter((o): o is THREE.Object3D => !!o);
    for (const o of moving) o.userData.dynamic = true;
    for (const o of moving) mergeGroup(o);
  }

  private build() {
    const { species: look, style, color, acc } = this.opts; // `look` = which animal
    const fluffy = style === 'fluffy';
    const animal = look !== 'chick';
    const base = new THREE.Color(color);
    const darker = base.clone().offsetHSL(0, 0.02, -0.07);
    const YEL = toon(fluffy ? darker : base), YEL2 = toon(darker);

    const belly = !fluffy && (look === 'penguin' || look === 'squirrel');
    this.body = belly ? new THREE.Mesh(bodyGeo, toon('#ffffff', { map: bellyTex(base, new THREE.Color(look === 'penguin' ? '#ffffff' : '#fff1dc'), look === 'penguin') })) : new THREE.Mesh(bodyGeo, YEL);
    this.body.castShadow = true;
    this.bodyG.add(this.body);
    if (!fluffy) {
      const o = new THREE.Mesh(bodyGeo, OUT);
      o.scale.setScalar(1.028);
      this.bodyG.add(o);
    } else {
      const N = isMobile ? 8 : 14;
      const tip = base.clone().lerp(new THREE.Color('#ffffff'), 0.45);
      // the fur's shells, all in one mesh (one draw instead of one per shell): each shell a copy of the
      // body a little bigger, its colour and how much of the fur texture shows written into its
      // vertices; the shader drops what's thinner than that shell's cut-off
      const shells: THREE.BufferGeometry[] = [];
      for (let i = 1; i <= N; i++) {
        const f = i / N, g = bodyGeo.clone(), n = g.attributes.position.count;
        const y0 = new Float32Array(n); for (let k = 0; k < n; k++) y0[k] = g.attributes.position.getY(k);
        g.scale(1 + 0.12 * f, 1 + 0.12 * f, 1 + 0.12 * f); g.translate(0, -0.02 * f, 0);
        const c = darker.clone().lerp(tip, f), cols = new Float32Array(n * 3), af = new Float32Array(n).fill(f);
        for (let k = 0; k < n; k++) cols.set([c.r, c.g, c.b], k * 3);
        g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.setAttribute('aF', new THREE.BufferAttribute(af, 1)); g.setAttribute('aY', new THREE.BufferAttribute(y0, 1));
        shells.push(g);
      }
      const furGeo = mergeGeometries(shells, false); for (const g of shells) g.dispose();
      const mat = live(toon('#ffffff', { vertexColors: true, alphaMap: furTex, alphaTest: 0.5 }));
      // under a swimsuit or a swim cap the fur lies flat: no fur grows where they cover
      const cut = this.furCut;
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.furCut = cut;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aF; attribute float aY; varying float vFurY; varying float vAT;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFurY = aY; vAT = 0.18 + 0.75 * aF;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 furCut; varying float vFurY; varying float vAT;')
          .replace('void main() {', 'void main() {\n  if (vFurY < furCut.x || vFurY > furCut.y) discard;')
          .replace('#include <alphatest_fragment>', 'if (diffuseColor.a < vAT) discard;');
      };
      mat.customProgramCacheKey = () => 'fur-shells';
      this.bodyG.add(new THREE.Mesh(furGeo, mat));
    }
    this.root.updateMatrixWorld(true);

    const ray = new THREE.Raycaster();
    const lift0 = fluffy ? 0.1 : 0;
    const surf = (d: THREE.Vector3, lift = 0.015) => {
      const v = d.clone().normalize();
      const o = this.bodyG.localToWorld(v.clone().multiplyScalar(3));
      const c = this.bodyG.localToWorld(V(0, 0, 0));
      ray.set(o, c.sub(o).normalize());
      const h = ray.intersectObject(this.body, false)[0];
      const n = h.face!.normal.clone().normalize();
      const p = this.bodyG.worldToLocal(h.point.clone());
      return { p: p.add(n.clone().multiplyScalar(lift + lift0)), n };
    };
    const decal = (mesh: THREE.Object3D, d: THREE.Vector3, lift: number) => {
      const s = surf(d, lift);
      mesh.position.copy(s.p);
      mesh.quaternion.setFromUnitVectors(V(0, 0, 1), s.n);
      this.bodyG.add(mesh);
      return mesh;
    };

    // the chick's big heart eyes with sparkles, as in the original drawing (leave them be); the other
    // animals get big glossy round eyes: dark, a warm brown glow low inside, a big sparkle up to the
    // left in both (the same light) and two small ones below
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      if (!animal) {
        g.add(new THREE.Mesh(heartGeo, EYE));
        const h1 = new THREE.Mesh(circle, WHITE); h1.scale.setScalar(0.13); h1.position.set(-0.2, 0.14, 0.01); g.add(h1);
        const h2 = new THREE.Mesh(circle, WHITE); h2.scale.setScalar(0.06); h2.position.set(0.17, -0.04, 0.01); g.add(h2);
        g.scale.setScalar(0.3);
      } else {
        const e = new THREE.Mesh(circle, EYE); e.scale.set(0.48, 0.52, 1); g.add(e);
        const ir = new THREE.Mesh(circle, look === 'panda' || look === 'penguin' ? IRIS_COOL : look === 'rabbit' ? IRIS_ROSE : IRIS); ir.scale.set(0.34, 0.28, 1); ir.position.set(0, -0.19, 0.004); g.add(ir);
        const h1 = new THREE.Mesh(circle, WHITE); h1.scale.set(0.17, 0.19, 1); h1.position.set(-0.17, 0.16, 0.01); g.add(h1);
        const h2 = new THREE.Mesh(circle, WHITE); h2.scale.setScalar(0.075); h2.position.set(0.18, -0.12, 0.01); g.add(h2);
        const h3 = new THREE.Mesh(circle, WHITE); h3.scale.setScalar(0.04); h3.position.set(0.02, -0.26, 0.01); g.add(h3);
        g.scale.setScalar(0.38);
      }
      this.eyes.push(decal(g, animal ? V(s * 0.41, 0.1, 0.9) : V(s * 0.4, 0.14, 0.9), 0.02));
    }
    // a deeper flush over the blush, shown only after a drink (its own material: it fades per chick)
    this.flush = new THREE.MeshBasicMaterial({ color: 0xff5d78, transparent: true, opacity: 0, depthWrite: false });
    for (const s of [-1, 1]) { const f = new THREE.Mesh(circle, this.flush); f.scale.set(0.22, 0.13, 1); decal(f, V(s * 0.66, -0.08, 0.75), 0.016); }
    // blush with the red dots from the original drawing
    for (const s of [-1, 1]) {
      const b = animal ? new THREE.Mesh(circle, SOFT_BLUSH) : new THREE.Mesh(circle, BLUSH); if (animal) b.scale.set(0.2, 0.13, 1); else b.scale.set(0.15, 0.09, 1);
      decal(b, V(s * 0.68, -0.1, 0.74), 0.012);
      if (animal) continue;
      for (const [dx, dy] of [[-0.07, 0.02], [0, -0.03], [0.07, 0.02], [0.03, 0.05]]) {
        const d = new THREE.Mesh(circle, DOT); d.scale.setScalar(0.018);
        decal(d, V(s * (0.68 + dx), -0.1 + dy, 0.74), 0.018);
      }
    }
    if (!animal) {
      // tiny beak
      const bk = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), BEAK);
      bk.scale.set(1.1, 0.75, 1.25);
      bk.position.copy(surf(V(0, -0.04, 1), 0).p).add(V(0, 0, 0.04));
      this.mouth.copy(bk.position).add(V(0, -0.03, 0.1));
      this.beak = bk;
      this.bodyG.add(outline(bk, 1.12));
      // comb
      this.combG.position.copy(surf(V(0, 1, 0.12), -0.04).p);
      this.bodyG.add(this.combG);
      for (const [z, h, r] of [[0.16, 0.46, 0.3], [0, 0.58, 0], [-0.16, 0.44, -0.3]]) {
        const m = leaf(h, 0.27, 0.55, RED);
        m.position.z = z; m.rotation.x = r - 0.15;
        this.combG.add(m);
      }
    } else {
      this.buildAnimalHead(look, base, surf, decal);
    }
    // mitten wings
    for (const side of [-1, 1]) {
      const s = surf(V(side, -0.05, 0.05), -0.03);
      const pv = new THREE.Group(); pv.position.copy(s.p); this.bodyG.add(pv);
      const armM = look === 'panda' ? DARK : fluffy ? toon(base.clone().lerp(new THREE.Color('#ffffff'), 0.2)) : YEL2;
      if (animal && look !== 'penguin') {
        // a chubby little arm with a round paw, hanging at the side
        const arm = new THREE.Group(); arm.rotation.set(0.15, 0, side * 0.25); pv.add(arm);
        const upper = outline(new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.2, 6, 12), armM), 1.08);
        upper.position.y = -0.16; arm.add(upper);
        const paw = outline(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), armM), 1.08);
        paw.scale.set(1, 0.9, 1.05); paw.position.set(0, -0.34, 0.03); arm.add(paw);
        for (const tx of [-0.05, 0.05]) { const ln = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.045, 2, 6), OUT); ln.position.set(tx, -0.39, 0.18); ln.rotation.x = -0.9; arm.add(ln); }
        if (side > 0) { this.hand.position.set(0, -0.36, 0.14); arm.add(this.hand); }
      } else {
        // chick wings, and the penguin's flippers
        const m = leaf(animal ? 0.5 : 0.5, animal ? 0.34 : 0.42, animal ? 0.4 : 0.32, armM);
        orient(m, V(side * 0.35, -1, -0.25), V(side, 0, 0));
        pv.add(m);
        if (side > 0) { this.hand.position.copy(V(0.35, -1, -0.25).normalize().multiplyScalar(0.42)).add(V(0, 0, 0.12)); pv.add(this.hand); }
      }
      this.wings.push(pv);
      // boxing gloves, shown while boxing
      const glove = gloveModel(); glove.scale.set(side < 0 ? -1 : 1, 1, 1); glove.position.set(side * 0.1, -0.36, 0.06); glove.visible = false; pv.add(glove); this.gloves.push(glove);
    }
    // tail
    if (animal) this.buildAnimalTail(look, YEL2, YEL, surf);
    else for (const s of [-1, 1]) {
      const sf = surf(V(0, 0.05, -1), -0.06);
      const m = leaf(0.26, 0.22, 0.5, YEL2);
      m.position.copy(sf.p);
      orient(m, V(s * 0.35, 0.7, -0.6), sf.n);
      this.bodyG.add(m);
    }
    // legs
    for (const s of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.28, 0.55, 0.05); this.rig.add(hip);
      if (animal) {
        // stubby paws instead of chick legs
        const pawM = look === 'panda' ? DARK : look === 'penguin' ? toon('#ff9f3d') : YEL2;
        if (look === 'penguin') {
          // short orange legs ending in flat webbed feet
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.4, 10), pawM); leg.position.y = -0.27; hip.add(outline(leg, 1.12));
          const foot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10), pawM); foot.scale.set(1.15, 0.28, 1.5); foot.position.set(s * 0.04, -0.49, 0.12);
          foot.rotation.y = s * 0.3; hip.add(outline(foot, 1.08));
        } else {
          // chubby, slightly splayed legs with soft round paws and a pink bean underneath
          const legG = new THREE.Group(); legG.rotation.z = s * 0.1; hip.add(legG);
          const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.16, 6, 14), pawM); leg.position.y = -0.22; legG.add(outline(leg, 1.08));
          const foot = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), pawM); foot.scale.set(1, 0.62, 1.2); foot.position.set(0, -0.46, 0.07);
          legG.add(outline(foot, 1.08));
          const bean = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), toon(look === 'panda' ? '#5a5a62' : '#ffb3c4'));
          bean.scale.set(1, 0.5, 0.7); bean.position.set(0, -0.48, 0.26); legG.add(bean);
          // two little lines between the toes, on the front of the paw (in the outline's own dark: drawn
          // together with it, no extra draw)
          for (const tx of [-0.065, 0.065]) { const ln = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.06, 2, 6), OUT); ln.position.set(tx, -0.43, 0.315); ln.rotation.x = -0.5; legG.add(ln); }
        }
        hip.visible = !this.egg;
        this.legs.push(hip);
        continue;
      }
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 8), INK); leg.position.y = -0.27; hip.add(leg);
      for (const a of [-0.55, 0, 0.55]) {
        const toe = new THREE.Group(); toe.position.y = -0.52; toe.rotation.y = a; hip.add(toe);
        const tm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 8), INK);
        tm.rotation.x = Math.PI / 2; tm.position.z = 0.08; toe.add(tm);
        const tp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), INK); tp.position.z = 0.16; toe.add(tp);
      }
      hip.visible = !this.egg;
      this.legs.push(hip);
    }
    if (this.egg) {
      const sh = new THREE.Mesh(shellGeo, toon('#fffaf0', { side: THREE.DoubleSide }));
      sh.position.y = 0.86; sh.castShadow = true; this.rig.add(sh);
      const spotMat = toon('#f3d9a8', { side: THREE.DoubleSide });
      for (let i = 0; i < 9; i++) {
        const a = Math.random() * Math.PI * 2, yy = -0.15 - Math.random() * 0.5;
        const sp = new THREE.Mesh(circle, spotMat);
        sp.scale.setScalar(0.05 + Math.random() * 0.04);
        const r = 1.1 * Math.sin(Math.acos(-yy / 0.85)) + 0.006;
        sp.position.set(Math.cos(a) * r, 0.86 + yy, Math.sin(a) * r);
        sp.lookAt(sp.position.clone().add(V(Math.cos(a), 0, Math.sin(a))));
        this.rig.add(sp);
      }
    }
    // drum sticks (shown while drumming)
    for (const s of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(s * 0.82, -0.15, 0.25); this.bodyG.add(p);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.75, 8), toon('#e0b07a'));
      st.rotation.x = Math.PI / 2.4; st.position.set(0, -0.08, 0.3); p.add(outline(st, 1.2));
      p.scale.setScalar(0.001); p.visible = false;
      this.sticks.push(p);
    }
    // massage hands
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), toon('#fffaf0'));
      outline(h, 1.1); h.userData.s = s; h.visible = false; h.scale.setScalar(0.001);
      this.rig.add(h);
      this.hands.push(h);
    }
    // drink cup
    {
      this.cup.position.set(0.9, -0.32, 0.8);
      this.cup.scale.setScalar(1.3);
      this.cup.visible = false;
      this.bodyG.add(this.cup);
      this.hug.position.set(0, 0.02, 1.25); this.hug.scale.setScalar(2.1); this.hug.visible = false;
      this.bodyG.add(this.hug);
    }

    // accessories
    const top = surf(V(0, 1, 0), 0).p;
    if (acc === 'bow') {
      const g = new THREE.Group();
      const pink = toon('#ff7aa8');
      for (const s of [-1, 1]) {
        const m = leaf(0.32, 0.3, 0.45, pink);
        m.rotation.z = s * (Math.PI / 2 + 0.25); g.add(m);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), pink); g.add(outline(knot, 1.15));
      const s = surf(V(-0.5, 0.8, 0.25), 0.02);
      g.position.copy(s.p); g.quaternion.setFromUnitVectors(V(0, 0, 1), s.n); g.rotateZ(0.4);
      this.bodyG.add(g);
    } else if (acc === 'hat') {
      const g = new THREE.Group();
      const straw = toon('#f2d38b');
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 0.05, 32), straw); g.add(outline(brim, 1.03));
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.32, 24), straw); crown.position.y = 0.17; g.add(outline(crown, 1.05));
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.485, 0.49, 0.09, 24), toon('#ff5a4f')); band.position.y = 0.07; g.add(band);
      g.position.copy(top).add(V(0, -0.08, -0.05)); g.rotation.x = -0.12;
      this.bodyG.add(g); this.headwear.push(g);
      this.combG.scale.setScalar(0.6); this.combG.position.y += 0.22;
    }
    // seasonal headwear for everyone (but not over a straw hat or headphones)
    if (festiveWear && acc !== 'hat' && acc !== 'headphones' && !this.egg) {
      const g = new THREE.Group();
      g.position.copy(top).add(V(0, -0.12, -0.06)); g.rotation.set(-0.15, 0, 0.18);
      if (festiveWear === 'santa') {
        const brim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.11, 10, 28), toon('#ffffff')); brim.rotation.x = Math.PI / 2; g.add(outline(brim, 1.05));
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 24), toon('#e8333c')); cone.position.set(0.1, 0.42, 0); cone.rotation.z = -0.38; g.add(outline(cone, 1.05));
        const pom = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), toon('#ffffff')); pom.position.set(0.32, 0.82, 0); g.add(outline(pom, 1.08));
      } else {
        const black = toon('#3a2f4a');
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 0.05, 28), black); g.add(outline(brim, 1.03));
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 20), black); cone.position.set(0.08, 0.5, 0); cone.rotation.z = -0.25; g.add(outline(cone, 1.04));
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.46, 0.1, 20), toon('#9b6bff')); band.position.y = 0.08; g.add(band);
      }
      this.bodyG.add(g); this.headwear.push(g);
      if (look === 'chick') { this.combG.scale.setScalar(0.5); this.combG.position.y += 0.15; }
    }
    if (acc === 'glasses') {
      const frame = toon('#3b2a20');
      for (const s of [-1, 1]) {
        const e = surf(V(s * 0.4, 0.14, 0.9), 0.1);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 24), frame);
        ring.position.copy(e.p); ring.quaternion.setFromUnitVectors(V(0, 0, 1), e.n);
        this.bodyG.add(ring);
      }
      const l = surf(V(-0.4, 0.14, 0.9), 0.1).p, r = surf(V(0.4, 0.14, 0.9), 0.1).p;
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, l.distanceTo(r) - 0.34, 6), frame);
      bridge.position.copy(l).add(r).multiplyScalar(0.5); bridge.rotation.z = Math.PI / 2;
      this.bodyG.add(bridge);
    } else if (acc === 'sunglasses') {
      // dark rounded lenses with a glint, a black frame and a bridge, sitting over the eyes
      const frame = toon('#1d1e22');
      const lens = new THREE.MeshPhongMaterial({ color: '#23262e', shininess: 120, specular: '#9fb4d8' });
      const centres: THREE.Vector3[] = [];
      for (const s of [-1, 1]) {
        const e = surf(V(s * 0.4, 0.14, 0.9), 0.11);
        const g = new THREE.Group(); g.position.copy(e.p); g.quaternion.setFromUnitVectors(V(0, 0, 1), e.n); this.bodyG.add(g);
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), lens); l.scale.set(1.12, 0.92, 1); g.add(l);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 28), frame); rim.scale.set(1.12, 0.92, 1); g.add(rim);
        const glint = new THREE.Mesh(new THREE.CircleGeometry(0.045, 10), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 })); glint.position.set(-0.07, 0.07, 0.005); glint.scale.set(1.6, 0.7, 1); g.add(glint);
        // the arm running back over the side of the head
        const arm = surf(V(s * 0.88, 0.16, 0.42), 0.04).p;
        const d = arm.clone().sub(e.p), armM = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, d.length(), 6), frame);
        armM.position.copy(e.p).add(arm).multiplyScalar(0.5); armM.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); this.bodyG.add(armM);
        centres.push(e.p);
      }
      const [l, r] = centres;
      const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 6, 12, Math.PI), frame);
      bridge.position.copy(l).add(r).multiplyScalar(0.5).add(V(0, 0.03, 0.02)); this.bodyG.add(bridge);
    } else if (acc === 'headphones') {
      const mat = toon('#7ec8ff'), pad = toon('#ffffff');
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.05, 8, 32, Math.PI), mat);
      band.position.y = 0.02; band.rotation.y = 0; this.bodyG.add(band);
      for (const s of [-1, 1]) {
        const e = surf(V(s, 0.15, -0.02), 0.04);
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 20), mat);
        cup.position.copy(e.p); cup.quaternion.setFromUnitVectors(V(0, 1, 0), e.n);
        this.bodyG.add(outline(cup, 1.08));
        const cush = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16), pad);
        cush.position.y = 0.09; cup.add(cush);
      }
    }
  }

  private buildAnimalHead(
    look: Species, base: THREE.Color,
    surf: (d: THREE.Vector3, lift?: number) => { p: THREE.Vector3; n: THREE.Vector3 },
    decal: (m: THREE.Object3D, d: THREE.Vector3, lift: number) => THREE.Object3D,
  ) {
    const body = toon(base), inner = toon('#ffb3c4');
    const earM = look === 'panda' ? DARK : body;
    this.combG.position.copy(surf(V(0, 1, 0), -0.05).p);
    this.bodyG.add(this.combG);
    for (const s of [-1, 1]) {
      const at = surf(V(s * 0.62, 0.8, 0.02), -0.08).p.sub(this.combG.position);
      if (look === 'penguin') {
        continue; // no ears
      } else if (look === 'rabbit') {
        // long upright ears with pink insides; the right one flops over a little near the tip
        const ear = new THREE.Group();
        ear.position.copy(at).add(V(-s * 0.12, -0.02, 0)); ear.rotation.set(-0.08, 0, -s * 0.1);
        this.combG.add(ear);
        const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.55, 5, 12), earM); lower.scale.z = 0.55; lower.position.y = 0.38; ear.add(outline(lower, 1.08));
        const pink = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.45, 6, 12), inner); pink.scale.z = 0.3; pink.position.set(0, 0.38, 0.06); ear.add(pink);
        if (s > 0) { ear.rotation.z -= 0.25; lower.rotation.z = 0; const tip = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), earM); tip.scale.set(1, 0.9, 0.55); tip.position.set(0.12, 0.78, 0); ear.add(outline(tip, 1.08)); }
      } else if (look === 'squirrel') {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), earM);
        e.scale.set(0.9, 1.25, 0.6); e.position.copy(at).add(V(0, 0.12, 0));
        this.combG.add(outline(e, 1.1));
        const tuft = leaf(0.26, 0.14, 0.6, toon(base.clone().offsetHSL(0, 0, -0.12)), 1.1);
        tuft.position.copy(e.position).add(V(s * 0.03, 0.2, 0)); tuft.rotation.z = -s * 0.25;
        this.combG.add(tuft);
      } else if (look === 'fox') {
        // big triangular ears: a soft rounded triangle, a pale fluffy inside and dark tips,
        // all built in the ear's own space so the pieces line up
        const ear = new THREE.Group();
        ear.position.copy(at).add(V(s * 0.02, 0.06, 0));
        ear.rotation.set(-0.12, s * 0.28, -s * 0.24);
        this.combG.add(ear);
        const tri = (w: number, h: number, r: number) => {
          const sh = new THREE.Shape(), pts = [V(-w / 2, 0, 0), V(w / 2, 0, 0), V(0, h, 0)];
          for (let k = 0; k < 3; k++) {
            const p = pts[k], prev = pts[(k + 2) % 3], next = pts[(k + 1) % 3];
            const a = p.clone().lerp(prev, r / p.distanceTo(prev)), b = p.clone().lerp(next, r / p.distanceTo(next));
            if (k === 0) sh.moveTo(a.x, a.y); else sh.lineTo(a.x, a.y);
            sh.quadraticCurveTo(p.x, p.y, b.x, b.y);
          }
          return sh;
        };
        const ext = (sh: THREE.Shape, d: number, bev: number) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 5 }); g.translate(0, 0, -d / 2); return g; };
        const outer = new THREE.Mesh(ext(tri(0.56, 0.66, 0.07), 0.08, 0.04), earM);
        ear.add(outline(outer, 1.06));
        // dark tip: the same triangle, cut to its top third
        const tipM = toon(base.clone().offsetHSL(0, 0, -0.38));
        const tip = new THREE.Mesh(ext(tri(0.56 / 3 + 0.02, 0.66 / 3 + 0.02, 0.05), 0.09, 0.042), tipM);
        tip.position.y = 0.66 * (2 / 3) - 0.01; ear.add(tip);
        const inside = new THREE.Mesh(ext(tri(0.32, 0.4, 0.05), 0.02, 0.012), toon('#fff4e6'));
        inside.position.set(0, 0.07, 0.065); ear.add(inside);
      } else if (look === 'cat') {
        const e = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.56, 4), earM);
        e.scale.z = 0.55; e.rotation.y = Math.PI / 4; e.position.copy(at).add(V(0, 0.12, 0)); e.rotation.z = -s * 0.3;
        this.combG.add(outline(e, 1.1));
        const i = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.38, 4), inner);
        i.scale.z = 0.4; i.rotation.y = Math.PI / 4; i.position.copy(e.position).add(V(-s * 0.01, -0.03, 0.08)); i.rotation.z = -s * 0.3;
        this.combG.add(i);
      } else if (look === 'dog') {
        // floppy ears hanging down the sides of the face
        const e = leaf(0.62, 0.42, 0.4, toon(base.clone().offsetHSL(0, 0.05, -0.14)));
        e.position.copy(surf(V(s * 0.75, 0.7, 0.3), 0.12).p).sub(this.combG.position);
        orient(e, V(s * 0.55, -1, 0.25), V(s, 0.2, 0.45));
        this.combG.add(e);
      } else {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 12), earM);
        e.scale.z = 0.6; e.position.copy(at).add(V(0, 0.06, 0));
        this.combG.add(outline(e, 1.1));
        if (look === 'bear') {
          const i = new THREE.Mesh(circle, toon(base.clone().lerp(new THREE.Color('#fff4e6'), 0.55)));
          i.scale.setScalar(0.13); i.position.copy(e.position).add(V(0, 0, 0.15)); this.combG.add(i);
        }
      }
    }
    if (look === 'panda') {
      // eye patches sit under the heart eyes
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(circle, PATCH); p.scale.set(0.3, 0.23, 1);
        decal(p, V(s * 0.42, 0.08, 0.9), 0.012).rotateZ(s * 0.55);
      }
    }
    if (look === 'penguin') {
      const bk = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 14), toon('#ff9f3d'));
      bk.rotation.x = Math.PI / 2; bk.scale.set(1.3, 1, 0.7);
      bk.position.copy(surf(V(0, -0.06, 1), 0).p).add(V(0, 0, 0.1));
      this.bodyG.add(outline(bk, 1.1));
      this.mouth.copy(bk.position).add(V(0, -0.02, 0.12));
      return;
    }
    // muzzle, nose and a little "ω" mouth
    const muzzleCol = look === 'panda' || look === 'fox' || look === 'rabbit' ? new THREE.Color('#ffffff') : look === 'squirrel' ? new THREE.Color('#fff1dc') : base.clone().lerp(new THREE.Color('#fff8ee'), 0.65);
    const mz = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), toon(muzzleCol));
    const mp = surf(V(0, -0.16, 1), -0.12);
    mz.scale.set(look === 'fox' ? 1.5 : 1.15, look === 'fox' ? 0.78 : 0.72, 0.6); mz.position.copy(mp.p); // (the fox's white runs out across its cheeks)
    this.bodyG.add(outline(mz, 1.06));
    const front = mp.p.clone().add(V(0, 0, 0.2));
    this.mouth.copy(front).add(V(0, -0.05, 0.04));
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), look === 'cat' || look === 'rabbit' ? toon('#ff8fa3') : DARK);
    nose.scale.set(1.3, 0.85, 0.8); nose.position.copy(front).add(V(0, 0.07, 0.02));
    this.bodyG.add(nose);
    // a short line down from the nose, then the mouth: a smiling "ω" (the cat and the dog grin with it
    // open, a pink tongue inside); no buck teeth
    const at = (x: number, y: number) => front.clone().add(V(x, y, Math.cos(x * 6) * 0.012 - 0.004));
    const line = (pts: number[][], r = 0.012) => this.bodyG.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => at(x, y))), 16, r, 6), INK));
    line([[0, 0.02], [0, -0.035]]);
    line([[-0.11, -0.02], [-0.085, -0.06], [-0.04, -0.07], [0, -0.035]]);
    line([[0, -0.035], [0.04, -0.07], [0.085, -0.06], [0.11, -0.02]]);
    if (look === 'cat' || look === 'dog') {
      const mo = new THREE.Mesh(new THREE.CircleGeometry(0.07, 18, Math.PI, Math.PI), MOUTH_IN); mo.scale.set(1, 1.05, 1);
      mo.position.copy(at(0, -0.045)).add(V(0, 0, 0.004)); this.bodyG.add(mo);
      const tg = new THREE.Mesh(new THREE.CircleGeometry(0.045, 14, Math.PI, Math.PI), TONGUE); tg.position.copy(at(0, -0.075)).add(V(0, 0, 0.007)); this.bodyG.add(tg);
      line([[-0.07, -0.045], [-0.05, -0.095], [0, -0.118], [0.05, -0.095], [0.07, -0.045]], 0.01);
    }
    // each one's own little touches, as in the drawing: a tuft of fur on top, the cat's tabby stripes,
    // the fox's pale "eyebrow" spots
    if (look === 'panda' || look === 'bear' || look === 'dog' || look === 'fox') {
      // (a little curl of fur: two or three short, plump locks lying close on the head, swept forward
      // and to one side, their roots sunk into it)
      const tuftM = look === 'panda' ? toon('#ffffff') : body;
      for (const [x, h, w, r] of [[-0.08, 0.19, 0.14, 0.6], [0.0, 0.25, 0.16, 0.15], [0.09, 0.17, 0.13, -0.3]] as const) {
        const t = leaf(h, w, 0.6, tuftM, 1.08); t.position.copy(surf(V(x, 1, 0.22), -0.045).p).sub(this.combG.position); t.rotation.set(0.38, 0, r); this.combG.add(t);
      }
    }
    if (look === 'cat') {
      const stripe = toon(base.clone().offsetHSL(0, 0.05, -0.16));
      for (const [x, y, len] of [[-0.14, 0.6, 0.1], [0, 0.66, 0.13], [0.14, 0.6, 0.1]] as const) { const st = new THREE.Mesh(circle, stripe); st.scale.set(0.028, len, 1); decal(st, V(x, y, 0.78), 0.014); }
    }
    if (look === 'fox') {
      const cream = toon('#fff1dc');
      for (const sd of [-1, 1]) {
        const dot = new THREE.Mesh(circle, cream); dot.scale.set(0.07, 0.05, 1); decal(dot, V(sd * 0.3, 0.42, 0.85), 0.014);
      }
    }
    if (look === 'cat') {
      for (const s of [-1, 1]) for (const k of [-1, 0, 1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.34, 4), INK);
        w.position.copy(front).add(V(s * 0.3, -0.02 + k * 0.05, -0.05)); w.rotation.z = Math.PI / 2 + s * k * 0.18;
        this.bodyG.add(w);
      }
    }
  }

  private buildAnimalTail(look: Species, dark: THREE.Material, body: THREE.Material, surf: (d: THREE.Vector3, lift?: number) => { p: THREE.Vector3; n: THREE.Vector3 }) {
    const at = surf(V(0, -0.35, -1), -0.05).p;
    const g = new THREE.Group(); g.position.copy(at); this.bodyG.add(g);
    if (look === 'cat') {
      const pts = [V(0, 0, 0), V(0, 0.15, -0.25), V(0.05, 0.5, -0.35), V(0.2, 0.75, -0.25), V(0.3, 0.8, -0.05)];
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.07, 8), body));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), body); tip.position.copy(pts[4]); g.add(tip);
    } else if (look === 'dog') {
      const m = leaf(0.42, 0.22, 0.6, dark); m.rotation.x = -0.7; g.add(m);
    } else if (look === 'rabbit') {
      // a round cotton-ball tail
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), toon('#ffffff')); puff.position.set(0, 0.05, -0.08); g.add(outline(puff, 1.08));
    } else if (look === 'squirrel') {
      // a big bushy tail curling up the back
      const curve = new THREE.CatmullRomCurve3([V(0, 0, -0.1), V(0, 0.35, -0.5), V(0, 0.9, -0.55), V(0, 1.35, -0.25), V(0, 1.4, 0.1)]);
      for (let i = 0; i <= 8; i++) {
        const u = i / 8, p = curve.getPoint(u);
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.2 + Math.sin(u * Math.PI) * 0.17, 14, 10), i === 8 ? toon('#fff1dc') : body);
        puff.position.copy(p); g.add(outline(puff, 1.06));
      }
    } else if (look === 'fox') {
      // big fluffy tail with a white tip
      const m = leaf(0.85, 0.5, 0.75, body); m.rotation.x = -0.95; g.add(m);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), toon('#ffffff'));
      tip.position.set(0, Math.cos(0.95) * 0.78, -Math.sin(0.95) * 0.78); g.add(outline(tip, 1.08));
    } else {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), look === 'panda' ? DARK : dark); g.add(outline(m, 1.12));
    }
    this.tail = g;
  }

  /** the name tag's text (a ring beside the name once you're married) */
  setTag(text: string) {
    const was = this.tag; this.root.remove(was); (was.material as THREE.SpriteMaterial).map?.dispose(); was.material.dispose();
    this.tag = nameTag(this.opts.npc ? `★ ${text}` : text, !!this.opts.isMe, !!this.opts.npc);
    this.tag.center.set(0.5, 0); this.tag.position.copy(was.position); this.tag.visible = was.visible;
    this.tag.userData.base = this.tag.scale.clone(); this.root.add(this.tag);
  }
  /** Hide the name tag (e.g. while you look at the sky through your own eyes). */
  setTagVisible(v: boolean) { this.tag.visible = v; }

  /** Something the chick sits on and moves with (a scooter). */
  setVehicle(v: THREE.Object3D | null) {
    if (this.vehicle) this.root.remove(this.vehicle);
    this.vehicle = v;
    if (v) this.root.add(v);
  }

  /** Pick up (or put down) a band instrument: guitar, bass or sax are held; keys and mic are not. */
  setInstrument(id: string | null) {
    if (id === this.instrument) return;
    this.instrument = id;
    this.held.clear();
    const m = id ? heldModel(id) : null;
    if (!this.held.parent) this.bodyG.add(this.held);
    if (!m) return;
    if (id === 'sax') { m.position.set(0.05, -0.75, 1.15); m.rotation.set(-0.35, 0, 0.12); }
    else if (id === 'rod') { m.position.set(0.55, -0.25, 0.85); m.rotation.set(1.0, 0, -0.15); } // held out over the water
    else { m.position.set(0.05, -0.32, 1.02); m.rotation.set(0.1, 0, id === 'bass' ? 1.0 : 1.12); }
    this.held.add(m);
  }

  /** where the fishing line leaves the rod, in world space (if holding one) */
  rodTip(out: THREE.Vector3) {
    const tip = this.held.getObjectByName('tip');
    if (!tip || !this.held.visible) return null;
    tip.updateWorldMatrix(true, false);
    return tip.getWorldPosition(out);
  }

  /** Put swimwear on, or take it off: a swimsuit over the lower body with a stripe round its top
   *  edge (the duck one has a duck on the front, the melon one seeds), a swim cap over the head
   *  (hats and the head tuft come off under it; long ears poke through), and goggles on the cap. */
  setWear(id: string | null) {
    if (id === this.wear) return;
    this.wear = id;
    this.wearG.clear();
    if (!this.wearG.parent) this.bodyG.add(this.wearG);
    const w = SWIMWEAR.find((s) => s.id === id);
    for (const h of this.headwear) h.visible = !w;
    this.combG.visible = !w;
    // (on an egg baby the suit is inside the shell: only the cap and goggles show above its rim,
    // and there's no room for more without covering the eyes)
    const top = Math.PI * 0.56, capEdge = Math.PI * 0.3;
    this.furCut.value.set(w ? Math.cos(top) * 0.86 - 0.01 : -9, w ? Math.cos(capEdge) * 0.86 : 9);
    if (!w) return;
    // the suit: a skin a little outside the body, below the middle; its pattern painted around it
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = w.color; x.fillRect(0, 0, 256, 64);
    x.fillStyle = w.stripe; x.fillRect(0, 2, 256, 6);
    if (id === 'ring-melon') { x.fillStyle = '#2b2d33'; for (let k = 0; k < 22; k++) { x.beginPath(); x.ellipse((k * 47) % 256, 16 + ((k * 13) % 40), 2.5, 4, 0.3, 0, Math.PI * 2); x.fill(); } x.fillStyle = '#2f8a4e'; x.fillRect(0, 56, 256, 8); }
    if (id === 'ring-pink') { x.fillStyle = '#ffffff'; for (let k = 0; k < 16; k++) { x.beginPath(); x.arc((k * 37) % 256, 20 + ((k * 17) % 34), 3, 0, Math.PI * 2); x.fill(); } }
    if (id === 'ring-blue') { x.fillStyle = '#ffffff'; x.fillRect(0, 12, 256, 3); }
    if (id === 'ring-duck') {
      // a little duck on the front (the front of the body is the middle of the texture)
      x.fillStyle = '#fff1a8'; x.beginPath(); x.ellipse(192, 34, 14, 10, 0, 0, Math.PI * 2); x.fill(); x.beginPath(); x.arc(202, 22, 7, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ff8a3c'; x.beginPath(); x.moveTo(208, 21); x.lineTo(216, 23); x.lineTo(208, 25); x.fill(); x.fillStyle = '#2b2d33'; x.fillRect(203, 19, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const shell = (t0: number, t1: number, grow: number) => {
      const g = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, t0, t1 - t0), P = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { // the body's own egg shape, a touch bigger
        v.fromBufferAttribute(P, i);
        const k = 1 - 0.07 * v.y;
        let y = v.y * 0.86;
        if (v.y < -0.35) y = -0.35 * 0.86 + (v.y + 0.35) * 0.86 * 0.55;
        P.setXYZ(i, v.x * k * grow, y * grow, v.z * 0.94 * k * grow);
      }
      g.computeVertexNormals();
      return g;
    };
    const suit = new THREE.Mesh(shell(top, Math.PI, 1.03), toon('#ffffff', { map: tex }));
    this.wearG.add(suit);
    // its top edge: a rolled band round the body right where the suit ends
    const hy = Math.cos(top), hr = Math.sin(top) * (1 - 0.07 * hy) * 1.03 - 0.03;
    const hem = new THREE.Mesh(new THREE.TorusGeometry(hr, 0.025, 6, 32), toon(w.stripe)); hem.rotation.x = Math.PI / 2; hem.position.y = hy * 0.86 * 1.03; hem.scale.set(1, 0.94, 1); this.wearG.add(hem);
    // the cap: a smooth dome over the crown of the head, its rim a darker band
    const cap = new THREE.Mesh(shell(0, Math.PI * 0.3, 1.035), toon(w.color)); this.wearG.add(cap);
    const capRim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.03, 6, 28), toon(new THREE.Color(w.color).multiplyScalar(0.8).getStyle())); capRim.rotation.x = Math.PI / 2; capRim.position.y = 0.53; capRim.scale.set(1.02, 0.96, 1); this.wearG.add(capRim);
    // goggles on the cap: two lenses joined by a nose bridge, the strap round the cap
    for (const s of [-1, 1]) {
      const lens = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 16), toon('#7ec8ff')), 1.12);
      lens.rotation.x = Math.PI / 2 - 0.5; lens.position.set(s * 0.22, 0.66, 0.74); this.wearG.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 6), toon('#2b2d33')); bridge.rotation.z = Math.PI / 2; bridge.position.set(0, 0.68, 0.78); this.wearG.add(bridge);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.03, 6, 28), toon('#2b2d33')); strap.rotation.x = Math.PI / 2 - 0.45; strap.position.y = 0.6; this.wearG.add(strap);
  }

  setItem(item: string | null) {
    this.item = item;
    const d = item ? ITEMS[item] : undefined;
    this.cup.visible = !!d;
    this.cup.clear();
    this.bites = 0; this.eat = null;
    if (d && item) { const it = buildItem(item); this.cup.add(it); if (d.kind !== 'keep') this.eat = eatPlan(it, item); }
  }

  /** how big a held thing is out in the world (to put it down the same size) */
  cupScale() { this.cup.updateWorldMatrix(true, false); return this.cup.getWorldScale(new THREE.Vector3()).x; }
  /** how much of what's in the hand has been eaten (picking a half-eaten thing back up) */
  setBites(n: number) { this.bites = n; if (this.eat) setLeft(this.eat, 1 - n / BITES); }

  /** flash white for an instant (a hit lands on it) */
  flash(ms = 110) {
    if (!this.flashMesh) {
      this.flashMesh = new THREE.Mesh(this.body.geometry, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
      this.flashMesh.scale.setScalar(1.025); this.flashMesh.renderOrder = 3; this.flashMesh.visible = false; this.body.add(this.flashMesh);
    }
    this.flashT = ms / 1000;
  }

  /** hold this in both wings against the chest (null: put it away) */
  holdCatch(obj: THREE.Object3D | null) {
    this.hug.clear(); this.hug.visible = !!obj;
    this.cup.visible = !obj && !!this.item; // (whatever was in the hand is put down a moment)
    if (obj) { this.hug.add(obj); this.held.scale.setScalar(0.001); this.held.visible = false; } // the rod's put down to take it in both wings
  }

  playEmote(id: string) {
    this.emote = { id, t: 0, fired: false };
    if (id === 'sip' && this.item && ALCOHOL.includes(this.item)) this.tipsy = Math.min(90, this.tipsy + 22); // each sip, a little rosier
  }

  say(text: string) {
    if (this.bubble) { this.root.remove(this.bubble); this.bubble.material.map?.dispose(); this.bubble.material.dispose(); }
    this.bubble = chatBubble(text);
    this.bubble.center.set(0.5, 0);
    this.bubble.position.y = 3.2;
    this.bubble.userData.base = this.bubble.scale.clone();
    this.root.add(this.bubble);
    this.bubbleT = 5 + [...text].length * 0.08;
  }

  worldPoint(x: number, y: number, z: number) {
    return this.bodyG.localToWorld(V(x, y, z));
  }

  update(dt: number, t: number, fx: FX, camDir: THREE.Vector3) {
    if (this.eat) eatTick(this.eat); // (bite marks follow the food about in the hand)
    if (this.flashMesh) { this.flashT -= dt; this.flashMesh.visible = this.flashT > 0; (this.flashMesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, this.flashT / 0.06) * 0.9; }
    // in a swan boat you sit on the bench and pedal, whether at the stick or beside the friend who is
    const act = this.boat ? 'sit' : this.activity;
    this.spawnT += dt; this.strikeAge += dt;
    let tz = 0; // forward, toward what the chick faces (climbing a leaning wall)
    let ty = 0, tsx = 1, tsy = 1, tlean = 0, eyeY = 1, combRot = 0, legSwing = 0, legSit = 0, bob = 0;
    let wingL = 0.06, wingR = 0.06, wingFwd = 0, spin = 0, tilt = 0, punchL = 0, punchR = 0;
    if (this.beak) this.beak.scale.y = 0.75;

    if (act === 'idle') {
      if (this.moving) {
        if (this.egg) { const h = Math.abs(Math.sin(t * 7)); bob = h * 0.22; tsy = 1 + (h - 0.5) * 0.08; tsx = 1 - (h - 0.5) * 0.05; }
        else { const f = this.running ? 17 : 11; legSwing = Math.sin(t * f) * (this.running ? 0.9 : 0.6); bob = Math.abs(Math.sin(t * f)) * (this.running ? 0.12 : 0.07); }
        combRot = Math.sin(t * 11) * 0.15; tlean = this.running ? 0.2 : 0.08;
        wingL = wingR = (this.running ? 0.7 : 0.3) + Math.abs(Math.sin(t * (this.running ? 17 : 11))) * 0.3;
      } else {
        bob = Math.abs(Math.sin(t * 2.2)) * 0.04; combRot = Math.sin(t * 2.2) * 0.08;
        tsy = 1 + Math.sin(t * 4.4) * 0.02; tsx = 1 - Math.sin(t * 4.4) * 0.01; wingL = wingR = 0.1 + Math.sin(t * 2.2) * 0.06;
      }
    } else if (act === 'drum') {
      // on the clock (an NPC or someone idle) or, in the rhythm game, only when a note is hit:
      // 咚 the right stick on the drum's face with the kick pedal, 咔 the left stick across the rim
      const live = this.rhythm, ph = live ? Math.min(1, this.strikeAge / 0.25) : (t * 4) % 1, beat = live ? this.strikeLane : Math.floor(t * 4);
      this.sticks.forEach((p, i) => { const sw = (beat + i) % 2 === 0 ? Math.sin(ph * Math.PI) : 0; p.rotation.x = -0.9 + sw * 1.1; });
      wingFwd = -0.7 - Math.sin(ph * Math.PI) * 0.25; wingL = wingR = 0.35;
      // sitting on the throne, feet forward on the pedals (the right one pumping the kick drum)
      ty = this.egg ? 0 : -0.22; legSit = -1.15 + (beat % 2 === 0 ? Math.sin(ph * Math.PI) * 0.15 : 0);
      bob = Math.pow(1 - ph, 3) * 0.08; tsy = 1 - Math.pow(1 - ph, 4) * 0.05; tsx = 1 + Math.pow(1 - ph, 4) * 0.03;
      combRot = Math.sin(t * Math.PI * 2) * 0.2; eyeY = 0.6;
      if (live ? this.strikeNew : this.spawnT > 0.5) {
        this.spawnT = 0; this.strikeNew = false;
        const s = live ? (this.strikeLane ? -1 : 1) : Math.random() < 0.5 ? -1 : 1;
        fx.spawn('♪', ['#5b8def', '#ff5a4f', '#4a3426'][(Math.random() * 3) | 0], this.worldPoint(s * 0.6, 0.6, 0.3), V(s * 0.25, 0.9, 0.2), 1.4, 0.9);
      }
    } else if (act === 'play') {
      const ins = this.instrument, live = this.rhythm, ph = live ? Math.min(1, this.strikeAge / 0.3) : (t / 0.3) % 1, beat = live ? this.strikeLane : Math.floor(t / 0.3), hit = Math.pow(1 - ph, 3);
      eyeY = 0.55; combRot = Math.sin(t * Math.PI / 0.6) * 0.2;
      if (ins === 'podium') {
        // giving a talk: gesturing with a wing, nodding, beak moving as it speaks
        wingR = 0.6 + Math.abs(Math.sin(t * 2.2)) * 0.9; wingL = 0.25; wingFwd = -0.5; spin = Math.sin(t * 0.7) * 0.3;
        eyeY = 0.9; if (this.beak) this.beak.scale.y = 0.75 * (1 + Math.max(0, Math.sin(t * 11)) * 0.4);
      } else if (ins?.startsWith('boulder')) {
        // bouldering, on a loop everyone sees alike: chalk up, climb hold by hold (following the
        // wall's lean: in for a slab, out under an overhang), top out, drop to the mat, rest
        const w = BOULDER.walls[Number(ins.slice(7))] ?? BOULDER.walls[0], P = 13, top = BOULDER.h - 1.7;
        const u = (t + Number(ins.slice(7)) * 3.1) % P, prevU = (t - dt + Number(ins.slice(7)) * 3.1) % P;
        let h = 0;
        if (u < 1.2) { wingR = 0.4; wingFwd = 0.5 + Math.sin(u * 14) * 0.25; eyeY = 0.6; if (prevU > u && this.spawnT > 0.3) fx.spawn('∴', '#ffffff', this.worldPoint(0.4, -0.3, -0.3), V(0, 0.4, 0), 0.8, 0.6); } // chalk bag at the back
        else if (u < 8.2) {
          const p = (u - 1.2) / 7, step = Math.floor(p * 9), f = p * 9 - step, e = f * f * (3 - 2 * f);
          h = top * Math.min(1, (step + e) / 9);
          const side = step % 2; wingL = side ? 2.5 : 1.7; wingR = side ? 1.7 : 2.5; wingFwd = -0.55; legSwing = (side ? 1 : -1) * 0.5 * (1 - e); tlean = -0.04; eyeY = 0.85; // body upright, only the wings and feet reach the wall
        } else if (u < 9.4) { h = top; wingL = 2.6; wingR = 1.2 + Math.abs(Math.sin(u * 9)) * 1.2; wingFwd = -0.3; eyeY = 0.4; if (prevU < 8.2 || (u >= 8.2 && prevU < 8.2)) fx.spawn('完攀！🎉', '#ffd447', this.worldPoint(0, 1.2, 0), V(0, 0.8, 0), 1.6, 1.2); }
        else if (u < 10.0) { const f = (u - 9.4) / 0.6; h = top * (1 - f * f); wingL = wingR = 1.4; legSwing = 0.3; } // let go and drop
        else { const f = Math.min(1, (u - 10) / 0.3); tsy = 1 - Math.sin(f * Math.PI) * 0.12; tsx = 1 + Math.sin(f * Math.PI) * 0.08; } // a soft landing on the mat
        ty = h; tz = -h * Math.tan(w.angle); // the wall's face is that much nearer (overhang) or further (slab)
      } else if (ins?.startsWith('bag') || ins?.startsWith('ring')) {
        // boxing: guard up, bouncing on the toes, left-right jabs; in the ring, up on the canvas
        const ph2 = (t / 0.35) % 2, side = ph2 < 1 ? 0 : 1, ext = Math.pow(Math.sin((ph2 % 1) * Math.PI), 2);
        wingFwd = -1.05; wingL = wingR = 0.3; punchL = side === 0 ? -0.75 * ext : 0; punchR = side === 1 ? -0.75 * ext : 0;
        bob = Math.abs(Math.sin(t * 6)) * 0.05; tlean = 0.12 + ext * 0.05; eyeY = 0.7; combRot = Math.sin(t * 6) * 0.12;
        // (up on the ring's canvas: the ground there is the canvas, see groundHeight)
        if (ins.startsWith('bag') && ext > 0.95 && this.spawnT > 0.6) { this.spawnT = 0; fx.spawn('💥', '#ff8a3c', this.worldPoint((side ? 1 : -1) * 0.25, 0.5, 1.1), V(0, 0.6, 0.3), 1.0, 0.5); }
      } else if (ins?.startsWith('hoop')) {
        // ready to shoot: a little bounce on the spot, wings ready
        bob = Math.abs(Math.sin(t * 5)) * 0.05; wingFwd = -0.6; wingL = wingR = 0.45; eyeY = 0.8; combRot = Math.sin(t * 5) * 0.1;
      } else if (ins === 'guitar' || ins === 'bass') {
        // left wing on the neck, right wing strumming
        wingL = 0.9; wingFwd = -0.55; wingR = 0.25 + (beat % 2 ? hit : 1 - hit) * 0.5;
        bob = hit * (ins === 'bass' ? 0.05 : 0.08); tlean = Math.sin(t * 1.3) * 0.06;
      } else if (ins === 'sax') {
        wingFwd = -0.9; wingL = wingR = 0.5 + Math.sin(t * 9) * 0.05;
        tlean = -0.12 + Math.sin(t * 1.6) * 0.12; spin = Math.sin(t * 0.8) * 0.25; eyeY = 0.2;
      } else if (ins === 'keys') {
        wingFwd = -1.05; wingL = 0.35 + (beat % 2 ? hit : 0) * 0.25; wingR = 0.35 + (beat % 2 ? 0 : hit) * 0.25;
        bob = hit * 0.04; tlean = 0.12;
      } else {
        // singing at the mic: sway, one wing up, beak opening on the beat
        spin = Math.sin(t * Math.PI / 1.2) * 0.2; wingR = 1.25 + Math.sin(t * 2) * 0.2; wingL = 0.3 + Math.sin(t * 3) * 0.1;
        tlean = -0.06; eyeY = 0.35; if (this.beak) this.beak.scale.y = 0.75 * (1 + hit * 0.5);
      }
      if ((live ? this.strikeNew && this.spawnT > 0.25 : this.spawnT > 0.7) && !ins?.startsWith('hoop') && !ins?.startsWith('bag') && !ins?.startsWith('ring') && ins !== 'podium') {
        this.spawnT = 0; this.strikeNew = false;
        const col = ({ guitar: '#ff5a4f', bass: '#5b8def', sax: '#f2b632', keys: '#9b6bff', mic: '#ff6fae' } as Record<string, string>)[ins ?? ''] ?? '#5b8def';
        const s = Math.random() < 0.5 ? -1 : 1;
        fx.spawn(Math.random() < 0.7 ? '♪' : '♫', col, this.worldPoint(s * 0.5, 0.9, 0.4), V(s * 0.3, 0.9, 0.2), 1.5, 0.9);
      }
    } else if (act === 'fish') {
      // sitting on the edge of the pier, feet dangling, both wings on the rod
      ty = this.egg ? 0 : -0.22; legSit = -1.25 + Math.sin(t * 2) * 0.15; wingFwd = -0.8; wingL = wingR = 0.4;
      bob = Math.abs(Math.sin(t * 1.2)) * 0.02; combRot = Math.sin(t * 1.2) * 0.08; eyeY = 0.7;
    } else if (act === 'sleep') {
      ty = this.egg ? -0.1 : -0.3; tsy = 1 + Math.sin(t * 1.6) * 0.04; tsx = 1 - Math.sin(t * 1.6) * 0.02;
      eyeY = 0.1; combRot = -0.35; tlean = -0.05; wingL = wingR = 0;
      if (this.spawnT > 1.1) { this.spawnT = 0; fx.spawn(['Z', 'z', 'Z'][Math.floor(t) % 3], '#5a5fb8', this.worldPoint(0.3, 0.75, 0.2), V(0.25, 0.45, 0.05), 2.6, 0.8 + Math.random() * 0.4); }
    } else if (act === 'massage') {
      // lying face down on the futon, eyes closed, someone kneading your back
      const p = Math.max(0, Math.sin(t * 5));
      tilt = 1.35; ty = 0.78 - p * 0.03; tsy = 1 - p * 0.05; tsx = 1 + p * 0.04; eyeY = 0.12; combRot = Math.sin(t * 5) * 0.15;
      wingL = wingR = 1.2; wingFwd = -0.3; legSwing = Math.sin(t * 1.5) * 0.15;
      if (this.spawnT > 0.8) { this.spawnT = 0; fx.spawn(Math.random() < 0.5 ? '♥' : '~', Math.random() < 0.5 ? '#ff6f91' : '#ff9f43', this.worldPoint((Math.random() - 0.5) * 1.2, 0.7, 0), V((Math.random() - 0.5) * 0.3, 0.6, 0), 1.6, 0.7); }
    } else if (act === 'lie') {
      // flat on its back, feet kicking, looking at the sky
      tilt = -1.35; ty = 0.62; legSwing = Math.sin(t * 3) * 0.25; eyeY = 0.5 + Math.sin(t * 0.7) * 0.1;
      wingL = wingR = 0.9 + Math.sin(t * 1.5) * 0.1; tsy = 1 + Math.sin(t * 1.6) * 0.02;
    } else if (act === 'drive' && this.car) {
      ty = -0.12; wingFwd = -1.25; wingL = wingR = 0.6; tlean = this.moving ? 0.06 : 0; legSit = -1.4;
      bob = this.moving ? Math.abs(Math.sin(t * 22)) * 0.012 : 0; combRot = this.moving ? -0.45 : 0;
    } else if (act === 'drive' && this.skate) {
      // standing on the board side-on as skaters stand, knees soft, wings out for balance;
      // rolling along, one foot pushes off now and then and the other rides
      ty = 0.21; spin = 1.2; eyeY = 0.7; // side-on, both feet along the deck (the face still turned to where it's going) wingL = wingR = 0.55 + Math.sin(t * 2.3) * 0.08; wingFwd = -0.2;
      if (this.moving) {
        const ph = (t * 0.9) % 1;
        if (ph < 0.45) { legSwing = Math.sin((ph / 0.45) * Math.PI * 2) * 0.75; bob = Math.abs(Math.sin((ph / 0.45) * Math.PI)) * 0.04; tlean = 0.1; }
        else { tsy = 0.96; tsx = 1.02; tlean = 0.06; combRot = -0.25; }
      } else { tsy = 0.98; }
    } else if (act === 'drive') {
      // sitting on the scooter seat, wings on the handlebars
      ty = 0.62; legSit = -1.0; wingFwd = -1.1; wingL = wingR = 0.75; tlean = this.moving ? 0.12 : 0.04; // up on the (life-size) seat, wings out to the grips
      bob = this.moving ? Math.abs(Math.sin(t * 14)) * 0.025 : 0; combRot = this.moving ? -0.3 + Math.sin(t * 14) * 0.1 : 0;
    } else if (act === 'ride') {
      ty = this.egg ? 0 : -0.22; legSit = -1.25; eyeY = 0.55; combRot = Math.sin(t * 3) * 0.15;
      wingL = wingR = 0.4 + Math.abs(Math.sin(t * 3)) * 0.5;
      if (this.spawnT > 1.6) { this.spawnT = 0; fx.spawn(Math.random() < 0.5 ? '♪' : '✨', '#ff8a80', this.worldPoint(0, 1.0, 0.2), V(0, 0.7, 0), 1.6, 0.8); }
    } else if (act === 'sit') {
      ty = this.egg ? 0 : -0.22; legSit = -1.25; bob = Math.abs(Math.sin(t * 1.8)) * 0.02; combRot = Math.sin(t * 1.8) * 0.06;
      wingL = wingR = 0.08;
    }

    // swimming: sink to the neck, bob, and paddle with both wings
    if (this.swimming) {
      ty = -1.15 + Math.sin(t * 2.4) * 0.05; tlean = 0.15; legSwing = Math.sin(t * 8) * 0.6;
      wingL = 0.9 + Math.sin(t * 6) * 0.5; wingR = 0.9 + Math.sin(t * 6 + Math.PI) * 0.5; wingFwd = -0.6 + Math.sin(t * 6) * 0.3;
      if (this.spawnT > 0.35 && this.moving) { this.spawnT = 0; fx.spawn('∘', '#ffffff', this.worldPoint(0, -0.9, -0.6), V((Math.random() - 0.5) * 0.4, 0.3, 0), 0.8, 0.5); }
    }
    if (this.diving) {
      ty = 1.4 + Math.sin(t * 1.6) * 0.15; tlean = this.moving ? 0.75 : 0.2; legSwing = Math.sin(t * (this.moving ? 9 : 3)) * 0.7;
      wingL = 0.7 + Math.sin(t * 3.5) * 0.5; wingR = 0.7 + Math.sin(t * 3.5 + Math.PI) * 0.5; wingFwd = -0.3 + Math.sin(t * 3.5) * 0.25;
      if (this.spawnT > 0.9) { this.spawnT = 0; for (let k = 0; k < 2; k++) fx.spawn('∘', '#e6f7ff', this.worldPoint(0.05 * k, 0.55, 0.55), V((Math.random() - 0.5) * 0.2, 0.9 + k * 0.2, 0), 2.2, 0.5 + k * 0.2); }
    }
    // after a drink: a rosy face, a slow happy sway, now and then a little hiccup bubble
    if (this.tipsy > 0) {
      this.tipsy = Math.max(0, this.tipsy - dt);
      const g = Math.min(1, this.tipsy / 30);
      if (act === 'idle' || act === 'sit') { spin += Math.sin(t * 1.3) * 0.09 * g; tlean += Math.sin(t * 0.9) * 0.05 * g; }
      if (g > 0.4 && Math.random() < dt * 0.08) fx.spawn('♪', '#ff8fa3', this.worldPoint(0.3, 1.3, 0.3), V(0.1, 0.5, 0), 1.0, 0.6);
    }
    if (this.flush) this.flush.opacity = Math.min(0.6, this.tipsy / 40);
    // hugging a catch: both wings forward round it, chin up, a happy little bounce
    if (this.hug.visible) { wingFwd = -1.2; wingL = wingR = 0.55; eyeY = 0.9; combRot = 0.25; bob += Math.abs(Math.sin(t * 5)) * 0.05; }
    // carrying something: bring the right wing forward so it holds it out in front
    if (this.item && this.cup.visible && (act === 'idle' || act === 'sit' || act === 'lie')) { wingFwd = Math.min(wingFwd, -0.5); wingR = Math.max(wingR, 0.3); }
    // Thai boxing moves, on top of whatever else
    let kickLeg = 0, reachL = 1, reachR = 1; // how far each wing is stretched (1 = at rest)
    if (this.fight) {
      const f = this.fight, baseY = ty; f.t += dt;
      const u = (d: number) => Math.min(1, f.t / d), out = (d: number) => Math.sin(u(d) * Math.PI);
      wingFwd = -1.05; wingL = wingR = 0.3; punchL = punchR = 0; eyeY = 0.7; tlean = 0.1; bob = Math.abs(Math.sin(t * 5)) * 0.04;
      switch (f.move) {
        case 'jab': punchL = -0.85 * out(0.3); tlean = 0.15 + out(0.3) * 0.1; break;
        case 'cross': punchR = -0.9 * out(0.4); spin = -out(0.4) * 0.35; tlean = 0.2; break;
        case 'kick': kickLeg = 1.5 * out(0.55); spin = out(0.55) * 0.6; tlean = -0.25 * out(0.55); bob = out(0.55) * 0.15; break;
        case 'knee': kickLeg = 1.1 * out(0.45); tlean = 0.25 * out(0.45); wingFwd = -1.4; bob = out(0.45) * 0.2; break;
        case 'block': wingFwd = -1.5; wingL = wingR = 0.05; tlean = -0.05; eyeY = 0.3; bob = 0; break;
        case 'hit': tlean = -0.35 * out(0.4); eyeY = 0.1; wingL = wingR = 0.6; spin = Math.sin(f.t * 30) * 0.1 * (1 - u(0.4)); break;
        case 'ko': tilt = -1.35 * u(0.5); ty = baseY + 0.62 * u(0.5); eyeY = 0.05; wingL = wingR = 1.0; bob = 0; break;
        // the referee (on the winner's -x side) holds the winner's wing up: each reaches the wing
        // nearest the other high overhead, stretched out, so they meet above the gap between them
        case 'raised': wingL = 2.3; wingR = 0.35; wingFwd = 0.55; reachL = 2.0; bob = Math.abs(Math.sin(t * 5)) * 0.08; eyeY = 0.35; tlean = -0.12; break;
        case 'ref': wingR = 2.3; wingL = 0.25; wingFwd = 0.55; reachR = 2.0; bob = 0; eyeY = 0.8; tlean = -0.05; break;
        case 'win': wingL = wingR = 2.6; wingFwd = 0; bob = Math.abs(Math.sin(f.t * 6)) * 0.25; eyeY = 0.4; tlean = -0.1; break;
      }
    }
    // emotes play on top of the activity
    const e = this.emote;
    if (e) {
      e.t += dt;
      const k = e.t;
      switch (e.id) {
        case 'wave': wingR = 1.6 + Math.sin(k * 16) * 0.45; tlean = -0.05; break;
        case 'heart':
          tsy *= 1 + Math.sin(k * 8) * 0.04; eyeY = 0.5;
          if (!e.fired || (k > 0.5 && k - dt <= 0.5)) {
            e.fired = true;
            for (let i = 0; i < 3; i++) fx.spawn('♥', '#ff4d6d', this.worldPoint((i - 1) * 0.5, 1.0, 0.3), V((i - 1) * 0.3, 0.9, 0.1), 1.6, 0.9);
          }
          break;
        case 'dance': spin = Math.sin(k * 4) * 0.9; bob += Math.abs(Math.sin(k * 10)) * 0.12; wingL = wingR = 0.4 + Math.abs(Math.sin(k * 10)) * 0.6; combRot = Math.sin(k * 10) * 0.3; break;
        case 'kiss': {
          tlean = k < 0.5 ? Math.sin((k / 0.5) * Math.PI) * 0.3 : 0; combRot = tlean;
          wingL = wingR = k < 0.7 ? 0.4 + Math.sin(t * 22) * 0.35 : 0.1;
          if (!e.fired && k > 0.2) {
            e.fired = true;
            const bp = this.worldPoint(0, -0.05, 1.2);
            fx.spawn('chu~', '#ff4d6d', bp, camDir.clone().multiplyScalar(0.9).add(V(0, 0.35, 0)), 1.8, 1.1);
            fx.spawn('♥', '#ff4d6d', bp.clone().add(V(0.2, 0.15, 0)), camDir.clone().multiplyScalar(0.7).add(V(0.3, 0.6, 0)), 2.0, 0.8);
          }
          break;
        }
        case 'jump': bob += Math.sin(Math.min(k / 0.6, 1) * Math.PI) * 0.7; wingL = wingR = 0.9; tsy *= k < 0.1 ? 0.9 : 1.05; break;
        case 'ollie': {
          // pop the tail, both up together, land: the board comes up under the feet
          const f = Math.min(k / 0.65, 1), up = Math.sin(f * Math.PI) * 0.75;
          bob += up; wingL = wingR = 1.0; tsy *= k < 0.08 ? 0.88 : 1.04;
          if (this.vehicle) { this.vehicle.position.y = up; this.vehicle.rotation.x = -Math.sin(Math.min(1, f * 2.5) * Math.PI) * 0.35 * (f < 0.4 ? 1 : 0); }
          break;
        }
        case 'sip': tlean = -0.18; eyeY = 0.45; wingFwd = -1.2; wingR = 0.7; break;
        case 'cheers': {
          // raise the glass up and out, clink, and a happy little bounce
          const u = Math.min(1, k / 0.45);
          wingR = 0.6 + u * 0.9; wingFwd = -1.0 - u * 0.25; tlean = -0.1 * u; eyeY = 0.5; bob += k > 0.45 && k < 0.9 ? Math.sin(((k - 0.45) / 0.45) * Math.PI) * 0.12 : 0;
          if (!e.fired && k > 0.45) { e.fired = true; fx.spawn(this.item && ITEMS[this.item]?.kind === 'drink' ? '🍻' : '🎉', '#ffd447', this.worldPoint(0.45, 1.35, 0.6), V(0.1, 0.7, 0), 1.6, 1.0); fx.spawn('乾杯！', '#ff8a3c', this.worldPoint(0, 1.6, 0.4), V(0, 0.6, 0), 1.6, 1.1); }
          break;
        }
        case 'catch': bob += Math.sin(Math.min(k / 0.5, 1) * Math.PI) * 0.4; wingL = wingR = 1.2; eyeY = 0.4; combRot = 0.3; break;
        case 'swing': { const u = Math.min(1, k / 0.6); wingR = u < 0.3 ? 0.9 + u * 2 : 1.5 + Math.sin(u * Math.PI) * 0.8; wingFwd = u < 0.3 ? 0.4 : -1.0; tlean = u < 0.3 ? -0.1 : 0.15; spin = u < 0.3 ? 0.35 : -0.25; break; }
        case 'shoot': { const u = Math.min(1, k / 0.5); bob += Math.sin(u * Math.PI) * 0.45; wingL = wingR = 0.6 + u * 1.2; wingFwd = -0.9 + u * 0.4; tlean = -0.15; break; }
        case 'bow': tlean = Math.sin(Math.min(1, k / 1.4) * Math.PI) * 0.55; eyeY = 0.15; wingL = wingR = 0.05; break;
        case 'set': {
          // an overhead pass: spring up, both wings raised above the head, then come down soft
          const u = Math.min(1, k / 0.8), up = Math.sin(u * Math.PI);
          bob += up * 0.55; wingL = wingR = 1.35 + up * 0.25; wingFwd = -0.35; tlean = -0.12 * up; eyeY = 0.85; combRot = 0.2 * up;
          legSwing = Math.sin(u * Math.PI) * 0.25; tsy *= u < 0.12 ? 0.92 : 1.04;
          break;
        }
        case 'bump': {
          // a volleyball dig: knees bent, wings together out in front and low, then a lift up through the ball
          const u = Math.min(1, k / 0.55), crouch = u < 0.45 ? u / 0.45 : 1 - (u - 0.45) / 0.55;
          tsy *= 1 - crouch * 0.12; tsx *= 1 + crouch * 0.06; ty -= crouch * 0.12; bob += u > 0.45 ? Math.sin(((u - 0.45) / 0.55) * Math.PI) * 0.12 : 0;
          wingL = wingR = 0.15; wingFwd = -1.25 + crouch * 0.25; tlean = 0.2 * crouch; eyeY = 0.6;
          break;
        }
        case 'angry': {
          // in a huff: puffed up, wings planted on the hips, stamping one foot then the other,
          // eyes narrowed, a cross-vein mark popping and steam puffing off the top
          const stamp = Math.max(0, Math.sin(k * 11));
          tsx *= 1.06; tsy *= 1.04 - stamp * 0.03; wingL = wingR = 0.75; wingFwd = 0.35; eyeY = 0.45; tlean = 0.08;
          legSwing = Math.sin(k * 11) * 0.35; bob += stamp * 0.05; combRot = Math.sin(k * 22) * 0.25;
          if (!e.fired) { e.fired = true; fx.spawn('💢', '#e8333c', this.worldPoint(0.5, 1.05, 0.4), V(0.2, 0.5, 0), 1.7, 1.2); }
          if (Math.floor(k / 0.35) !== Math.floor((k - dt) / 0.35)) fx.spawn('💨', '#ffffff', this.worldPoint((Math.random() - 0.5) * 0.4, 1.15, 0), V((Math.random() - 0.5) * 0.6, 1.1, 0), 1.1, 0.7);
          break;
        }
        case 'trip': {
          // bumped into someone: pitch forward onto the tummy, wiggle, and pop back up
          const down = k < 0.25 ? k / 0.25 : k < 1.15 ? 1 : Math.max(0, 1 - (k - 1.15) / 0.4);
          tilt = 1.3 * down; ty = Math.max(ty, 0.55 * down); wingL = wingR = 0.3 + down * 0.9; eyeY = 0.2;
          legSwing = down > 0.9 ? Math.sin(k * 14) * 0.5 : 0;
          if (!e.fired && k > 0.3) { e.fired = true; for (let i = 0; i < 3; i++) fx.spawn(i === 1 ? '💫' : '⭐', '#ffd447', this.worldPoint((i - 1) * 0.4, 0.9, 0.6), V((i - 1) * 0.3, 0.7, 0), 1.2, 0.8); }
          break;
        }
      }
      if (k > (EMOTE_DUR[e.id] ?? 1.5)) { this.emote = null; if (e.id === 'ollie' && this.vehicle) { this.vehicle.position.y = 0; this.vehicle.rotation.x = 0; } }
    }

    this.blinkT -= dt;
    if (this.blinkT < 0) this.blinkT = 2.5 + Math.random() * 2.5;
    if (act !== 'sleep' && this.blinkT < 0.12) eyeY = 0.1;

    // apply
    this.rig.position.y = damp(this.rig.position.y - (this.rig.userData.bob ?? 0), ty, 6, dt) + bob;
    this.rig.position.z = damp(this.rig.position.z, tz + (this.boat?.z ?? 0), 6, dt);
    this.rig.position.x = this.boat?.x ?? 0;
    this.rig.userData.bob = bob;
    this.rig.rotation.y = damp(this.rig.rotation.y, spin, 10, dt);
    this.rig.rotation.x = damp(this.rig.rotation.x, tilt, 6, dt);
    const bg = this.bodyG;
    bg.scale.set(damp(bg.scale.x, tsx, 12, dt), damp(bg.scale.y, tsy, 12, dt), damp(bg.scale.z, tsx, 12, dt));
    bg.rotation.x = damp(bg.rotation.x, tlean, 8, dt);
    this.combG.rotation.x = damp(this.combG.rotation.x, combRot, 10, dt);
    for (const eye of this.eyes) eye.scale.y = damp(eye.scale.y, 0.3 * eyeY, 25, dt);
    this.wings.forEach((w, i) => {
      const sd = i ? 1 : -1, up = i ? wingR : wingL;
      w.rotation.z = damp(w.rotation.z, sd * up, 14, dt);
      w.rotation.x = damp(w.rotation.x, wingFwd + (i ? punchR : punchL), 18, dt);
      const st = damp(w.scale.y, i ? reachR : reachL, 10, dt); w.scale.set(1, st, 1);
      if (this.gloves[i]) this.gloves[i].scale.y = 1 / st; // the glove keeps its shape on a stretched arm
    });
    // pedalling: the feet go round, one up as the other goes down
    const pedalK = this.boat && this.pedal > 0.02 ? this.pedal : 0;
    if (pedalK) this.pedalPh += dt * (5 + pedalK * 6);
    this.legs.forEach((l, i) => { l.rotation.x = damp(l.rotation.x, i === 1 && kickLeg ? -kickLeg : pedalK ? legSit + Math.sin(this.pedalPh + i * Math.PI) * 0.35 * pedalK : legSit || legSwing * (i ? 1 : -1), 22, dt); });
    const show = (o: THREE.Object3D, on: boolean, s = 1) => {
      const v = damp(o.scale.x / s, on ? 1 : 0.001, 10, dt);
      o.scale.setScalar(v * s); o.visible = v > 0.01;
    };
    for (const p of this.sticks) show(p, act === 'drum');
    show(this.held, (act === 'play' || act === 'fish') && !!this.held.children.length && !this.hug.visible);
    const boxingNow = !!this.fight || (act === 'play' && !!this.instrument && (this.instrument.startsWith('bag') || this.instrument.startsWith('ring')));
    for (const g of this.gloves) g.visible = boxingNow;
    if (this.tail) this.tail.rotation.z = Math.sin(t * (this.moving || this.emote ? 14 : 5)) * 0.4;
    this.hands.forEach((h) => {
      const on = act === 'massage';
      const ph = Math.max(0, Math.sin(t * 5 + (h.userData.s > 0 ? Math.PI : 0)));
      // pressing down on the back (the rig is tipped forward, so its -z is up)
      h.position.set(h.userData.s * 0.4, BODY_Y + 0.05, -1.0 - (1 - ph) * 0.22 + (on ? 0 : -0.6));
      show(h, on);
      if (h.visible) h.scale.y *= 0.7 * (1 - ph * 0.2);
    });
    // cup: held at the side, raised to the beak while sipping
    if (this.cup.visible && this.item) {
      const sipping = this.emote?.id === 'sip';
      // in the hand: wherever the wing tip (or paw) is right now
      this.hand.updateWorldMatrix(true, false);
      const hand = this.bodyG.worldToLocal(this.hand.getWorldPosition(_hp));
      let tp = hand.clone().add(V(0.04, 0.12, 0.08));
      let open = 0;
      if (sipping) {
        // bring the item's mouth point right up to the beak, then take two bites
        const k = this.emote!.t, bite = k > 0.3 ? Math.max(0, Math.sin((k - 0.3) * 9)) : 0;
        tp = this.mouth.clone().sub(mouthPoint(this.item).multiplyScalar(this.cup.scale.x)).add(V(0, 0, 0.04 - bite * 0.07));
        open = bite;
        this.biteT -= dt;
        if (bite > 0.95 && this.biteT <= 0) {
          this.biteT = 0.3;
          // the first bite of each go takes some away (a sip lowers the drink)
          if (!this.emote!.fired && this.eat) { this.emote!.fired = true; setLeft(this.eat, 1 - ++this.bites / BITES); }
          const drink = !!this.item && ITEMS[this.item]?.kind === 'drink';
          const at = this.bodyG.localToWorld(this.mouth.clone());
          for (let i = 0; i < 3; i++) fx.spawn(drink ? '°' : '✦', drink ? '#9fd8ff' : '#e0a95a', at, V((Math.random() - 0.5) * 0.6, drink ? 0.8 : -0.3, (Math.random() - 0.5) * 0.6), 0.7, 0.35);
        }
      }
      // swinging a racket: draw it back, then sweep it forward and up, the wing going with it
      let rx = 0, rz = 0, snap = 14;
      const em = this.emote;
      if (em?.id === 'swing') {
        // the racket stays in the hand; it tips back and then forward as the wing swings
        const k = Math.min(1, em.t / 0.6);
        rx = k < 0.3 ? -(k / 0.3) * 1.0 : -1.0 + ((k - 0.3) / 0.7) * 2.4; snap = 40;
      } else if (em?.id === 'wave' && ITEMS[this.item]?.kind === 'keep') {
        // waving something you hold: the wing lifts it, and it shakes
        rz = Math.sin(em.t * 16) * 0.35; snap = 30;
      }
      this.cup.position.lerp(tp, 1 - Math.exp(-snap * dt));
      this.cup.rotation.x = damp(this.cup.rotation.x, rx, snap, dt);
      this.cup.rotation.z = damp(this.cup.rotation.z, rz, snap, dt);
      if (this.beak) this.beak.scale.y = 0.75 * (1 + open * 0.45);
    }
    // names and speech grow with distance so they stay readable when the camera is far away
    const far = Math.min(3.2, Math.max(1.15, this.root.getWorldPosition(_wp).distanceTo(labelCam) / 8));
    this.tag.scale.copy(this.tag.userData.base).multiplyScalar(far);
    if (this.bubble) {
      this.bubble.scale.copy(this.bubble.userData.base).multiplyScalar(far);
      this.bubble.position.y = 2.75 + this.tag.scale.y + 0.1;
    }
    if (this.bubble) {
      this.bubbleT -= dt;
      this.bubble.material.opacity = Math.min(1, this.bubbleT * 2);
      if (this.bubbleT <= 0) { this.root.remove(this.bubble); this.bubble.material.map?.dispose(); this.bubble.material.dispose(); this.bubble = null; }
    }
  }

  /** The object raycasts should hit when someone taps this chick. */
  get hitTarget() { return this.body; }

  dispose() {
    this.root.removeFromParent();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
    if (this.bubble) { this.bubble.material.map?.dispose(); this.bubble.material.dispose(); }
  }
}

/** a standing helper (coach, keeper) turns to look at a player who comes near, and back to its
 *  post when they leave; `home` is its usual facing, remembered the first time */
export function lookAtVisitor(c: Chick, who: { x: number; z: number } | null, dt: number, near = 7) {
  const r = c.root;
  if (r.userData.fixedFacing) return; // a lifeguard keeps watching the water
  if (r.userData.homeRy === undefined) r.userData.homeRy = r.rotation.y;
  const p = r.position, close = who && Math.hypot(who.x - p.x, who.z - p.z) < near;
  const want = close ? Math.atan2(who!.x - p.x, who!.z - p.z) : (r.userData.homeRy as number);
  let d = want - r.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
  r.rotation.y += d * (1 - Math.exp(-5 * dt));
}
