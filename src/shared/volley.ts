import { VOLLEY, gymFloor } from './constants';
import type { Species } from './constants';

// Ball games played over a net: beach volleyball, badminton and table tennis.
// They share the server and client code; only the court and the feel differ.
//
// The ball is never simulated step by step. Every flight is a parabola from one
// point to another between two moments on the shared clock (seconds since 1970),
// so everyone can work out where the ball is at any time. The server only
// changes the flight when somebody hits it, when a point is scored, or when the
// next serve starts, so an idle court costs nothing.

/** One flight of the ball. `to` is the side it is flying to; `by` is who hit it ('npc' for the computer team). */
export interface Traj { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t0: number; t1: number; to: Side; by: string }
export type Side = 0 | 1;

export interface VbState {
  /** player ids on each side; an empty side is played by the computer team */
  teams: [string[], string[]];
  score: [number, number];
  /** the flight in the air (or waiting to be served when t0 is still ahead) */
  cur: Traj | null;
  /** a computer return, already decided, that starts when `cur` lands */
  next: Traj | null;
  /** when the ball lands with nobody to return it: who gets the point and when */
  pointAt: number;
  pointTo: Side;
  /** a team reached the winning score; a new game starts a few seconds later */
  winner: -1 | Side;
  winAt: number;
}

export interface CourtDef {
  id: string;
  label: string;
  ball: 'volley' | 'shuttle' | 'pingpong';
  /** centre; the court runs along x and the net is at x */
  x: number; z: number;
  /** half the length and half the width of the playing area */
  half: number; w: number;
  net: number;
  toWin: number;
  teamMax: number;
  /** where shots land on a side, measured from the net */
  aimMin: number; aimMax: number; aimZ: number;
  /** how the ball flies: arc height and flight time */
  apex: number; apexPerDist: number; time: number; timePerDist: number;
  /** the computer team */
  npc: { name: string; species: Species; colors: string[] };
  /** how near you must be to join or keep playing */
  reach: number;
  /** what you must be holding to play */
  needs?: string;
  /** how forgiving a hit is: how far from the landing spot, and how early or late (defaults below) */
  hitReach?: number; hitEarly?: number; hitLate?: number;
}

const V = VOLLEY, G1 = gymFloor('gym1'), G2 = gymFloor('gym2');
export const COURTS: Record<string, CourtDef> = {
  volley: {
    id: 'volley', label: '沙灘排球', ball: 'volley', x: V.x, z: V.z, half: V.half, w: V.w, net: V.net, toWin: V.toWin, teamMax: 2,
    aimMin: 1.3, aimMax: V.half - 0.7, aimZ: V.w - 0.7, apex: 3.6, apexPerDist: 0.08, time: 1.7, timePerDist: 0.05,
    npc: { name: '企鵝隊', species: 'penguin', colors: ['#34406a', '#6f9fd8'] }, reach: 14,
  },
  badminton: {
    id: 'badminton', label: '羽毛球', ball: 'shuttle', x: G1.x, z: G1.z - 1, half: 6.2, w: 2.8, net: 1.7, toWin: 11, teamMax: 2,
    // a shuttle floats: slower flights, shots that land nearer the middle of each half, and a friendlier hit
    aimMin: 1.8, aimMax: 4.6, aimZ: 1.6, apex: 3.4, apexPerDist: 0.06, time: 2.3, timePerDist: 0.07,
    hitReach: 3.2, hitEarly: 1.1, hitLate: 0.3,
    npc: { name: '狐狸隊', species: 'fox', colors: ['#f28b3c', '#fff6ea'] }, reach: 11, needs: 'racket',
  },
  pp1: {
    id: 'pp1', label: '桌球', ball: 'pingpong', x: G2.x, z: G2.z - 4, half: 2.0, w: 1.0, net: 1.15, toWin: 11, teamMax: 1,
    aimMin: 2.9, aimMax: 4.0, aimZ: 0.9, apex: 0.9, apexPerDist: 0.04, time: 1.35, timePerDist: 0.04, hitReach: 2.8, hitEarly: 1.1, hitLate: 0.35,
    npc: { name: '貓熊隊', species: 'panda', colors: ['#ffffff'] }, reach: 6, needs: 'paddle',
  },
  pp2: {
    id: 'pp2', label: '桌球', ball: 'pingpong', x: G2.x, z: G2.z + 3.5, half: 2.0, w: 1.0, net: 1.15, toWin: 11, teamMax: 1,
    aimMin: 2.9, aimMax: 4.0, aimZ: 0.9, apex: 0.9, apexPerDist: 0.04, time: 1.35, timePerDist: 0.04, hitReach: 2.8, hitEarly: 1.1, hitLate: 0.35,
    npc: { name: '貓熊隊', species: 'panda', colors: ['#ffffff'] }, reach: 6, needs: 'paddle',
  },
};
export const COURT_IDS = Object.keys(COURTS);

export const emptyVb = (): VbState => ({ teams: [[], []], score: [0, 0], cur: null, next: null, pointAt: 0, pointTo: 0, winner: -1, winAt: 0 });

/** side 0 is west of the net, side 1 east */
export const sideSign = (s: Side) => (s === 0 ? -1 : 1);
export const TEAM_NAMES = ['黃隊', '藍隊'] as const;
export const TEAM_COLORS = ['#ffd447', '#5b8def'] as const;
/** kept for older callers: the volleyball penguins */
export const NPC_TEAM = '企鵝隊';
export const TEAM_MAX = 2;

/** where you must be to receive, and when */
export const HIT_HEIGHT = 1.3;
export const HIT_REACH = 2.3;
export const HIT_EARLY = 1.2;
export const HIT_LATE = 0.25;
/** how often the computer team misses */
export const NPC_MISS = 0.2;
export const SERVE_DELAY = 2.5;
export const WIN_PAUSE = 5;

/** how forgiving hits are on a court */
export const hitRules = (c: CourtDef) => ({ reach: c.hitReach ?? HIT_REACH, early: c.hitEarly ?? HIT_EARLY, late: c.hitLate ?? HIT_LATE });

/** Which half of the court (with a little run-off) a point is on, or null when off the court. */
export function courtSide(c: CourtDef, x: number, z: number, pad = 2.5): Side | null {
  const dx = x - c.x, dz = z - c.z;
  if (Math.abs(dx) > Math.max(c.half, c.aimMax) + pad || Math.abs(dz) > c.w + pad) return null;
  return dx < 0 ? 0 : 1;
}
export const nearCourt = (c: CourtDef, x: number, z: number) => Math.hypot(x - c.x, z - c.z) < c.reach;
/** the court someone is standing at, if any */
export const courtAt = (x: number, z: number) => Object.values(COURTS).find((c) => nearCourt(c, x, z)) ?? null;

/** a random place to aim for on one side */
export function aimAt(c: CourtDef, side: Side, rnd = Math.random) {
  return { x: c.x + sideSign(side) * (c.aimMin + rnd() * (c.aimMax - c.aimMin)), z: c.z + (rnd() * 2 - 1) * c.aimZ };
}

export function flight(c: CourtDef, from: { x: number; y: number; z: number }, to: { x: number; z: number }, t0: number, side: Side, by: string): Traj {
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { x0: r(from.x), y0: r(from.y), z0: r(from.z), x1: r(to.x), y1: HIT_HEIGHT, z1: r(to.z), t0: r(t0), t1: r(t0 + c.time + d * c.timePerDist), to: side, by };
}

/** where the ball is at time t: held before the serve, arcing over the net, then dropping to the floor */
export function ballAt(c: CourtDef, tr: Traj, t: number) {
  if (t <= tr.t0) return { x: tr.x0, y: tr.y0, z: tr.z0 };
  const u = Math.min(1, (t - tr.t0) / (tr.t1 - tr.t0));
  const apex = c.apex + Math.hypot(tr.x1 - tr.x0, tr.z1 - tr.z0) * c.apexPerDist;
  let y = tr.y0 + (tr.y1 - tr.y0) * u + 4 * apex * u * (1 - u);
  // a shuttle: hit hard, it slows in the air (feathers drag), peaks early and drops more steeply
  let h = u;
  if (c.ball === 'shuttle') { h = 1 - Math.pow(1 - u, 1.7); const s = Math.pow(u, 0.72); y = tr.y0 + (tr.y1 - tr.y0) * u + 4 * apex * s * (1 - s); }
  // table tennis: two arcs that meet on the table: over the net and down onto the receiver's
  // half, then up off the table to the receiver's bat
  if (c.ball === 'pingpong' && u < 1) {
    const TABLE = 0.99, UB = 0.6; // the table's top (with the ball's radius), and when it bounces
    if (u < UB) { const s = u / UB; y = tr.y0 + (TABLE - tr.y0) * s + 4 * 0.55 * s * (1 - s); }
    else { const s = (u - UB) / (1 - UB); y = TABLE + (tr.y1 - TABLE) * s + 4 * 0.35 * s * (1 - s); }
  }
  if (t > tr.t1) {
    const k = t - tr.t1; // keep falling after nobody hits it, with a little bounce
    const floor = c.ball === 'shuttle' ? 0.12 : c.ball === 'pingpong' ? 0.06 : 0.25;
    y = Math.max(floor, c.ball === 'shuttle' ? tr.y1 - 3.2 * k : tr.y1 - 6 * k - 4.9 * k * k); // a shuttle falls at its slow terminal speed
    if (y <= floor && c.ball !== 'shuttle') y = floor + Math.max(0, Math.sin((k - 0.15) * 9) * 0.35 * Math.exp(-k * 3));
  }
  return { x: tr.x0 + (tr.x1 - tr.x0) * h, y, z: tr.z0 + (tr.z1 - tr.z0) * h };
}

/** the heights you can reach the ball at: a racket overhead, a dig near the sand or a jumping
 *  overhead pass, a bat over the table */
const HIT_Y: Record<CourtDef['ball'], [number, number]> = { shuttle: [0.35, 3.5], volley: [0.3, 3.0], pingpong: [0.75, 1.7] }; // (a volleyball up to 3 m: a chick jumps for it)
/**
 * Can someone standing at (x, z) hit this flight at time `now`? Only while it is coming down to
 * them, within reach of where it actually is, and at a height they can get a racket (or arms) to:
 * not while it's still high over the net, and not once it is on the floor. Shared by the server
 * (which decides) and the client (which lights the button), so both agree.
 */
export function canReach(c: CourtDef, tr: Traj, now: number, x: number, z: number, slack = 0) {
  const hr = hitRules(c);
  if (now < tr.t1 - hr.early || now > tr.t1 + hr.late) return false;
  const p = ballAt(c, tr, now), [lo, hi] = HIT_Y[c.ball];
  return p.y >= lo && p.y <= hi && Math.hypot(x - p.x, z - p.z) <= hr.reach - slack;
}

/** the computer players' resting places on a side */
export function npcHome(c: CourtDef, side: Side, k: number) {
  if (c.teamMax === 1) return { x: c.x + sideSign(side) * (c.aimMin + c.aimMax) / 2, z: c.z };
  const mid = (c.aimMin + c.aimMax) / 2;
  return { x: c.x + sideSign(side) * (k ? mid + 1.2 : mid - 1.2), z: c.z + (k ? -c.w * 0.4 : c.w * 0.4) };
}
/** a short-handed side gets a computer partner, who stands where the second player would */
export const partnerHome = (c: CourtDef, side: Side) => npcHome(c, side, 1);
export const needsPartner = (c: CourtDef, humans: number) => humans > 0 && humans < c.teamMax;
/** how often the partner misses (a little less than the other team, they're on your side!) */
export const PARTNER_MISS = 0.12;
export const serveFrom = (c: CourtDef, side: Side) => ({ x: c.x + sideSign(side) * (c.aimMax - 0.3), y: c.ball === 'pingpong' ? 1.4 : 2.2, z: c.z });

/** how a volleyball is played at this height: an overhead pass with a jump, or a dig */
export const volleyMove = (y: number) => (y > 2.0 ? 'set' : 'bump');
