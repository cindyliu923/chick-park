import * as THREE from 'three';
import {
  CAFE_TABLES, CASTLE, CUSHIONS, DRINK_SHOP, ISLAND_RADIUS, MEETING, NESTS, SPOTS, SPOT_BY_ID, STAGE, TREES,
} from '../shared/constants';
import { INK, outline, toon } from './chick';
import { FONT } from './fx';

let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function add(parent: THREE.Object3D, mesh: THREE.Mesh, ol = 0, shadow = true) {
  if (ol) outline(mesh, ol);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function signBoard(text: string, w = 2.2) {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff6df'; ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#4a3426'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, 498, 146);
  ctx.fillStyle = '#4a3426'; ctx.font = `900 76px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 86, 470);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const h = w * (160 / 512);
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), [
    toon('#c08d58'), toon('#c08d58'), toon('#c08d58'), toon('#c08d58'),
    new THREE.MeshBasicMaterial({ map: tex }), new THREE.MeshBasicMaterial({ map: tex }),
  ]);
  board.position.y = 1.55; board.castShadow = true; g.add(board);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.6, 8), toon('#a8784a'));
    post.position.set(s * (w / 2 - 0.15), 0.8, -0.05); g.add(post);
  }
  return g;
}

function placeSign(scene: THREE.Scene, text: string, x: number, z: number, w = 2.2) {
  const s = signBoard(text, w);
  s.position.set(x, 0, z);
  s.rotation.y = Math.atan2(-x, -z); // face the plaza
  scene.add(s);
}

function tree(scene: THREE.Scene, x: number, z: number, s: number) {
  const g = new THREE.Group();
  add(g, Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.8, 8), toon('#b8844f')), {}), 1.12).position.y = 0.4;
  const greens = ['#6fcf7a', '#82d98a', '#5fc46b'];
  [[0, 1.35, 0, 0.7], [0.35, 1.1, 0.15, 0.45], [-0.3, 1.15, -0.1, 0.5]].forEach(([px, py, pz, r], i) => {
    add(g, new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), toon(greens[i])), 1.05).position.set(px, py, pz);
  });
  g.position.set(x, 0, z); g.scale.setScalar(s);
  scene.add(g);
}

export interface World {
  update(t: number, drumming: boolean): void;
}

export function buildWorld(scene: THREE.Scene): World {
  // sea + island
  const sea = new THREE.Mesh(new THREE.CircleGeometry(80, 64), toon('#8fd3f0'));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.55; scene.add(sea);
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_RADIUS, ISLAND_RADIUS - 0.6, 1.2, 96), toon('#a8e48a'));
  ground.position.y = -0.6; ground.receiveShadow = true; scene.add(outline(ground, 1.004));
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_RADIUS + 0.8, ISLAND_RADIUS + 1.4, 0.4, 96), toon('#f6e3b0'));
  sand.position.y = -0.62; scene.add(sand);
  // paths
  const pathMat = toon('#f6e8c0');
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.8, 96), pathMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.005; ring.receiveShadow = true; scene.add(ring);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), pathMat);
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.006; plaza.receiveShadow = true; scene.add(plaza);
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4]) {
    const len = a % (Math.PI / 2) === 0 ? 9.5 : 7.5;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.1, len), pathMat);
    p.rotation.x = -Math.PI / 2; p.rotation.z = a; p.position.set(Math.sin(a) * (3 + len / 2), 0.004, Math.cos(a) * (3 + len / 2));
    p.receiveShadow = true; scene.add(p);
  }
  // flowers
  const flowerCols = ['#ff8fb1', '#ffffff', '#ffd84d', '#9ec9ff', '#c9a7ff'];
  const fGeo = new THREE.SphereGeometry(0.07, 8, 6);
  const fMats = flowerCols.map((c) => toon(c));
  for (let i = 0; i < 220; i++) {
    const a = rnd() * Math.PI * 2, r = 3.6 + rnd() * (ISLAND_RADIUS - 4);
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (r > 5.4 && r < 7) continue;
    if (SPOTS.some((s) => Math.hypot(s.x - x, s.z - z) < 1.3)) continue;
    const f = new THREE.Mesh(fGeo, fMats[i % fMats.length]); f.position.set(x, 0.05, z); scene.add(f);
  }
  for (const t of TREES) tree(scene, t.x, t.z, t.s);

  // fountain
  const fountain = new THREE.Group();
  add(fountain, new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 0.45, 40), toon('#fff4d6')), 1.02).position.y = 0.22;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.05, 40), toon('#7cc9f2'));
  water.position.y = 0.43; fountain.add(water);
  add(fountain, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.1, 16), toon('#fff4d6')), 1.05).position.y = 0.9;
  const eggTop = add(fountain, new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 16), toon('#ffe066')), 1.04);
  eggTop.scale.set(1, 1.3, 1); eggTop.position.y = 1.75;
  const drops: THREE.Mesh[] = [];
  const dropMat = toon('#bfe8ff');
  for (let i = 0; i < 10; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), dropMat); fountain.add(d); drops.push(d); }
  scene.add(fountain);

  // egg castle (north)
  {
    const g = new THREE.Group();
    const cream = toon('#fff4d6'), roof = toon('#ff8a80');
    const egg = add(g, new THREE.Mesh(new THREE.SphereGeometry(2.0, 32, 24), cream), 1.02);
    egg.scale.set(1, 1.35, 1); egg.position.y = 2.6;
    const door = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.2, 24, 1, false, 0, Math.PI), toon('#c08d58')), 0);
    door.rotation.x = Math.PI / 2; door.rotation.y = Math.PI; door.position.set(0, 0.0, 1.95); door.scale.set(1, 1, 1.6);
    for (const [x, h, z] of [[-2.1, 2.6, 0.4], [2.1, 2.6, 0.4], [0, 2.0, -1.2]] as const) {
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, h, 16), cream), 1.04).position.set(x, h / 2 + (z < 0 ? 3.5 : 0), z);
      add(g, new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.1, 16), roof), 1.04).position.set(x, h + 0.55 + (z < 0 ? 3.5 : 0), z);
    }
    for (const [x, y] of [[-0.8, 3.4], [0.8, 3.4]]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.28, 20), toon('#7cc9f2'));
      w.position.set(x, y, 1.62); w.rotation.x = -0.25; g.add(w);
    }
    g.position.set(CASTLE.x, 0, CASTLE.z);
    scene.add(g);
    placeSign(scene, '蛋殼城堡', CASTLE.x + 3.4, CASTLE.z + 2.6, 2.0);
  }

  // jazz stage + drum kit (west)
  let cymbal: THREE.Mesh;
  {
    const g = new THREE.Group();
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(STAGE.r, STAGE.r + 0.1, STAGE.h, 48), toon('#e3b27a')), 1.01).position.y = STAGE.h / 2;
    const shell = add(g, new THREE.Mesh(new THREE.SphereGeometry(3.0, 32, 16, -Math.PI / 2, Math.PI, 0, Math.PI / 2), toon('#6c8ff0', { side: THREE.DoubleSide })), 0);
    shell.position.set(-0.6, STAGE.h, 0); shell.scale.set(0.55, 1.1, 1);
    for (let i = 0; i < 9; i++) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffe066 : 0xffffff }));
      const a = (i / 8) * Math.PI;
      bulb.position.set(-0.55 - Math.sin(a) * 0.05, STAGE.h + Math.sin(a) * 3.2, -Math.cos(a) * 2.95); g.add(bulb);
    }
    g.position.set(STAGE.x, 0, STAGE.z);
    scene.add(g);

    const kit = new THREE.Group();
    const shellM = toon('#5b8def'), head = toon('#fffaf0'), metal = toon('#f2c14e');
    const drum = (r: number, h: number, x: number, y: number, z: number) => {
      const d = new THREE.Group();
      add(d, new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), shellM), 1.05);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 0.02, 24), head); top.position.y = h / 2; d.add(top);
      d.position.set(x, y, z); kit.add(d); return d;
    };
    const kick = drum(0.42, 0.4, -1.05, 0.45, 0.55); kick.rotation.x = Math.PI / 2; kick.rotation.y = -0.6;
    drum(0.28, 0.2, 0.62, 0.7, 0.75); drum(0.3, 0.25, -0.62, 0.62, 0.8);
    cymbal = add(kit, new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.02, 0.05, 24), metal), 1.06);
    cymbal.position.set(1.0, 1.45, 0.25); cymbal.rotation.z = 0.25;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.45, 6), INK); stand.position.set(1.0, 0.72, 0.25); kit.add(stand);
    const stool = add(kit, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.3, 16), toon('#ff8a80')), 1.06);
    stool.position.set(0, 0.15, -0.35);
    const ds = SPOT_BY_ID.drum;
    kit.position.set(ds.x, STAGE.h, ds.z); kit.rotation.y = ds.ry;
    scene.add(kit);
    placeSign(scene, '爵士小舞台', STAGE.x + 2.2, STAGE.z + 3.3, 2.4);
  }

  // drink shop (east) — built facing +z, then turned to face the plaza (-x)
  {
    const g = new THREE.Group();
    const wall = toon('#fff4d6'), pink = toon('#ff9bb8'), wood = toon('#c08d58');
    add(g, new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.1, 1.2), wall), 1.02).position.set(0, 0.55, 0.55);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.4), wood), 1.03).position.set(0, 1.16, 0.6);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.6, 1.2), wall), 1.02).position.set(0, 1.3, -0.6);
    for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 8), wood), 1.1).position.set(s * 1.4, 1.95, 1.15);
    // striped awning
    for (let i = 0; i < 7; i++) {
      const st = add(g, new THREE.Mesh(new THREE.BoxGeometry(3.4 / 7, 0.08, 1.6), i % 2 ? toon('#ffffff') : pink), 0);
      st.position.set(-1.7 + (i + 0.5) * (3.4 / 7), 2.78, 0.45); st.rotation.x = 0.25;
    }
    // giant boba cup on the roof
    const cupG = new THREE.Group();
    add(cupG, new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.58, 1.7, 28), toon('#d9b08a')), 1.03).position.y = 0.85;
    add(cupG, new THREE.Mesh(new THREE.CylinderGeometry(0.77, 0.77, 0.25, 28), toon('#ffffff')), 0).position.y = 1.55;
    const lid = add(cupG, new THREE.Mesh(new THREE.SphereGeometry(0.78, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon('#fffaf0')), 1.03);
    lid.position.y = 1.72; lid.scale.y = 0.45;
    const straw = add(cupG, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 12), toon('#ff7aa8')), 1.08);
    straw.position.set(0.2, 2.4, 0); straw.rotation.z = -0.25;
    for (let i = 0; i < 14; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), INK);
      const a = (i / 14) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.5, 0.18 + (i % 3) * 0.12, Math.sin(a) * 0.5); cupG.add(p);
    }
    cupG.position.set(0, 2.6, -0.6);
    g.add(cupG);
    // menu board
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#ff9bb8'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#ffffff'; x.font = `900 92px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('啾啾茶飲', 256, 92);
    x.font = `700 40px ${FONT}`; x.fillText('珍奶・冰沙・小雞限定', 256, 190);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const menu = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: tex }));
    menu.position.set(0, 1.95, 0.01); g.add(menu);
    // cups on the counter
    for (const [px, col] of [[-1.0, '#c99a6b'], [-0.7, '#ffb347'], [0.9, '#8a5a3b']] as const) {
      add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.25, 12), toon(col)), 1.1).position.set(px, 1.35, 0.7);
    }
    g.position.set(DRINK_SHOP.x, 0, DRINK_SHOP.z);
    g.rotation.y = -Math.PI / 2;
    scene.add(g);
    // café tables
    for (const t of CAFE_TABLES) {
      const tg = new THREE.Group();
      add(tg, new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 24), toon('#fffaf0')), 1.05).position.y = 0.75;
      add(tg, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 8), toon('#c08d58')), 0).position.y = 0.37;
      const um = add(tg, new THREE.Mesh(new THREE.ConeGeometry(1.0, 0.45, 16, 1, true), toon('#ff9bb8', { side: THREE.DoubleSide })), 0);
      um.position.y = 2.2;
      add(tg, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), INK), 0).position.y = 1.5;
      tg.position.set(t.x, 0, t.z); scene.add(tg);
    }
  }

  // stools for every "sit" spot
  for (const s of SPOTS.filter((sp) => sp.kind === 'sit')) {
    const st = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.42, 16), toon(s.id.startsWith('meet') ? '#c08d58' : '#ffd1dc')), 1.06) as THREE.Mesh;
    st.position.set(s.x, 0.21, s.z);
  }

  // meeting nest (north-west)
  {
    const g = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), toon('#d8b07a'));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.01; floor.receiveShadow = true; g.add(floor);
    const rim = add(g, new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.18, 8, 64), toon('#b5824a')), 0);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.1;
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 32), toon('#fff4d6')), 1.03).position.y = 0.78;
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 0.75, 12), toon('#c08d58')), 0).position.y = 0.37;
    const board = add(g, new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 0.08), toon('#ffffff')), 1.03);
    board.position.set(0, 1.9, -3.0);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.12), toon('#c08d58')), 0).position.set(0, 1.2, -3.0);
    for (const s of [-1, 1]) add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6), INK), 0).position.set(s * 1.0, 0.6, -3.0);
    g.position.set(MEETING.x, 0, MEETING.z);
    g.rotation.y = Math.atan2(-MEETING.x, -MEETING.z) + Math.PI;
    scene.add(g);
    placeSign(scene, '鳥巢會議室', MEETING.x + 3.2, MEETING.z + 2.4, 2.4);
  }

  // nap garden (south-west)
  for (const n of NESTS) {
    const g = new THREE.Group();
    const ring = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.32, 12, 40), toon('#c08d58')), 1.03);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.3;
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.8, 0.15, 32), toon('#a8784a')), 0).position.y = 0.08;
    const pil = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 10), toon('#ffffff')), 1.06);
    pil.scale.set(1.3, 0.5, 0.8); pil.position.set(0, 0.55, -0.75);
    g.position.set(n.x, 0, n.z); g.rotation.y = Math.atan2(-n.x, -n.z);
    scene.add(g);
  }
  placeSign(scene, '午睡草地', -4.0, 9.6, 2.0);

  // spa (south-east)
  {
    const deck = new THREE.Mesh(new THREE.CircleGeometry(2.8, 48), toon('#ffe3ea'));
    deck.rotation.x = -Math.PI / 2; deck.position.set((CUSHIONS[0].x + CUSHIONS[1].x) / 2, 0.012, (CUSHIONS[0].z + CUSHIONS[1].z) / 2);
    deck.receiveShadow = true; scene.add(deck);
    for (const c of CUSHIONS) {
      const cu = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 0.14, 36), toon('#ffc2d1')), 1.03) as THREE.Mesh;
      cu.position.set(c.x, 0.07, c.z);
    }
    for (let i = 0; i < 3; i++) {
      const tw = add(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 16), toon(i % 2 ? '#ffffff' : '#bfe3ff')), 1.06) as THREE.Mesh;
      tw.rotation.z = Math.PI / 2; tw.position.set(9.4, 0.22 + i * 0.4, 9.4 - i * 0.1);
    }
    placeSign(scene, '小雞 SPA', 4.0, 10.2, 2.0);
  }

  let ft = 0;
  return {
    update(t: number, drumming: boolean) {
      ft = t;
      drops.forEach((d, i) => {
        const ph = (ft * 0.8 + i / drops.length) % 1, a = (i / drops.length) * Math.PI * 2;
        d.position.set(Math.cos(a) * ph * 1.2, 2.2 + Math.sin(ph * Math.PI) * 0.6 - ph * 1.6, Math.sin(a) * ph * 1.2);
      });
      cymbal.rotation.x = drumming ? Math.sin(t * 12) * 0.08 : 0;
    },
  };
}
