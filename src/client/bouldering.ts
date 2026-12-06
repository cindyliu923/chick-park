import * as THREE from 'three';
import { BOULDER, type Room } from '../shared/constants';
import { outline, toon } from './chick';
import { FONT } from './fx';
import type { Colliders } from './world';

// 6F 抱石館: a bouldering wall along the back of the floor, built the way real gyms are: plywood
// panels studded with T-nut holes at different angles (a vertical, a slab leaning back, an
// overhang and a steep roof), holds bolted on in route colours with a grade tag at each start,
// big volumes, thick crash mats with covered seams below, and the usual bits around it: chalk
// buckets, shoes on a bench, a hangboard, brushes on poles and a grade chart.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function plywood() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
  x.fillStyle = '#e9d6b4'; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(160,120,70,0.25)'; x.lineWidth = 2;
  for (let k = 0; k < 14; k++) { x.beginPath(); x.moveTo(0, k * 19 + 5); x.bezierCurveTo(80, k * 19 + 12, 170, k * 19 - 4, 256, k * 19 + 6); x.stroke(); } // grain
  x.fillStyle = '#6b6f78'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.beginPath(); x.arc(16 + i * 32 + (j % 2) * 16, 16 + j * 32, 3, 0, Math.PI * 2); x.fill(); } // T-nuts
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

function tag(text: string, color: string) {
  const c = document.createElement('canvas'); c.width = 96; c.height = 48; const x = c.getContext('2d')!;
  x.fillStyle = color; x.fillRect(0, 0, 96, 48); x.fillStyle = color === '#ffd447' || color === '#ffffff' ? '#2b2d33' : '#ffffff';
  x.font = `900 30px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 48, 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.11), new THREE.MeshBasicMaterial({ map: t }));
}

/** a climbing hold, flat on the wall and facing +z: a lumpy resin shape (no two alike) with a
 *  matt grippy surface, a bolt hole and its dark hex bolt in the middle. Jugs are deep cups you can
 *  wrap a hand into, crimps thin edges, slopers smooth domes, pinches tall ridges. */
function hold(kind: number, color: string, rnd: () => number) {
  const g = new THREE.Group();
  const size = [0.14, 0.09, 0.17, 0.11][kind];
  const geo = new THREE.IcosahedronGeometry(size, 2), P = geo.attributes.position, v = new THREE.Vector3();
  const sx = [1.4, 1.9, 1.15, 0.7][kind], sy = [1.0, 0.45, 0.95, 1.6][kind], sz = [0.75, 0.55, 0.42, 0.7][kind];
  const ph = rnd() * 10;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const n = 1 + Math.sin(v.x * 31 + ph) * 0.08 + Math.sin(v.y * 27 + ph * 2) * 0.07 + Math.sin(v.z * 23 + ph) * 0.05; // lumpy, like poured resin
    let z = v.z * sz * n;
    if (z < 0) z *= 0.15; // the back is flat against the wall
    // a jug's top is scooped out into a cup; a crimp's top is a sharp little edge
    let y = v.y * sy * n;
    if (kind === 0 && v.y > 0 && v.z > 0) z -= (v.y / size) * size * 0.35;
    if (kind === 1 && v.y > 0) y *= 0.6;
    P.setXYZ(i, v.x * sx * n, y, Math.max(-0.005, z));
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color })); g.add(outline(body, 1.05));
  // the bolt: a dark washer in a recess at the middle of the hold
  const front = size * sz * 0.9;
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 6).rotateX(Math.PI / 2), toon('#2b2d33')); bolt.position.z = front; g.add(bolt);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.03, 12), toon(new THREE.Color(color).multiplyScalar(0.7).getStyle())); ring.position.z = front - 0.004; g.add(ring);
  g.rotation.z = (rnd() - 0.5) * 1.2;
  return g;
}

/** a volume: a big faceted wedge bolted on, with holds of its own */
function volume(color: string, rnd: () => number) {
  const g = new THREE.Group();
  const w = 0.7 + rnd() * 0.3, h = 0.55 + rnd() * 0.25, d = 0.3 + rnd() * 0.15;
  const geo = new THREE.BufferGeometry();
  const pts = [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], [-w * 0.15, -h * 0.1, d], [w * 0.2, h * 0.05, d * 0.9]];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
  geo.setIndex([0, 1, 4, 1, 5, 4, 1, 2, 5, 2, 3, 5, 3, 4, 5, 3, 0, 4]);
  const flat = geo.toNonIndexed(); flat.computeVertexNormals();
  g.add(outline(new THREE.Mesh(flat, toon(color)), 1.03));
  for (const [x, y] of [[-w / 2 + 0.07, -h / 2 + 0.07], [w / 2 - 0.07, -h / 2 + 0.07], [w / 2 - 0.07, h / 2 - 0.07], [-w / 2 + 0.07, h / 2 - 0.07]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.01, 6).rotateX(Math.PI / 2), toon('#2b2d33')); b.position.set(x * 0.85, y * 0.85, 0.04); g.add(b);
  }
  return g;
}

export function buildBouldering(g: THREE.Group, room: Room, col: Colliders) {
  const L = (x: number, z: number) => ({ x: x - room.x, z: z - room.z }); // world -> floor
  const ply = new THREE.MeshLambertMaterial({ map: plywood() }), edge = toon('#3a3f4a');
  const H = BOULDER.h, z0 = BOULDER.baseZ - room.z, back = -room.d / 2;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tops: number[] = []; // where each panel's top edge is (z)
  const routes = [['#e8473f', 'V3'], ['#3b6fd8', 'V1'], ['#3fae5a', 'V0'], ['#ffd447', 'V2'], ['#c79bff', 'V4'], ['#2b2d33', 'V5'], ['#ff8a3c', 'V2'], ['#ffffff', 'V1']];
  BOULDER.walls.forEach((w, i) => {
    const { x: lx } = L(w.x, 0), len = H / Math.cos(w.angle), top = z0 + H * Math.tan(w.angle); tops.push(top);
    // the panel: plywood on a frame, tilted about its foot
    const panel = new THREE.Group(); panel.position.set(lx, 0, z0); panel.rotation.x = w.angle; g.add(panel);
    const board = new THREE.Mesh(new THREE.BoxGeometry(BOULDER.width, len, 0.12), [edge, edge, edge, edge, ply, edge]);
    (board.material as THREE.Material[])[4] = ply; ply.map!.repeat.set(BOULDER.width / 1.2, len / 1.2);
    board.position.set(0, len / 2, -0.06); panel.add(board);
    // two routes on each panel: a zigzag of holds from a tagged start to a top hold, plus a volume
    for (let r = 0; r < 2; r++) {
      const [c, grade] = routes[(i * 2 + r) % routes.length], x0 = (r ? 0.9 : -0.9) + (rnd() - 0.5) * 0.4;
      for (let k = 0; k < 9; k++) {
        const v = 0.45 + k * ((len - 0.8) / 8), u = x0 + Math.sin(k * 1.7 + r) * 0.55;
        const h = hold(k === 0 || k === 8 ? 0 : Math.floor(rnd() * 4), c, rnd); h.position.set(u, v, 0.004); panel.add(h);
        if (k === 0) { const t = tag(grade, c); t.position.set(u, v - 0.2, 0.004); panel.add(t); } // the start, taped and graded
        if (k === 8) { const t = tag('TOP', c); t.position.set(u, v + 0.2, 0.004); panel.add(t); }
      }
    }
    // a big triangular volume bolted on
    const vol = volume(['#5bb8f0', '#ff7aa8', '#7ed36a', '#e9e2d4'][i % 4], rnd); vol.position.set((i % 2 ? -1 : 1) * 1.45, len * 0.55, 0); vol.rotation.z = (rnd() - 0.5) * 0.8; panel.add(vol);
    // seams between the plywood sheets, and a padded strip along the top
    for (const y of [len / 3, (len * 2) / 3]) { const sm = new THREE.Mesh(new THREE.BoxGeometry(BOULDER.width, 0.012, 0.004), toon('#b89c6f')); sm.position.set(0, y, 0.002); panel.add(sm); }
    { const sm = new THREE.Mesh(new THREE.BoxGeometry(0.012, len, 0.004), toon('#b89c6f')); sm.position.set(0, len / 2, 0.002); panel.add(sm); }
    // the side frame: a timber edge down each side
    for (const sd of [-1, 1]) { const fr = new THREE.Mesh(new THREE.BoxGeometry(0.1, len, 0.18), toon('#c08d58')); fr.position.set(sd * (BOULDER.width / 2 - 0.06), len / 2, -0.03); panel.add(fr); } // a centimetre in from the board's edge, not flush with it
    // scattered extra holds of every colour (gyms are full of them)
    for (let k = 0; k < 10; k++) { const h = hold(Math.floor(rnd() * 4), routes[Math.floor(rnd() * routes.length)][0], rnd); h.scale.multiplyScalar(0.8); h.position.set((rnd() - 0.5) * (BOULDER.width - 0.4), 0.4 + rnd() * (len - 0.7), 0.004); panel.add(h); }
    // the lip at the top of the panel
    const lip = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, BOULDER.width - 0.2, 4, 10).rotateZ(Math.PI / 2), toon('#2f5fb3')); lip.position.set(0, len + 0.02, 0.02); panel.add(lip); // the padded top edge
  });
  // close the wall in: side fillers where panels of different angles meet, and a top deck back to the hall's wall
  const fill = (x: number, za: number, zb: number) => {
    const s = new THREE.Shape([new THREE.Vector2(z0, 0), new THREE.Vector2(za, H), new THREE.Vector2(zb, H)]);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateY(-Math.PI / 2), toon('#cdb894', { side: THREE.DoubleSide })); m.position.x = x; g.add(m);
  };
  BOULDER.walls.forEach((w, i) => {
    const lx = L(w.x, 0).x, hw = BOULDER.width / 2;
    if (i === 0) fill(lx - hw, tops[0], back);
    if (i === BOULDER.walls.length - 1) fill(lx + hw, tops[i], back);
    else fill(lx + hw, tops[i], tops[i + 1]);
    // the back of the floor under each panel's foot, and a deck over the top
    const deck = new THREE.Mesh(new THREE.BoxGeometry(BOULDER.width, 0.12, Math.abs(tops[i] - back)), toon('#8a8f98')); deck.position.set(lx, H + 0.06, (tops[i] + back) / 2); g.add(deck);
    const kick = new THREE.Mesh(new THREE.BoxGeometry(BOULDER.width, 0.3, Math.max(0.05, z0 - back)), toon('#6b6f78')); kick.position.set(lx, 0.15, (z0 + back) / 2); g.add(kick);
  });
  // solid all the way: each panel keeps you out past where it leans furthest over you, up to the
  // top of a chick's head, so neither a body nor a face can go into it
  for (const w of BOULDER.walls) {
    const z = BOULDER.baseZ + Math.max(0, 2.1 * Math.tan(w.angle));
    col.segs.push({ ax: w.x - BOULDER.width / 2, az: z, bx: w.x + BOULDER.width / 2, bz: z, r: 0.45 });
  }
  // crash mats: thick blue pads side by side, a covered strip over every seam, a darker band round the top edge
  {
    const { x0, x1, z0: mz0, z1: mz1, h } = BOULDER.mats, a = L(x0, mz0), b = L(x1, mz1);
    const n = Math.round((b.x - a.x) / 2.5), w = (b.x - a.x) / n, d = b.z - a.z;
    for (let k = 0; k < n; k++) {
      // a thick pad with soft rounded edges, a darker side band with stitching, carry handles
      const shape = new THREE.Shape(), r = 0.12, pw = w - 0.03;
      shape.moveTo(-pw / 2 + r, -d / 2); shape.lineTo(pw / 2 - r, -d / 2); shape.quadraticCurveTo(pw / 2, -d / 2, pw / 2, -d / 2 + r); shape.lineTo(pw / 2, d / 2 - r); shape.quadraticCurveTo(pw / 2, d / 2, pw / 2 - r, d / 2);
      shape.lineTo(-pw / 2 + r, d / 2); shape.quadraticCurveTo(-pw / 2, d / 2, -pw / 2, d / 2 - r); shape.lineTo(-pw / 2, -d / 2 + r); shape.quadraticCurveTo(-pw / 2, -d / 2, -pw / 2 + r, -d / 2);
      const pg = new THREE.ExtrudeGeometry(shape, { depth: h - 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 4 }); pg.rotateX(-Math.PI / 2);
      const pad = new THREE.Mesh(pg, toon('#2f5fb3')); pad.position.set(a.x + (k + 0.5) * w, 0.04, a.z + d / 2); g.add(pad);
      const band = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.06, 0.1, 0.02), toon('#24407a')); band.position.set(a.x + (k + 0.5) * w, h * 0.45, b.z + 0.03); g.add(band);
      const stitch = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.008, 0.005), toon('#c9d6ee')); stitch.position.set(a.x + (k + 0.5) * w, h * 0.45 + 0.065, b.z + 0.042); g.add(stitch);
      for (const hx of [-0.5, 0.5]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 4, 12, Math.PI), toon('#1d2a4a')); hd.position.set(a.x + (k + 0.5) * w + hx, h * 0.45, b.z + 0.05); g.add(hd); }
      if (k) { const seam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, d), toon('#3b6fd1')); seam.position.set(a.x + k * w, h + 0.01, a.z + d / 2); g.add(seam); }
    }
    const lab = tag('落地區', '#24407a'); lab.scale.setScalar(2.4); lab.rotation.x = -Math.PI / 2; lab.position.set(a.x + 1.4, h + 0.03, b.z - 0.5); // reads the right way up for someone facing the wall g.add(lab);
  }
  // round the side: a bench with shoes and chalk buckets, a hangboard, brushes on poles, a grade chart
  {
    const W = room.w, D = room.d;
    const bench = new THREE.Group(); bench.position.set(W / 2 - 0.8, 0, -3.5); bench.rotation.y = -Math.PI / 2; g.add(bench);
    bench.add(outline(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.5).translate(0, 0.45, 0), toon('#c08d58')), 1.04));
    for (const sx of [-1.4, 1.4]) bench.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.45).translate(sx, 0.22, 0), toon('#3a3f4a')));
    for (let k = 0; k < 4; k++) {
      const c = ['#e8473f', '#3b6fd8', '#3fae5a', '#ff8a3c'][k];
      for (const s of [-1, 1]) { const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, 8), toon(c)); shoe.rotation.x = Math.PI / 2; shoe.scale.y = 0.7; shoe.position.set(-1.1 + k * 0.6 + s * 0.08, 0.53, 0.05); bench.add(shoe); }
    }
    for (let k = 0; k < 3; k++) {
      const bk = new THREE.Group(); bk.position.set(-0.9 + k * 0.9, 0, 0.5); bench.add(bk);
      bk.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.3, 14, 1, true).translate(0, 0.15, 0), toon('#4a4f58', { side: THREE.DoubleSide })));
      bk.add(new THREE.Mesh(new THREE.CircleGeometry(0.15, 14).rotateX(-Math.PI / 2).translate(0, 0.24, 0), toon('#f4f4f2'))); // chalk
    }
    const hb = new THREE.Group(); hb.position.set(W / 2 - 0.08, 2.4, 2.5); hb.rotation.y = -Math.PI / 2; g.add(hb);
    hb.add(outline(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.12), toon('#c08d58')), 1.04));
    for (let k = 0; k < 3; k++) hb.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.06).translate(-0.3 + k * 0.3, 0.05, 0.07), toon('#8a5a3b')));
    for (let k = 0; k < 2; k++) {
      const br = new THREE.Group(); br.position.set(BOULDER.width * 2 + 0.6 + k * 0.25, 0, -D / 2 + 0.6); br.rotation.z = 0.12 * (k ? 1 : -1); g.add(br);
      br.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.6, 6).translate(0, 1.3, 0), toon('#9aa3ad')));
      br.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.04).translate(0, 2.65, 0), toon('#e8473f')));
    }
    const c = document.createElement('canvas'); c.width = 256; c.height = 320; const x = c.getContext('2d')!;
    x.fillStyle = '#fff6df'; x.fillRect(0, 0, 256, 320); x.fillStyle = '#4a3426'; x.font = `900 30px ${FONT}`; x.textAlign = 'center'; x.fillText('路線難度', 128, 42);
    routes.slice(0, 6).forEach(([col2, grade], k) => { x.fillStyle = col2; x.fillRect(40, 64 + k * 40, 50, 28); x.strokeStyle = '#4a3426'; x.strokeRect(40, 64 + k * 40, 50, 28); x.fillStyle = '#4a3426'; x.textAlign = 'left'; x.font = `900 24px ${FONT}`; x.fillText(`${grade}  ${['入門', '簡單', '普通', '有點難', '困難', '高手'][Number(grade[1])]}`, 104, 86 + k * 40); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const chart = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.5), new THREE.MeshBasicMaterial({ map: t })); chart.rotation.y = -Math.PI / 2; chart.position.set(W / 2 - 0.05, 2.0, -6.5); g.add(chart);
  }
}
