import * as THREE from 'three';
import { VOLLEY } from '../shared/constants';
import {
  HIT_EARLY, HIT_LATE, HIT_REACH, NPC_TEAM, TEAM_COLORS, TEAM_NAMES, ballAt, emptyVb, npcHome, sideSign,
  type Side, type Traj, type VbState,
} from '../shared/volley';
import { Chick, INK, outline, toon } from './chick';
import type { FX } from './fx';
import type { Colliders } from './world';

// The beach volleyball court: net, lines, scoreboard, the ball and the penguin team
// that plays any side nobody has joined.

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

export class Volley {
  state: VbState = emptyVb();
  /** fired when a team scores or wins */
  onPoint: (side: Side, s: VbState) => void = () => {};
  onWin: (side: Side, s: VbState) => void = () => {};
  onHitSound: () => void = () => {};

  private ball: THREE.Mesh;
  private shadow: THREE.Mesh;
  private marker: THREE.Mesh;
  private rings: THREE.Mesh[] = [];
  private npcs: Chick[] = [];
  private board: CanvasRenderingContext2D;
  private boardTex: THREE.CanvasTexture;
  private lastKey = '';
  private lastStart = -1;

  constructor(scene: THREE.Scene, col: Colliders) {
    const { x: cx, z: cz, half, w, net } = VOLLEY;
    // court lines
    const lineM = toon('#ffffff');
    const line = (x: number, z: number, lx: number, lz: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(lx, 0.02, lz), lineM); m.position.set(x, 0.02, z); scene.add(m);
    };
    line(cx, cz - w, half * 2, 0.12); line(cx, cz + w, half * 2, 0.12);
    line(cx - half, cz, 0.12, w * 2); line(cx + half, cz, 0.12, w * 2);
    // net and posts
    const postM = toon('#ffffff');
    for (const s of [-1, 1]) {
      const post = outline(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, net + 0.3, 10), postM), 1.1);
      post.position.set(cx, (net + 0.3) / 2, cz + s * (w + 0.7)); post.castShadow = true; scene.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), toon('#ff6b6b')); cap.position.set(cx, net + 0.35, cz + s * (w + 0.7)); scene.add(cap);
    }
    const netW = w * 2 + 1.4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(netW, 0.9), new THREE.MeshBasicMaterial({ map: netTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    mesh.position.set(cx, net - 0.45, cz); mesh.rotation.y = Math.PI / 2; scene.add(mesh);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, netW), toon('#ffffff')); band.position.set(cx, net, cz); scene.add(band);
    col.segs.push({ ax: cx, az: cz - w - 0.7, bx: cx, bz: cz + w + 0.7, r: 0.2 }); // can't walk through the net
    // scoreboard facing the path from the north, readable from both sides
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
    this.board = cv.getContext('2d')!;
    this.boardTex = new THREE.CanvasTexture(cv); this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshBasicMaterial({ map: this.boardTex });
    const wood = toon('#c08d58');
    const sb = new THREE.Mesh(new THREE.BoxGeometry(4, 1.5, 0.12), [wood, wood, wood, wood, face, face]);
    sb.position.set(cx, 3.1, cz - w - 3.2); sb.castShadow = true; scene.add(sb);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.2, 8), INK); p.position.set(cx + s * 1.7, 1.6, cz - w - 3.25); scene.add(p); }
    col.segs.push({ ax: cx - 1.7, az: cz - w - 3.25, bx: cx + 1.7, bz: cz - w - 3.25, r: 0.15 });
    this.drawBoard();
    // beach umbrellas for the spectators
    for (const [ux, uz, c] of [[cx - 10, cz - 5.5, '#ff8a80'], [cx + 10, cz - 5.5, '#7ec8ff']] as const) {
      const u = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.55, 16, 1, true), toon(c, { side: THREE.DoubleSide })); u.position.set(ux, 2.6, uz); scene.add(outline(u, 1.03));
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), INK); p.position.set(ux, 1.3, uz); scene.add(p);
      col.circles.push({ x: ux, z: uz, r: 0.2 });
    }
    // the ball, its shadow and the landing marker
    this.ball = outline(new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), new THREE.MeshToonMaterial({ map: ballTexture() })), 1.06);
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
    for (let s = 0; s < 2; s++) for (let k = 0; k < 2; k++) {
      const c = new Chick({ species: 'penguin', style: 'mochi', color: k ? '#6f9fd8' : '#34406a', acc: k ? 'none' : 'hat', name: `企鵝隊員`, npc: true });
      const h = npcHome(s as Side, k);
      c.root.position.set(h.x, 0, h.z); c.root.rotation.y = s === 0 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(c.root); this.npcs.push(c);
    }
  }

  private teamName(s: Side) { return this.state.teams[s].length ? TEAM_NAMES[s] : NPC_TEAM; }

  private drawBoard() {
    const x = this.board, s = this.state;
    x.fillStyle = '#fff6df'; x.fillRect(0, 0, 512, 192);
    x.strokeStyle = '#4a3426'; x.lineWidth = 12; x.strokeRect(6, 6, 500, 180);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#4a3426'; x.font = '900 30px sans-serif'; x.fillText('沙灘排球 🏐', 256, 38);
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
    const s = this.state, c = s.cur;
    if (!c || s.next || s.pointAt || s.winner >= 0 || this.sideOf(id) !== c.to) return false;
    return now >= c.t1 - HIT_EARLY && now <= c.t1 + HIT_LATE && Math.hypot(x - c.x1, z - c.z1) <= HIT_REACH - 0.15;
  }

  /** has something happened that the server should hear about (the ball landed unreturned, a point is due)? */
  due(now: number) {
    const s = this.state, c = s.cur;
    if (!c) return false;
    if (s.winner >= 0) return now > s.winAt + 5.2;
    if (s.pointAt) return now > s.pointAt + 0.2;
    if (s.next) return false;
    return s.teams[c.to].length > 0 && now > c.t1 + HIT_LATE + 0.2;
  }

  update(dt: number, t: number, now: number, chickOf: (id: string) => Chick | undefined, fx: FX, camDir: THREE.Vector3, myId: string | null) {
    const s = this.state, tr = this.active(now);
    // the ball
    this.ball.visible = this.shadow.visible = !!tr;
    if (tr) {
      const p = ballAt(tr, now);
      this.ball.position.set(p.x, p.y, p.z);
      this.ball.rotation.x += dt * 6; this.ball.rotation.z += dt * 4;
      this.shadow.position.set(p.x, 0.03, p.z);
      this.shadow.scale.setScalar(Math.max(0.4, 1.3 - p.y * 0.12));
      // a new flight just started: whoever hit it jumps, with a "pop"
      const key = `${tr.t0}:${tr.by}`;
      if (key !== this.lastKey && now >= tr.t0) {
        this.lastKey = key;
        this.onHitSound();
        if (tr.by === 'npc') this.nearestNpc(tr.x0, tr.z0)?.playEmote('jump');
        else if (tr.by !== myId) chickOf(tr.by)?.playEmote('jump');
        fx.spawn('✦', '#ffd447', V(tr.x0, tr.y0 + 0.4, tr.z0), V(0, 1, 0), 0.6, 0.6);
      }
    }
    // where it will come down, on a side someone is playing
    const show = !!tr && now > tr.t0 && now < tr.t1 + HIT_LATE && s.teams[tr.to].length > 0 && !s.next && !s.pointAt;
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
      const side = (i >> 1) as Side, k = i & 1;
      const on = s.teams[side].length === 0;
      c.root.visible = on;
      if (!on) return;
      let goal = npcHome(side, k);
      if (tr && tr.to === side && now > tr.t0 - 0.5) {
        const mine = this.npcs[side * 2 + (Math.abs(tr.z1 - npcHome(side, 0).z) < Math.abs(tr.z1 - npcHome(side, 1).z) ? 0 : 1)] === c;
        if (mine) goal = { x: tr.x1, z: tr.z1 };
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
    void sideSign;
  }

  private nearestNpc(x: number, z: number) {
    let best: Chick | null = null, bd = Infinity;
    for (const c of this.npcs) {
      if (!c.root.visible) continue;
      const d = Math.hypot(c.root.position.x - x, c.root.position.z - z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  circles() { return this.npcs.filter((c) => c.root.visible).map((c) => ({ x: c.root.position.x, z: c.root.position.z, r: 0.7 })); }
}
