import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toon } from './chick';
import { FONT } from './fx';
import { markDynamic } from './bake';
import type { Colliders } from './world';
import { SEA_Y } from '../shared/constants';

// 小雞渡輪: the little ferry between the park and the circuit's island. On each shore a timber
// jetty on piles runs out from the sand into water deep enough for the boat, with a ticket kiosk,
// the route board and a bench at its head; the ferry lies alongside the end, its lines on the
// bollards. When you board, it casts off and carries you across (main.ts films the crossing).

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o;
}
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const WOOD = toon('#b88a5a'), WOOD_D = toon('#8a6440'), PILE = toon('#6f5236'), WHITE = toon('#f7f5ef'), NAVY = toon('#1e4f9a');
const RED = toon('#d8463c'), DARK = toon('#2b2d33'), STEEL = new THREE.MeshPhongMaterial({ color: '#c9ced6', shininess: 70 });
const GLASS = toon('#5d7f99'), ROPE = toon('#d9c9a3'), LAMP = new THREE.MeshBasicMaterial({ color: '#fff2c4' });

/** the ferry: a white hull with a blue boot stripe and red below the waterline, a wheelhouse with
 *  its windows all round, an open stern deck with benches for the passengers, rails, life rings,
 *  a mast with its flag and lights. Forward is +z; the deck is at y 0.9 above the water. */
export function ferryBoat() {
  const g = new THREE.Group();
  const L = 9, B = 3.2;
  // the hull: a section swept along, fine at the bow, full at the stern
  const hullGeo = new THREE.BufferGeometry(), pos: number[] = [], col: number[] = [], idx: number[] = [];
  const ST = 28, AR = 14, white = new THREE.Color('#f7f5ef'), blue = new THREE.Color('#1e4f9a'), red = new THREE.Color('#c23b33');
  for (let i = 0; i <= ST; i++) {
    const t = i / ST, z = -L / 2 + t * L;
    const fine = t > 0.7 ? Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.3) ** 2)) : 1; // (the bow narrowing to the stem)
    const hw = (B / 2) * Math.max(0.03, fine) * (t < 0.06 ? 0.93 + t : 1), top = 0.95 + (t > 0.75 ? (t - 0.75) * 1.2 : 0), keel = -0.55 + (t > 0.8 ? (t - 0.8) * 1.5 : 0);
    for (let j = 0; j <= AR; j++) {
      const a = (j / AR) * Math.PI; // from the right gunwale down round the bottom to the left
      const s = Math.sin(a), c = Math.cos(a);
      const x = hw * Math.sign(c) * Math.abs(c) ** 0.55, y = top - (top - keel) * s ** 1.6;
      pos.push(x, y, z);
      const cc = y > 0.55 ? white : y > 0.3 ? blue : red; col.push(cc.r, cc.g, cc.b);
    }
  }
  for (let i = 0; i < ST; i++) for (let j = 0; j < AR; j++) { const a = i * (AR + 1) + j, b = a + AR + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hullGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  hullGeo.setIndex(idx); hullGeo.computeVertexNormals();
  mesh(g, hullGeo, toon('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), 0, 0, 0);
  // the deck, a rubbing strake along the gunwale
  const deckShape = new THREE.Shape(); deckShape.moveTo(-B / 2 + 0.08, -L / 2 + 0.1); deckShape.lineTo(B / 2 - 0.08, -L / 2 + 0.1); deckShape.lineTo(B / 2 - 0.08, 1.6); deckShape.quadraticCurveTo(B / 2 - 0.2, 3.8, 0, L / 2 - 0.1); deckShape.quadraticCurveTo(-B / 2 + 0.2, 3.8, -B / 2 + 0.08, 1.6); deckShape.lineTo(-B / 2 + 0.08, -L / 2 + 0.1);
  mesh(g, new THREE.ShapeGeometry(deckShape, 12).rotateX(Math.PI / 2), toon('#c9b18a', { side: THREE.DoubleSide }), 0, 0.9, 0);
  for (const s of [-1, 1]) mesh(g, new RoundedBoxGeometry(0.1, 0.12, L * 0.72, 1, 0.04), WOOD_D, s * (B / 2 + 0.01), 0.82, -0.9);
  // the hull's name, both sides
  const name = canvasTex(512, 96, (c, W, H) => { c.fillStyle = '#f7f5ef'; c.fillRect(0, 0, W, H); c.fillStyle = '#1e4f9a'; c.font = `900 60px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('小雞號 CHICK FERRY', W / 2, H / 2 + 2); });
  for (const s of [-1, 1]) { const n = mesh(g, new THREE.PlaneGeometry(2.8, 0.42), toon('#ffffff', { map: name }), s * (B / 2 + 0.012), 0.72, 1.4, false); n.rotation.y = s * Math.PI / 2; }
  // the wheelhouse amidships: white walls, a band of windows all round, a blue roof
  const wh = new THREE.Group(); wh.position.set(0, 0.9, 0.9); g.add(wh);
  mesh(wh, new RoundedBoxGeometry(2.5, 1.0, 3.2, 2, 0.08), WHITE, 0, 0.5, 0);
  mesh(wh, new RoundedBoxGeometry(2.52, 0.62, 3.0, 2, 0.06), GLASS, 0, 1.25, 0);
  for (const sx of [-1.21, 1.21]) for (const z of [-1.0, 0, 1.0]) mesh(wh, box(0.06, 0.62, 0.08), WHITE, sx, 1.25, z);
  mesh(wh, new RoundedBoxGeometry(2.8, 0.14, 3.6, 2, 0.05), NAVY, 0, 1.63, 0);
  // a door aft, life rings on the sides
  mesh(wh, box(0.8, 1.5, 0.04), toon('#3a5f9f'), 0, 0.85, -1.62);
  for (const s of [-1, 1]) { const lr = mesh(wh, new THREE.TorusGeometry(0.28, 0.08, 8, 20), RED, s * 1.29, 0.55, 0.6); lr.rotation.y = Math.PI / 2; for (let k = 0; k < 4; k++) { const b = mesh(wh, box(0.04, 0.17, 0.12), WHITE, s * 1.3, 0.55 + Math.cos(k * Math.PI / 2) * 0.28, 0.6 + Math.sin(k * Math.PI / 2) * 0.28); b.rotation.x = -k * Math.PI / 2; } }
  // the mast on the roof: its flag, the white masthead light
  mesh(wh, new THREE.CylinderGeometry(0.035, 0.04, 1.3, 8), STEEL, 0, 2.35, -0.6);
  mesh(wh, new THREE.SphereGeometry(0.07, 10, 8), LAMP, 0, 3.02, -0.6, false);
  const flag = canvasTex(128, 80, (c, W, H) => { c.fillStyle = '#ffd23f'; c.fillRect(0, 0, W, H); c.font = `60px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🐥', W / 2, H / 2 + 4); });
  const fl = mesh(wh, new THREE.PlaneGeometry(0.6, 0.38), toon('#ffffff', { map: flag, side: THREE.DoubleSide }), 0, 2.75, -0.92, false); fl.rotation.y = Math.PI / 2;
  // the stern deck: two benches facing in, the rail round it, a flag staff at the stern
  for (const s of [-1, 1]) {
    mesh(g, new RoundedBoxGeometry(0.42, 0.06, 2.6, 1, 0.02), WOOD, s * 1.1, 1.35, -2.6);
    mesh(g, new RoundedBoxGeometry(0.06, 0.4, 2.6, 1, 0.02), WOOD, s * 1.36, 1.6, -2.6);
    for (const z of [-3.7, -1.5]) mesh(g, box(0.36, 0.45, 0.05), STEEL, s * 1.1, 1.12, z);
  }
  const railPts = [V3(B / 2 - 0.1, 0, -L / 2 + 0.15), V3(B / 2 - 0.1, 0, 1.6), V3(B / 2 - 0.25, 0, 3.4), V3(0, 0, L / 2 - 0.15), V3(-B / 2 + 0.25, 0, 3.4), V3(-B / 2 + 0.1, 0, 1.6), V3(-B / 2 + 0.1, 0, -L / 2 + 0.15)];
  const rail = new THREE.CatmullRomCurve3(railPts, false, 'catmullrom', 0.1);
  mesh(g, new THREE.TubeGeometry(rail, 64, 0.03, 6), STEEL, 0, 1.85, 0);
  for (let k = 0; k <= 16; k++) { const p = rail.getPoint(k / 16); mesh(g, new THREE.CylinderGeometry(0.022, 0.022, 0.95, 6), STEEL, p.x, 1.38, p.z); }
  mesh(g, new THREE.TubeGeometry(new THREE.LineCurve3(V3(-B / 2 + 0.1, 0, -L / 2 + 0.15), V3(B / 2 - 0.1, 0, -L / 2 + 0.15)), 4, 0.03, 6), STEEL, 0, 1.85, 0);
  // red and green sidelights on the wheelhouse front corners
  mesh(wh, box(0.08, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: '#ff3b30' }), -1.27, 0.9, 1.5, false);
  mesh(wh, box(0.08, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: '#30d158' }), 1.27, 0.9, 1.5, false);
  // fenders hung over the side
  for (const s of [-1, 1]) for (const z of [-2.5, 0, 2.2]) mesh(g, new THREE.CapsuleGeometry(0.11, 0.3, 4, 10), DARK, s * (B / 2 + 0.1), 0.55, z);
  markDynamic(g);
  return g;
}

export interface Pier { head: { x: number; z: number }; end: { x: number; z: number }; ry: number }
/** the point on the boat's stern deck a passenger stands, and the boat's berth at a pier */
export function berth(p: Pier) {
  const d = V3(p.end.x - p.head.x, 0, p.end.z - p.head.z).normalize(), side = V3(d.z, 0, -d.x);
  const c = V3(p.end.x, 0, p.end.z).addScaledVector(d, -4.6).addScaledVector(side, 1.2 + 1.7);
  return { x: c.x, z: c.z, ry: Math.atan2(d.x, d.z) };
}

/** a jetty from the sand out to the boat, and the terminal at its head. `ground(x, z)` is the
 *  land's height (the planks start on the sand), `to` the name on the route board. */
export function ferryPier(parent: THREE.Object3D, p: Pier, col: Colliders, to: string, ground: (x: number, z: number) => number, bedAt: (x: number, z: number) => number, glow?: THREE.Vector3[]) {
  const g = new THREE.Group(); parent.add(g);
  const d = V3(p.end.x - p.head.x, 0, p.end.z - p.head.z), len = d.length(); d.normalize();
  const side = V3(d.z, 0, -d.x), ry = Math.atan2(d.x, d.z);
  const at = (along: number, across = 0) => V3(p.head.x, 0, p.head.z).addScaledVector(d, along).addScaledVector(side, across);
  const deckY = Math.max(0.35, ground(p.head.x, p.head.z) + 0.3), HW = 1.25;
  // the deck: planks across, on stringers, on pairs of piles every 2.5 m down to the bottom
  const deck = new THREE.Group(); deck.position.copy(at(0)); deck.rotation.y = ry; g.add(deck);
  const plankTex = canvasTex(256, 32, (c, W, H) => { c.fillStyle = '#b88a5a'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(70,45,25,0.5)'; for (let i = 0; i < 16; i++) c.fillRect(i * 16, 0, 2, H); c.fillStyle = 'rgba(255,255,255,0.06)'; for (let i = 0; i < 16; i++) c.fillRect(i * 16 + 5, 0, 4, H); });
  plankTex.wrapS = THREE.RepeatWrapping; plankTex.repeat.set(len / 2.56, 1);
  const top = mesh(deck, box(2 * HW, 0.08, len), toon('#ffffff', { map: plankTex }), 0, deckY, len / 2);
  // (the texture's planks run across: turn its u along the deck)
  { const uv = top.geometry.attributes.uv as THREE.BufferAttribute, n = top.geometry.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) if (Math.abs(n.getY(i)) > 0.5) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v, u); } }
  for (const s of [-1, 1]) mesh(deck, box(0.14, 0.22, len), WOOD_D, s * (HW - 0.12), deckY - 0.15, len / 2);
  for (let a = 1; a <= len + 0.01; a += 2.5) {
    for (const s of [-1, 1]) {
      const w = at(a, s * (HW - 0.12)), bed = Math.min(ground(w.x, w.z), bedAt(w.x, w.z));
      const h = deckY - 0.1 - bed + 0.3;
      mesh(deck, new THREE.CylinderGeometry(0.13, 0.15, h, 10), PILE, s * (HW - 0.12), deckY - 0.1 - h / 2, a);
    }
    mesh(deck, box(2 * HW, 0.12, 0.12), WOOD_D, 0, deckY - 0.3, a); // (the cross-head on each pair)
  }
  // a handrail along the landward half, open at the end for boarding; bollards and lamps at the end
  for (const s of [-1, 1]) {
    for (let a = 0.4; a < len - 5; a += 2) mesh(deck, box(0.08, 0.95, 0.08), WOOD_D, s * (HW - 0.04), deckY + 0.5, a);
    mesh(deck, box(0.08, 0.07, len - 5.4), WOOD, s * (HW - 0.04), deckY + 0.98, (len - 5) / 2 + 0.2);
    mesh(deck, box(0.06, 0.06, len - 5.4), WOOD, s * (HW - 0.04), deckY + 0.55, (len - 5) / 2 + 0.2);
  }
  for (const a of [len - 4.4, len - 0.6]) {
    const b = mesh(deck, new THREE.CylinderGeometry(0.13, 0.17, 0.32, 12), DARK, HW - 0.3, deckY + 0.2, a); void b;
    mesh(deck, new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12), DARK, HW - 0.3, deckY + 0.38, a);
  }
  for (const s of [-1, 1]) {
    const lx = s * (HW - 0.2), lz = len - 0.25;
    mesh(deck, new THREE.CylinderGeometry(0.05, 0.07, 2.6, 8), DARK, lx, deckY + 1.3, lz);
    mesh(deck, new RoundedBoxGeometry(0.26, 0.34, 0.26, 2, 0.04), DARK, lx, deckY + 2.7, lz);
    mesh(deck, box(0.2, 0.26, 0.2), LAMP, lx, deckY + 2.7, lz, false);
    if (glow) glow.push(deck.localToWorld(V3(lx, deckY + 2.7, lz)));
  }
  // the ropes from the bollards to the boat lying alongside
  { const b = berth(p), bp = V3(b.x, 0, b.z);
    for (const a of [len - 4.4, len - 0.6]) {
      // (in the pier's own frame, like the boat's berth)
      const from = at(a, HW - 0.3).setY(deckY + 0.36), toP = bp.clone().add(V3(0, 1.0, 0)).addScaledVector(d, a - len + 4.6 + (a > len - 2 ? 2.4 : -2.4)).addScaledVector(side, -1.45);
      const mid = from.clone().lerp(toP, 0.5); mid.y -= 0.25;
      mesh(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, toP), 10, 0.025, 5), ROPE, 0, 0, 0, false);
    } }
  // ---- the terminal at the head, on the sand to one side of the planks
  // (beside the jetty on the open sand, its window facing back up the beach to whoever's coming)
  const head = new THREE.Group(); head.position.copy(at(2.0, -3.3)); head.position.y = ground(head.position.x, head.position.z); head.rotation.y = ry + Math.PI; g.add(head);
  // the ticket kiosk: a little timber hut with a window, a striped awning, the ferry's name on top
  mesh(head, new RoundedBoxGeometry(1.8, 2.2, 1.5, 2, 0.05), toon('#f2e6cf'), 0, 1.1, 0);
  mesh(head, box(1.0, 0.65, 0.04), GLASS, 0.1, 1.35, 0.76);
  mesh(head, box(1.12, 0.06, 0.24), WOOD, 0.1, 0.98, 0.84);
  mesh(head, box(2.1, 0.12, 1.8), NAVY, 0, 2.27, 0);
  const awn = canvasTex(256, 64, (c, W, H) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f7f5ef' : '#1e4f9a'; c.fillRect((i * W) / 8, 0, W / 8 + 1, H); } });
  const aw = mesh(head, new THREE.PlaneGeometry(1.5, 0.5), toon('#ffffff', { map: awn, side: THREE.DoubleSide }), 0.1, 1.85, 0.98, false); aw.rotation.x = -0.9;
  const nm = canvasTex(512, 112, (c, W, H) => { c.fillStyle = '#1e4f9a'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.font = `900 56px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⛴ 小雞渡輪', W / 2, H / 2 + 2); });
  mesh(head, new THREE.PlaneGeometry(1.8, 0.4), toon('#ffffff', { map: nm }), 0, 2.58, 0.02, false);
  mesh(head, box(1.84, 0.44, 0.06), DARK, 0, 2.58, -0.03);
  // the route board on two posts, facing the way you come
  const rb = canvasTex(384, 288, (c, W, H) => {
    c.fillStyle = '#fbfaf5'; c.fillRect(0, 0, W, H); c.fillStyle = '#1e4f9a'; c.fillRect(0, 0, W, 70);
    c.fillStyle = '#fff'; c.font = `900 40px ${FONT}`; c.textAlign = 'center'; c.fillText('渡輪 · 登船處', W / 2, 50);
    c.fillStyle = '#2b2d33'; c.font = `900 34px ${FONT}`; c.fillText(to, W / 2, 128);
    c.font = `700 24px ${FONT}`; c.fillStyle = '#4a5560'; c.fillText('隨到隨開 · 約 1 分鐘', W / 2, 180); c.fillText('救生衣在船上 · 請勿奔跑', W / 2, 222);
    c.strokeStyle = '#1e4f9a'; c.lineWidth = 6; c.strokeRect(6, 6, W - 12, H - 12);
  });
  const sb = new THREE.Group(); sb.position.set(-0.4, 0, 2.2); sb.rotation.y = -0.5; head.add(sb);
  for (const s of [-0.55, 0.55]) mesh(sb, box(0.08, 1.9, 0.08), WOOD_D, s, 0.95, 0);
  mesh(sb, box(1.25, 0.95, 0.05), WOOD_D, 0, 1.45, -0.01);
  mesh(sb, new THREE.PlaneGeometry(1.15, 0.86), toon('#ffffff', { map: rb }), 0, 1.45, 0.03, false);
  // a bench to wait on
  const bn = new THREE.Group(); bn.position.set(1.5, 0, 1.7); bn.rotation.y = -Math.PI / 2; head.add(bn);
  mesh(bn, new RoundedBoxGeometry(1.5, 0.06, 0.42, 1, 0.02), WOOD, 0, 0.45, 0); mesh(bn, new RoundedBoxGeometry(1.5, 0.36, 0.05, 1, 0.02), WOOD, 0, 0.72, -0.2);
  for (const s of [-0.6, 0.6]) mesh(bn, box(0.06, 0.45, 0.4), DARK, s, 0.22, 0);
  parent.updateMatrixWorld(true);
  { const kc = head.localToWorld(V3(0, 0, 0)); col.circles.push({ x: kc.x, z: kc.z, r: 1.1 }); const sc = sb.localToWorld(V3(0, 0, 0)); col.circles.push({ x: sc.x, z: sc.z, r: 0.5 }); const bc = bn.localToWorld(V3(0, 0, 0)); col.circles.push({ x: bc.x, z: bc.z, r: 0.5 }); }
  // and the boat, alongside at the end
  const boat = ferryBoat(), b = berth(p); boat.position.set(b.x, SEA_Y - 0.05, b.z); boat.rotation.y = b.ry; parent.add(boat);
  // solid: the jetty out over the water (nobody swims through its piles or under its deck) and the
  // boat lying alongside, stem to stern; the jetty's first steps on the sand stay open to stand on
  { const w = (q: THREE.Vector3) => parent.localToWorld(q.clone());
    const j0 = w(at(1.6)), j1 = w(at(len + 0.3));
    col.segs.push({ ax: j0.x, az: j0.z, bx: j1.x, bz: j1.z, r: HW + 0.1 });
    const bd = V3(Math.sin(b.ry), 0, Math.cos(b.ry)), b0 = w(V3(b.x, 0, b.z).addScaledVector(bd, -3.9)), b1 = w(V3(b.x, 0, b.z).addScaledVector(bd, 3.9));
    col.segs.push({ ax: b0.x, az: b0.z, bx: b1.x, bz: b1.z, r: 1.6 }); }
  return { boat, deckY };
}
