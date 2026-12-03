import { VOLLEY } from './constants';

// Beach volleyball, shared by the server and the clients.
//
// The ball is never simulated step by step. Every flight is a parabola from one
// point to another between two moments on the shared clock (seconds since 1970),
// so everyone can work out where the ball is at any time. The server only
// changes the flight when somebody hits it, when a point is scored, or when the
// next serve starts, so an idle court costs nothing.

/** One flight of the ball. `to` is the side it is flying to; `by` is who hit it ('npc' for the penguins). */
export interface Traj { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t0: number; t1: number; to: Side; by: string }
export type Side = 0 | 1;

export interface VbState {
  /** player ids on each side; an empty side is played by the penguins */
  teams: [string[], string[]];
  score: [number, number];
  /** the flight in the air (or waiting to be served when t0 is still ahead) */
  cur: Traj | null;
  /** a penguin's return, already decided, that starts when `cur` lands */
  next: Traj | null;
  /** when the ball lands with nobody to return it: who gets the point and when */
  pointAt: number;
  pointTo: Side;
  /** a team reached VOLLEY.toWin; a new game starts a few seconds later */
  winner: -1 | Side;
  winAt: number;
}

export const emptyVb = (): VbState => ({ teams: [[], []], score: [0, 0], cur: null, next: null, pointAt: 0, pointTo: 0, winner: -1, winAt: 0 });

/** side 0 is west of the net, side 1 east */
export const sideSign = (s: Side) => (s === 0 ? -1 : 1);
export const TEAM_NAMES = ['黃隊', '藍隊'] as const;
export const TEAM_COLORS = ['#ffd447', '#5b8def'] as const;
export const NPC_TEAM = '企鵝隊';
export const TEAM_MAX = 2;

/** where you must be to receive, and when */
export const HIT_HEIGHT = 1.3;
export const HIT_REACH = 2.3;
export const HIT_EARLY = 1.2;
export const HIT_LATE = 0.25;
/** how often the penguins miss */
export const NPC_MISS = 0.2;
export const SERVE_DELAY = 2.5;
export const WIN_PAUSE = 5;

/** Which half of the court (with a little run-off) a point is on, or null when off the court. */
export function courtSide(x: number, z: number, pad = 2.5): Side | null {
  const dx = x - VOLLEY.x, dz = z - VOLLEY.z;
  if (Math.abs(dx) > VOLLEY.half + pad || Math.abs(dz) > VOLLEY.w + pad) return null;
  return dx < 0 ? 0 : 1;
}
export const nearCourt = (x: number, z: number) => Math.hypot(x - VOLLEY.x, z - VOLLEY.z) < 14;

/** a random place to aim for on one side */
export function aimAt(side: Side, rnd = Math.random) {
  return {
    x: VOLLEY.x + sideSign(side) * (1.3 + rnd() * (VOLLEY.half - 2)),
    z: VOLLEY.z + (rnd() * 2 - 1) * (VOLLEY.w - 0.7),
  };
}

export function flight(from: { x: number; y: number; z: number }, to: { x: number; z: number }, t0: number, side: Side, by: string): Traj {
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { x0: r(from.x), y0: r(from.y), z0: r(from.z), x1: r(to.x), y1: HIT_HEIGHT, z1: r(to.z), t0: r(t0), t1: r(t0 + 1.7 + d * 0.05), to: side, by };
}

/** where the ball is at time t: held before the serve, arcing over the net, then dropping to the sand */
export function ballAt(tr: Traj, t: number) {
  if (t <= tr.t0) return { x: tr.x0, y: tr.y0, z: tr.z0 };
  const u = Math.min(1, (t - tr.t0) / (tr.t1 - tr.t0));
  const apex = 3.6 + Math.hypot(tr.x1 - tr.x0, tr.z1 - tr.z0) * 0.08;
  let y = tr.y0 + (tr.y1 - tr.y0) * u + 4 * apex * u * (1 - u);
  if (t > tr.t1) {
    const k = t - tr.t1; // keep falling after nobody hits it, with a little bounce
    y = Math.max(0.25, tr.y1 - 6 * k - 4.9 * k * k);
    if (y <= 0.25) y = 0.25 + Math.max(0, Math.sin((k - 0.15) * 9) * 0.35 * Math.exp(-k * 3));
  }
  return { x: tr.x0 + (tr.x1 - tr.x0) * u, y, z: tr.z0 + (tr.z1 - tr.z0) * u };
}

/** the penguins' resting places on a side */
export function npcHome(side: Side, k: number) {
  return { x: VOLLEY.x + sideSign(side) * (k ? 4.6 : 2.4), z: VOLLEY.z + (k ? -1.4 : 1.4) };
}
export const serveFrom = (side: Side) => ({ x: VOLLEY.x + sideSign(side) * (VOLLEY.half - 0.6), y: 2.2, z: VOLLEY.z });
