import * as THREE from 'three';
import { softCone } from './soft';
import {
  HIT_EARLY, HIT_LATE, HIT_REACH, TEAM_COLORS, hitRules, needsPartner, partnerHome, TEAM_NAMES, ballAt, emptyVb, npcHome, sideSign,
  type CourtDef, type Side, type Traj, type VbState,
  canReach, volleyMove,
} from '../shared/volley';
import { Chick, INK, outline, toon } from './chick';
import type { FX } from './fx';
import type { Colliders } from './world';
import { roomAt } from '../shared/constants';

// A net-game court (beach volleyball, badminton or table tennis): net or table,
// lines, scoreboard, the ball and the computer team that plays any empty side.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function ballTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 3; i++) { x.fillStyle = i % 2 ? '#5b8def' : '#ffd447'; x.fillRect(i * 86 + 10, 0, 40, 128); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function netTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d')!;
  x.strokeStyle = '#ffffff'; x.lineWidth = 3;
  for (let i = 0; i <= 256; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.stroke(); }
  for (let j = 0; j <= 64; j += 16) { x.beginPath(); x.moveTo(0, j); x.lineTo(256, j); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shuttlecock() {
  // a cork with a skirt of feathers, built pointing up (+y = the cork end)
  const g = new THREE.Group();
  const cork = outline(new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon('#ffffff')), 1.1);
  g.add(cork);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 12), toon('#ff5a4f')); band.position.y = -0.02; g.add(band);
  const skirt = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 0.3, 16, 1, true), toon('#ffffff', { side: THREE.DoubleSide })), 1.05);
  skirt.position.y = -0.19; g.add(skirt);
  g.scale.setScalar(1.4);
  return g;
}

export class Volley {
  readonly def: CourtDef;
  state: VbState = emptyVb();
  /** fired when a team scores or wins */
  onPoint: (side: Side, s: VbState) => void = () => {};
  onWin: (side: Side, s: VbState) => void = () => {};
  onHitSound: () => void = () => {};
  /** a hit, where the ball was struck (and whether it was you who hit it): for the hit feel */
  onHit: (at: THREE.Vector3, mine: boolean) => void = () => {};

  private ball: THREE.Object3D;
  private shadow: THREE.Mesh;
  private marker: THREE.Mesh;
  private rings: THREE.Mesh[] = [];
  private npcs: Chick[] = [];
  private partners: Chick[] = [];
  private board: CanvasRenderingContext2D;
  private boardTex: THREE.CanvasTexture;
  private lastKey = '';
  private lastStart = -1;

  /** everything the court draws; indoor courts are hidden unless you're on that floor */
  readonly group = new THREE.Group();
  /** the room the court is in (null for the beach court) */
  readonly room: string | null;

  constructor(world: THREE.Scene, col: Colliders, def: CourtDef) {
    this.def = def;
    world.add(this.group);
    const scene = this.group;
    this.room = roomAt(def.x, def.z)?.id ?? null;
    const { x: cx, z: cz, half, w, net } = def;
    const lineM = toon('#ffffff');
    const line = (x: number, z: number, lx: number, lz: number, y = 0.02) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(lx, 0.02, lz), lineM); m.position.set(x, y, z); scene.add(m);
    };
    if (def.ball === 'pingpong') {
      // a table: blue top with white edge lines, a centre line, legs and a little net
      const H = 0.9, top = outline(new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.08, w * 2), toon('#2f6fd1')), 1.03);
      top.position.set(cx, H, cz); top.castShadow = true; scene.add(top);
      line(cx, cz - w + 0.03, half * 2, 0.05, H + 0.045); line(cx, cz + w - 0.03, half * 2, 0.05, H + 0.045);
      line(cx - half + 0.03, cz, 0.05, w * 2, H + 0.045); line(cx + half - 0.03, cz, 0.05, w * 2, H + 0.045);
      line(cx, cz, half * 2, 0.025, H + 0.046);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, H, 8), INK); leg.position.set(cx + sx * (half - 0.3), H / 2, cz + sz * (w - 0.2)); scene.add(leg);
      }
      const nm = new THREE.Mesh(new THREE.PlaneGeometry(w * 2 + 0.2, 0.22), new THREE.MeshBasicMaterial({ map: netTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      nm.position.set(cx, H + 0.15, cz); nm.rotation.y = Math.PI / 2; scene.add(nm);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, w * 2 + 0.2), lineM); band.position.set(cx, H + 0.26, cz); scene.add(band);
      col.segs.push({ ax: cx - half, az: cz, bx: cx + half, bz: cz, r: w + 0.1 });
    } else {
      // court lines: on sand these are flat webbing tapes pegged at the corners; indoors, painted lines
      const tapeM = def.ball === 'volley' ? toon('#3b6fd1') : lineM;
      const tape = (x: number, z: number, lx: number, lz: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(lx, 0.015, lz), tapeM); m.position.set(x, 0.02, z); m.receiveShadow = true; scene.add(m); };
      tape(cx, cz - w, half * 2, 0.07); tape(cx, cz + w, half * 2, 0.07); tape(cx - half, cz, 0.07, w * 2); tape(cx + half, cz, 0.07, w * 2);
      if (def.ball === 'volley') for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.01, 0.12, 6), toon('#9aa3ad')); peg.position.set(cx + sx * half, 0.04, cz + sz * w); scene.add(peg);
      }
      if (def.ball === 'shuttle') { line(cx - 2, cz, 0.08, w * 2); line(cx + 2, cz, 0.08, w * 2); line(cx, cz, half * 2, 0.06); }
      // posts: steel poles with padded covers, a crank for the net's cable, guy ropes pegged into the sand
      const postM = toon('#e9ecef'), padM = toon(def.ball === 'volley' ? '#3b6fd1' : '#2f6fd1'), rope = toon('#e9e0c8'), dark = toon('#2b2d33');
      for (const s of [-1, 1]) {
        const pz = cz + s * (w + 0.7);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, net + 0.3, 12), postM); post.position.set(cx, (net + 0.3) / 2, pz); post.castShadow = true; scene.add(post);
        const pad = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 1.5, 6, 14), padM); pad.position.set(cx, 0.95, pz); pad.castShadow = true; scene.add(pad);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.06, 12), dark); cap.position.set(cx, net + 0.32, pz); scene.add(cap);
        const crank = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.16), dark); crank.position.set(cx + 0.1, net - 0.4, pz); scene.add(crank);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 12), dark); handle.position.set(cx + 0.15, net - 0.4, pz); handle.rotation.y = Math.PI / 2; scene.add(handle);
        if (def.ball === 'volley') for (const sx of [-1, 1]) {
          const a = new THREE.Vector3(cx, net + 0.2, pz), b = new THREE.Vector3(cx + sx * 1.3, 0.02, pz + s * 1.4), d = b.clone().sub(a);
          const g2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, d.length(), 5), rope); g2.position.copy(a).add(b).multiplyScalar(0.5); g2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); scene.add(g2);
          const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.015, 0.16, 6), toon('#e8473f')); peg.position.copy(b); scene.add(peg);
        }
      }
      const netW = w * 2 + 1.4, netH = def.ball === 'shuttle' ? 0.75 : 0.9;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(netW, netH), new THREE.MeshBasicMaterial({ map: netTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      mesh.position.set(cx, net - netH / 2, cz); mesh.rotation.y = Math.PI / 2; scene.add(mesh);
      // white top and bottom bands, side tapes, and the antennae marking the court's edge
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, netW), toon('#ffffff')); band.position.set(cx, net - 0.03, cz); scene.add(band);
      const band2 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, netW), toon('#ffffff')); band2.position.set(cx, net - netH + 0.02, cz); scene.add(band2);
      for (const s of [-1, 1]) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, netH, 0.05), toon('#ffffff')); st.position.set(cx, net - netH / 2, cz + s * w); scene.add(st);
        if (def.ball === 'volley') for (let q = 0; q < 8; q++) { const an = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 6), toon(q % 2 ? '#ffffff' : '#e8473f')); an.position.set(cx, net + 0.05 + q * 0.11, cz + s * w); scene.add(an); }
      }
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, netW + 0.4, 5), dark); cable.rotation.x = Math.PI / 2; cable.position.set(cx, net, cz); scene.add(cable);
      col.segs.push({ ax: cx, az: cz - w - 0.7, bx: cx, bz: cz + w + 0.7, r: 0.2 }); // can't walk through the net
    }
    // scoreboard, readable from both sides
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
    this.board = cv.getContext('2d')!;
    this.boardTex = new THREE.CanvasTexture(cv); this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshBasicMaterial({ map: this.boardTex });
    const wood = toon('#c08d58');
    const small = def.ball === 'pingpong', bw = small ? 2.2 : 4, bh = small ? 0.82 : 1.5, by = small ? 1.9 : 3.1;
    const bz = cz - w - (small ? 1.6 : 3.2);
    const sb = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.12), [wood, wood, wood, wood, face, face]);
    sb.position.set(cx, by, bz); sb.castShadow = true; scene.add(sb);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, by + 0.1, 8), INK); p.position.set(cx + s * (bw / 2 - 0.3), (by + 0.1) / 2, bz - 0.05); scene.add(p); }
    col.segs.push({ ax: cx - bw / 2 + 0.3, az: bz - 0.05, bx: cx + bw / 2 - 0.3, bz: bz - 0.05, r: 0.15 });
    this.drawBoard();
    if (def.id === 'volley') {
      // spectators' spot: two beach parasols (canopy panels, ribs, a tilted pole planted in the
      // sand) over wooden benches, and a ball cart and towels by the court
      for (const [ux, uz, c] of [[cx - 10, cz - 5.5, '#ff8a80'], [cx + 10, cz - 5.5, '#7ec8ff']] as const) {
        const u = new THREE.Group(); u.position.set(ux, 0, uz); u.rotation.z = 0.08; scene.add(u);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.6, 8), toon('#f4efe6')); pole.position.y = 1.3; u.add(pole);
        for (let q = 0; q < 8; q++) {
          const a = (q / 8) * Math.PI * 2, a2 = ((q + 1) / 8) * Math.PI * 2;
          const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 2.72, 0), new THREE.Vector3(Math.sin(a) * 1.5, 2.2, Math.cos(a) * 1.5), new THREE.Vector3(Math.sin(a2) * 1.5, 2.2, Math.cos(a2) * 1.5)]); tri.computeVertexNormals();
          u.add(new THREE.Mesh(tri, toon(q % 2 ? '#ffffff' : c, { side: THREE.DoubleSide })));
          const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 4), toon('#c9ced6')); rib.position.set(Math.sin(a) * 0.75, 2.46, Math.cos(a) * 0.75); rib.rotation.set(Math.cos(a) * 1.23, 0, -Math.sin(a) * 1.23); u.add(rib);
        }
        const fin = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), toon('#f4efe6')); fin.position.y = 2.76; u.add(fin);
        const bench = new THREE.Group(); bench.position.set(ux, 0, uz + 0.9); scene.add(bench);
        for (let q = 0; q < 3; q++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.04, 0.12), toon('#c9a06a')); sl.position.set(0, 0.42, -0.14 + q * 0.14); sl.castShadow = true; bench.add(sl); }
        for (const sx of [-0.75, 0.75]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.4), toon('#a8784a')); leg.position.set(sx, 0.21, 0); bench.add(leg); }
        const towel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.36), toon(c)); towel.position.set(0.4, 0.45, 0); towel.rotation.y = 0.2; bench.add(towel);
        col.circles.push({ x: ux, z: uz, r: 0.2 }, { x: ux, z: uz + 0.9, r: 0.5 });
      }
      // a mesh ball cart with spare balls
      const cart = new THREE.Group(); cart.position.set(cx - 12.5, 0, cz + 1.5); scene.add(cart);
      for (const [x, z] of [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), toon('#9aa3ad')); l.position.set(x, 0.45, z); cart.add(l); }
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.5, 0.62), new THREE.MeshLambertMaterial({ color: '#2b2d33', transparent: true, opacity: 0.35, depthWrite: false })); bag.position.y = 0.62; cart.add(bag);
      for (let q = 0; q < 5; q++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), new THREE.MeshToonMaterial({ map: ballTexture() })); b.position.set(-0.18 + (q % 3) * 0.18, 0.55 + Math.floor(q / 3) * 0.2, (q % 2) * 0.15 - 0.07); cart.add(b); }
      col.circles.push({ x: cx - 12.5, z: cz + 1.5, r: 0.5 });
    }
    // the ball, its shadow and the landing marker
    this.ball = def.ball === 'volley' ? outline(new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), new THREE.MeshToonMaterial({ map: ballTexture() })), 1.06)
      : def.ball === 'pingpong' ? outline(new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), toon('#ff9f3d')), 1.12)
      : shuttlecock();
    this.ball.castShadow = true; this.ball.visible = false; scene.add(this.ball);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.visible = false; scene.add(this.shadow);
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), new THREE.MeshBasicMaterial({ color: 0xff5a4f, transparent: true, opacity: 0.8, depthWrite: false }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.visible = false; scene.add(this.marker);
    // team rings under the players
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.visible = false; scene.add(r); this.rings.push(r);
    }
    // two penguins per side, standing in when nobody plays that side
    for (let s = 0; s < 2; s++) for (let k = 0; k < def.teamMax; k++) {
      const c = new Chick({ species: def.npc.species, style: 'mochi', color: def.npc.colors[k % def.npc.colors.length], acc: k ? 'none' : 'hat', name: `${def.npc.name.replace('隊', '')}隊員`, npc: true });
      if (def.needs) c.setItem(def.needs); // the foxes and pandas play with rackets too
      const h = npcHome(def, s as Side, k);
      c.root.position.set(h.x, 0, h.z); c.root.rotation.y = s === 0 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(c.root); this.npcs.push(c);
    }
    // a chick partner for each side, who joins a player playing alone so it's two against two
    if (def.teamMax > 1) for (let s = 0; s < 2; s++) {
      const c = new Chick({ species: 'chick', style: 'mochi', color: '#ffc6d9', acc: 'bow', name: '小雞隊友', npc: true }); // pink, so you can tell them from yourself
      if (def.needs) c.setItem(def.needs);
      const h = partnerHome(def, s as Side);
      c.root.position.set(h.x, 0, h.z); c.root.visible = false;
      scene.add(c.root); this.partners.push(c);
    }
  }

  private teamName(s: Side) { return this.state.teams[s].length ? TEAM_NAMES[s] : this.def.npc.name; }

  private drawBoard() {
    const x = this.board, s = this.state;
    x.fillStyle = '#fff6df'; x.fillRect(0, 0, 512, 192);
    x.strokeStyle = '#4a3426'; x.lineWidth = 12; x.strokeRect(6, 6, 500, 180);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#4a3426'; x.font = '900 30px sans-serif'; x.fillText(this.def.label, 256, 38);
    for (const side of [0, 1] as const) {
      const cx = side ? 384 : 128;
      x.fillStyle = TEAM_COLORS[side]; x.beginPath(); x.arc(cx - 70, 88, 12, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#4a3426'; x.font = '900 28px sans-serif'; x.fillText(this.teamName(side), cx + 10, 88);
      x.font = '900 64px sans-serif'; x.fillText(String(s.score[side]), cx, 148);
    }
    x.font = '900 48px sans-serif'; x.fillText(':', 256, 145);
    if (s.winner >= 0) { x.fillStyle = '#ff5a4f'; x.font = '900 24px sans-serif'; x.fillText(`${this.teamName(s.winner as Side)} 贏了！`, 256, 100); }
    this.boardTex.needsUpdate = true;
  }

  setState(s: VbState) {
    const old = this.state;
    this.state = s;
    for (const side of [0, 1] as const) if (s.score[side] > old.score[side]) {
      if (s.winner === side) this.onWin(side, s); else this.onPoint(side, s);
    }
    this.drawBoard();
  }

  /** the flight the ball is on right now */
  active(now: number): Traj | null {
    const s = this.state;
    if (!s.cur) return null;
    return s.next && now >= s.cur.t1 ? s.next : s.cur;
  }

  sideOf(id: string): Side | null {
    const t = this.state.teams;
    return t[0].includes(id) ? 0 : t[1].includes(id) ? 1 : null;
  }

  /** can this player hit the ball right now? */
  canHit(id: string, x: number, z: number, now: number) {
    // the ball to return is the last flight we know of: the computer's return (next) if there is one.
    // The server moves on to it by itself when the hit arrives.
    const s = this.state, c = s.next ?? s.cur;
    if (!c || s.pointAt || s.winner >= 0 || this.sideOf(id) !== c.to || now < c.t0) return false;
    return canReach(this.def, c, now, x, z, 0.15);
  }

  /** has something happened that the server should hear about (the ball landed unreturned, a point is due)? */
  due(now: number) {
    const s = this.state, c = s.cur;
    if (!c) return false;
    if (s.winner >= 0) return now > s.winAt + 5.2;
    if (s.pointAt) return now > s.pointAt + 0.2;
    // every flight we know of has landed: the server needs a nudge to move on, whether the ball
    // came down unreturned on a player's side or the computer (or a partner) has a return to plan
    const last = s.next ?? c;
    return now > last.t1 + hitRules(this.def).late + 0.2;
  }

  update(dt: number, t: number, now: number, chickOf: (id: string) => Chick | undefined, fx: FX, camDir: THREE.Vector3, myId: string | null) {
    const s = this.state, tr = this.active(now);
    // the ball
    this.ball.visible = this.shadow.visible = !!tr;
    if (tr) {
      const p = ballAt(this.def, tr, now);
      this.ball.position.set(p.x, p.y, p.z);
      if (this.def.ball === 'shuttle') {
        // the cork leads the way
        const q = ballAt(this.def, tr, now + 0.03), d = V(q.x - p.x, q.y - p.y, q.z - p.z);
        if (d.lengthSq() > 1e-6) this.ball.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
      } else { this.ball.rotation.x += dt * 6; this.ball.rotation.z += dt * 4; }
      this.shadow.position.set(p.x, 0.03, p.z);
      this.shadow.scale.setScalar(Math.max(0.25, (this.def.ball === 'volley' ? 1.3 : 0.6) - p.y * 0.12));
      // a new flight just started: whoever hit it jumps, with a "pop"
      const key = `${tr.t0}:${tr.by}`;
      if (key !== this.lastKey && now >= tr.t0) {
        this.lastKey = key;
        this.onHitSound();
        const move = this.def.needs ? 'swing' : volleyMove(tr.y0); // a racket swing, or a volleyball pass: overhead with a jump, or a dig
        if (tr.by === 'npc') this.nearestNpc(tr.x0, tr.z0)?.playEmote(move);
        else if (tr.by !== myId) chickOf(tr.by)?.playEmote(move);
        fx.spawn('✦', '#ffd447', V(tr.x0, tr.y0 + 0.4, tr.z0), V(0, 1, 0), 0.6, 0.6);
        this.onHit(V(tr.x0, tr.y0, tr.z0), tr.by === myId);
      }
    }
    // where it will come down, on a side someone is playing
    const show = !!tr && tr === (s.next ?? s.cur) && now > tr.t0 && now < tr.t1 + hitRules(this.def).late && s.teams[tr.to].length > 0 && !s.pointAt;
    this.marker.visible = show;
    if (show && tr) {
      this.marker.position.set(tr.x1, 0.04, tr.z1);
      const k = Math.min(1, (now - tr.t0) / (tr.t1 - tr.t0));
      this.marker.scale.setScalar(1.6 - k * 0.6);
      (this.marker.material as THREE.MeshBasicMaterial).color.set(TEAM_COLORS[tr.to]);
    }
    // coloured rings under the players
    let ri = 0;
    for (const side of [0, 1] as const) for (const id of s.teams[side]) {
      const c = chickOf(id), r = this.rings[ri];
      if (!c || !r) continue;
      ri++;
      r.visible = true; r.position.set(c.root.position.x, 0.05, c.root.position.z);
      (r.material as THREE.MeshBasicMaterial).color.set(TEAM_COLORS[side]);
    }
    for (; ri < this.rings.length; ri++) this.rings[ri].visible = false;
    // penguins: play any side nobody has joined, chasing the ball when it comes their way
    this.npcs.forEach((c, i) => {
      const n = this.def.teamMax, side = Math.floor(i / n) as Side, k = i % n;
      const on = s.teams[side].length === 0;
      c.root.visible = on;
      if (!on) return;
      let goal = npcHome(this.def, side, k);
      if (tr && tr.to === side && now > tr.t0 - 0.5) {
        const pick = n === 1 ? 0 : Math.abs(tr.z1 - npcHome(this.def, side, 0).z) < Math.abs(tr.z1 - npcHome(this.def, side, 1).z) ? 0 : 1;
        if (this.npcs[side * n + pick] === c) goal = { x: tr.x1, z: tr.z1 };
      }
      const pos = c.root.position, dx = goal.x - pos.x, dz = goal.z - pos.z, d = Math.hypot(dx, dz);
      const step = Math.min(d, dt * 5.5);
      if (d > 0.05) { pos.x += (dx / d) * step; pos.z += (dz / d) * step; }
      c.moving = d > 0.15;
      const face = d > 0.15 ? Math.atan2(dx, dz) : (side === 0 ? Math.PI / 2 : -Math.PI / 2);
      let a = face - c.root.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a));
      c.root.rotation.y += a * Math.min(1, dt * 8);
      c.update(dt, t, fx, camDir);
    });
    // partners: stand beside a lone player, and run for the shots the server gave them
    this.partners.forEach((c, side) => {
      const on = needsPartner(this.def, s.teams[side].length);
      c.root.visible = on;
      if (!on) return;
      let goal = partnerHome(this.def, side as Side);
      const theirs = tr && tr.to === side && now > tr.t0 - 0.5 && ((s.next && s.next.x0 === tr.x1 && s.next.z0 === tr.z1) || (s.pointAt && tr === s.cur));
      if (theirs && tr) goal = { x: tr.x1, z: tr.z1 };
      const pos = c.root.position, dx = goal.x - pos.x, dz = goal.z - pos.z, d = Math.hypot(dx, dz);
      const step = Math.min(d, dt * 5.5);
      if (d > 0.05) { pos.x += (dx / d) * step; pos.z += (dz / d) * step; }
      c.moving = d > 0.15;
      const face = d > 0.15 ? Math.atan2(dx, dz) : (side === 0 ? Math.PI / 2 : -Math.PI / 2);
      let a = face - c.root.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a));
      c.root.rotation.y += a * Math.min(1, dt * 8);
      c.update(dt, t, fx, camDir);
    });
    void sideSign; void HIT_REACH;
  }

  private nearestNpc(x: number, z: number) {
    let best: Chick | null = null, bd = Infinity;
    for (const c of [...this.npcs, ...this.partners]) {
      if (!c.root.visible) continue;
      const d = Math.hypot(c.root.position.x - x, c.root.position.z - z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  circles() { return [...this.npcs, ...this.partners].filter((c) => c.root.visible).map((c) => ({ x: c.root.position.x, z: c.root.position.z, r: 0.7 })); }
}
