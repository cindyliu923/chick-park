import * as THREE from 'three';
import { FUNBOX, LEDGE, QPIPE, QPIPE_LIP, SKATE } from '../shared/constants';
import { toon } from './chick';
import { FONT } from './fx';
import { groundLayer } from './town';
import type { Colliders } from './world';

// 滑板公園: a poured-concrete skate park. A smooth slab with saw-cut joints and a low curb round it;
// a funbox in the middle (ramp, flat top, ramp, steel coping on the edges); a quarter pipe along the
// back, its curve rising to a steel coping pipe and a deck with a railing; a ledge with a steel edge;
// a sign, two lamp posts, a bench and a bin. The skateboards lie by the entrance (town.ts draws every
// parked ride). Heights for riding over all this are in shared/constants (skateHeight).

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** light grey concrete: fine speckle, a few darker patches where wheels have worn it, saw-cut joints */
function concreteTex(joints: boolean) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#d3cfc6'; x.fillRect(0, 0, 512, 512);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 9000; k++) { const v = 180 + rnd() * 50; x.fillStyle = `rgba(${v},${v - 4},${v - 10},${0.25 + rnd() * 0.3})`; x.fillRect(rnd() * 512, rnd() * 512, 1.5, 1.5); }
  for (let k = 0; k < 10; k++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 40 + rnd() * 60); g.addColorStop(0, 'rgba(120,112,100,0.12)'); g.addColorStop(1, 'rgba(120,112,100,0)'); x.save(); x.translate(rnd() * 512, rnd() * 512); x.scale(1.8, 0.7); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 100, 0, Math.PI * 2); x.fill(); x.restore(); }
  if (joints) { x.strokeStyle = 'rgba(90,84,76,0.55)'; x.lineWidth = 2; for (const p of [0, 256]) { x.beginPath(); x.moveTo(p + 1, 0); x.lineTo(p + 1, 512); x.moveTo(0, p + 1); x.lineTo(512, p + 1); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class SkatePark {
  private lampM = new THREE.MeshBasicMaterial({ color: '#f4f1e8' });

  constructor(scene: THREE.Scene, col: Colliders, glow: THREE.Vector3[]) {
    const g = new THREE.Group(); g.position.set(SKATE.x, 0, SKATE.z); g.rotation.y = SKATE.ry; scene.add(g);
    const W = (lx: number, lz: number) => { const c = Math.cos(SKATE.ry), s = Math.sin(SKATE.ry); return { x: SKATE.x + lx * c + lz * s, z: SKATE.z - lx * s + lz * c }; };
    const circle = (lx: number, lz: number, r: number) => { const p = W(lx, lz); col.circles.push({ x: p.x, z: p.z, r }); };
    const seg = (ax: number, az: number, bx: number, bz: number, r: number) => { const a = W(ax, az), b = W(bx, bz); col.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r }); };
    const tex = concreteTex(true), texPlain = concreteTex(false);
    const concrete = (rx: number, ry: number, shade = '#ffffff', plain = false) => { const t = (plain ? texPlain : tex).clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshLambertMaterial({ map: t, color: shade }); };
    const steel = new THREE.MeshPhongMaterial({ color: '#c9ced6', shininess: 80, specular: '#ffffff' }), paintRail = toon('#3b5bb5');

    // the slab: a rounded rectangle a little bigger than the park, laid just over the grass
    const HW = SKATE.hw + 0.4, HD = SKATE.hd + 0.4, R = 2.2;
    const outline = (hw: number, hd: number, r: number) => { const sh = new THREE.Shape(); sh.moveTo(-hw + r, -hd); sh.lineTo(hw - r, -hd); sh.quadraticCurveTo(hw, -hd, hw, -hd + r); sh.lineTo(hw, hd - r); sh.quadraticCurveTo(hw, hd, hw - r, hd); sh.lineTo(-hw + r, hd); sh.quadraticCurveTo(-hw, hd, -hw, hd - r); sh.lineTo(-hw, -hd + r); sh.quadraticCurveTo(-hw, -hd, -hw + r, -hd); return sh; };
    const slabGeo = new THREE.ShapeGeometry(outline(HW, HD, R), 12); slabGeo.rotateX(-Math.PI / 2);
    // texture coordinates in metres (one tile of the texture is 6 m, its joints every 3 m)
    { const P = slabGeo.attributes.position, uv = slabGeo.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 6, P.getZ(i) / 6); }
    const slabM = concrete(1, 1); Object.assign(slabM, groundLayer(70));
    const slab = new THREE.Mesh(slabGeo, slabM); slab.position.y = 0.012; slab.receiveShadow = true; g.add(slab);
    // the curb: a low concrete band round it, rounded on top
    const ring = outline(HW + 0.28, HD + 0.28, R + 0.28); ring.holes.push(outline(HW, HD, R) as unknown as THREE.Path);
    const curbGeo = new THREE.ExtrudeGeometry(ring, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 12 });
    curbGeo.rotateX(-Math.PI / 2); g.add(new THREE.Mesh(curbGeo, concrete(1, 1, '#c4bfb5', true)));

    // the funbox: a side profile (ramp, top, ramp) along lx, made as deep as the box is wide
    const F = FUNBOX;
    {
      const sh = new THREE.Shape([V(F.x0, 0, 0), V(F.x0 + F.ramp, F.h, 0), V(F.x1 - F.ramp, F.h, 0), V(F.x1, 0, 0)].map((v) => new THREE.Vector2(v.x, v.y)));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: F.z1 - F.z0, bevelEnabled: false }); geo.translate(0, 0, F.z0);
      const P = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) + P.getZ(i)) / 6, (P.getY(i) + P.getZ(i)) / 6);
      g.add(new THREE.Mesh(geo, concrete(1, 1, '#e6e2d8', true)));
      // steel coping along the top's edges and across where each ramp meets the top
      for (const z of [F.z0 + 0.03, F.z1 - 0.03]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, F.x1 - F.x0 - F.ramp * 2, 10), steel); r.rotation.z = Math.PI / 2; r.position.set(0, F.h + 0.005, z); g.add(r); }
      for (const x of [F.x0 + F.ramp, F.x1 - F.ramp]) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, F.z1 - F.z0), steel); a.position.set(x, F.h + 0.006, (F.z0 + F.z1) / 2); g.add(a); }
      // and where each ramp meets the ground, a steel plate so the edge doesn't chip
      for (const x of [F.x0 + 0.06, F.x1 - 0.06]) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.008, F.z1 - F.z0), steel); a.position.set(x, 0.016, (F.z0 + F.z1) / 2); a.rotation.z = (x < 0 ? 1 : -1) * Math.atan2(F.h, F.ramp); g.add(a); }
    }

    // the quarter pipe: the curve rising from the flat to the lip, the deck behind, a back wall
    const Q = QPIPE, back = QPIPE_LIP - Q.deck;
    {
      const pts: THREE.Vector2[] = [new THREE.Vector2(Q.z0 + 0.4, 0)];
      for (let k = 0; k <= 24; k++) { const d = (Q.z0 - QPIPE_LIP) * (k / 24); pts.push(new THREE.Vector2(Q.z0 - d, Q.R - Math.sqrt(Q.R ** 2 - d * d))); }
      pts.push(new THREE.Vector2(back, Q.h), new THREE.Vector2(back, 0));
      // the shape is drawn in (z, y); extruded along x, then turned so its x runs along the park's lx
      const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(-p.x, p.y)));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: Q.x1 - Q.x0, bevelEnabled: false, curveSegments: 24 });
      geo.rotateY(Math.PI / 2); geo.translate(Q.x0, 0, 0);
      const P = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) + P.getZ(i)) / 6, (P.getY(i) + P.getZ(i)) / 6);
      g.add(new THREE.Mesh(geo, concrete(1, 1, '#e6e2d8', true)));
      // the coping pipe on the lip, and a flat steel plate where the curve meets the ground
      const cop = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, Q.x1 - Q.x0, 12), steel); cop.rotation.z = Math.PI / 2; cop.position.set(0, Q.h + 0.01, QPIPE_LIP + 0.03); g.add(cop);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(Q.x1 - Q.x0, 0.008, 0.3), steel); plate.position.set(0, 0.016, Q.z0 + 0.25); g.add(plate);
      // a railing along the back of the deck and down its two sides, painted blue
      const post = (x: number, z: number) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 8), paintRail); p.position.set(x, Q.h + 0.5, z); g.add(p); };
      const bar = (ax: number, az: number, bx: number, bz: number, y: number) => { const l = Math.hypot(bx - ax, bz - az), b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, l, 8), paintRail); b.position.set((ax + bx) / 2, Q.h + y, (az + bz) / 2); b.rotation.set(0, Math.atan2(bx - ax, bz - az), 0); b.rotateX(Math.PI / 2); g.add(b); };
      const bz = back + 0.08;
      for (let x = Q.x0 + 0.1; x <= Q.x1 - 0.05; x += 2.38) post(x, bz);
      for (const x of [Q.x0 + 0.1, Q.x1 - 0.1]) post(x, QPIPE_LIP - 0.25);
      for (const y of [1.0, 0.55]) { bar(Q.x0 + 0.1, bz, Q.x1 - 0.1, bz, y); for (const x of [Q.x0 + 0.1, Q.x1 - 0.1]) bar(x, bz, x, QPIPE_LIP - 0.25, y); }
      seg(Q.x0, back + 0.1, Q.x1, back + 0.1, 0.15); seg(Q.x0 + 0.1, back, Q.x0 + 0.1, QPIPE_LIP - 0.25, 0.12); seg(Q.x1 - 0.1, back, Q.x1 - 0.1, QPIPE_LIP - 0.25, 0.12);
      // the back wall, painted: the park's name in big friendly letters
      const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
      const x = c.getContext('2d')!; x.fillStyle = '#3fb6c9'; x.fillRect(0, 0, 1024, 128);
      for (let k = 0; k < 14; k++) { x.fillStyle = ['#ffd447', '#ff6f5a', '#ffffff'][k % 3]; x.beginPath(); x.arc(40 + k * 72, 18 + (k % 2) * 92, 10, 0, Math.PI * 2); x.fill(); }
      x.font = `900 80px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 10; x.strokeStyle = '#4a3426'; x.strokeText('小雞滑板公園 CHICK SKATE', 512, 68); x.fillStyle = '#fff6df'; x.fillText('小雞滑板公園 CHICK SKATE', 512, 68);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const mural = new THREE.Mesh(new THREE.PlaneGeometry(Q.x1 - Q.x0 - 0.6, Q.h - 0.3), new THREE.MeshLambertMaterial({ map: t }));
      mural.position.set(0, Q.h / 2, back - 0.01); mural.rotation.y = Math.PI; g.add(mural);
    }

    // the ledge: a concrete block with a steel angle on its two top edges
    const L = LEDGE;
    {
      const b = new THREE.Mesh(new THREE.BoxGeometry(L.x1 - L.x0, L.h, L.z1 - L.z0), concrete(0.3, 0.3, '#ddd8cd', true)); b.position.set((L.x0 + L.x1) / 2, L.h / 2, (L.z0 + L.z1) / 2); g.add(b);
      for (const x of [L.x0 + 0.02, L.x1 - 0.02]) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, L.z1 - L.z0 + 0.01), steel); a.position.set(x, L.h - 0.02, (L.z0 + L.z1) / 2); g.add(a); }
    }

    // by the entrance: the sign, a bench and a bin; two lamp posts at the back corners
    const wood = toon('#b5875a'), dark = toon('#4a3426'), iron = toon('#3a3d44');
    {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d')!; x.fillStyle = '#fff8ec'; x.fillRect(0, 0, 512, 256); x.strokeStyle = '#4a3426'; x.lineWidth = 12; x.strokeRect(6, 6, 500, 244);
      x.fillStyle = '#ff6f5a'; x.fillRect(12, 12, 488, 92); x.fillStyle = '#ffffff'; x.font = `900 60px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('滑板公園 🛹', 256, 60);
      x.fillStyle = '#4a3426'; x.font = `700 32px ${FONT}`; x.fillText('滑板自由借，用完放回來', 256, 146); x.fillText('跳：按「跳」或空白鍵', 256, 200);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const sg = new THREE.Group(); sg.position.set(-5.8, 0, SKATE.hd + 0.9); g.add(sg);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshLambertMaterial({ map: t })); board.position.set(0, 1.45, 0.04); sg.add(board);
      const backing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 0.06), wood); backing.position.y = 1.45; sg.add(backing);
      for (const sx of [-0.75, 0.75]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 8), dark); p.position.set(sx, 0.95, -0.06); sg.add(p); circle(-5.8 + sx, SKATE.hd + 0.85, 0.12); }
      // a bench of slats on two iron frames, facing into the park
      const bg = new THREE.Group(); bg.position.set(SKATE.hw - 0.2, 0, 4.2); bg.rotation.y = -Math.PI / 2; g.add(bg);
      for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.04, 0.11), wood); s.position.set(0, 0.46, -0.18 + k * 0.12); bg.add(s); }
      for (let k = 0; k < 2; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.11, 0.035), wood); s.position.set(0, 0.62 + k * 0.15, -0.26); s.rotation.x = -0.12; bg.add(s); }
      for (const sx of [-0.75, 0.75]) { const fr = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.45), iron); fr.position.set(sx, 0.22, 0); bg.add(fr); const bk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), iron); bk.position.set(sx, 0.66, -0.27); bk.rotation.x = -0.12; bg.add(bk); }
      seg(SKATE.hw - 0.2, 3.3, SKATE.hw - 0.2, 5.1, 0.35);
      // a bin with a liner and a lid
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.23, 0.8, 16), toon('#2f8a4e')); bin.position.set(SKATE.hw - 0.2, 0.4, 6.0); g.add(bin);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 16), iron); lid.position.set(SKATE.hw - 0.2, 0.82, 6.0); g.add(lid);
      circle(SKATE.hw - 0.2, 6.0, 0.3);
      // lamp posts: a tapered pole, an arm, a hooded lamp that lights at night
      for (const sx of [-1, 1]) {
        const lx = sx * (SKATE.hw - 0.3), lz = QPIPE_LIP - QPIPE.deck - 0.4;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 10), iron); pole.position.set(lx, 2.2, lz); g.add(pole);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), iron); arm.rotation.z = Math.PI / 2; arm.position.set(lx - sx * 0.45, 4.3, lz); g.add(arm);
        const hood = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.2, 14, 1, true), iron); hood.position.set(lx - sx * 0.85, 4.25, lz); g.add(hood);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), this.lampM); bulb.position.set(lx - sx * 0.85, 4.12, lz); g.add(bulb);
        g.updateMatrixWorld(true); glow.push(bulb.getWorldPosition(new THREE.Vector3()));
        circle(lx, lz, 0.15);
      }
    }
  }

  /** each frame: the lamps come on at dusk */
  update(night: number) { this.lampM.color.set('#c9c6bd').lerp(new THREE.Color('#fff1c4'), Math.min(1, night * 1.5)); }
}
