// The rooms far out over the sea (shop interiors, the halls, the gym's floors, the reef...) are only
// seen when you're inside them, so they aren't built at start-up: each registers here and is built the
// first time someone needs it — when you go through its door (behind the fade), or whenever you're
// found standing in it (a restored place after a refresh, a fast-travel). Start-up only builds the
// island you can see.

interface Entry { name: string; x: number; z: number; w: number; d: number; build: () => void; done: boolean }
const entries: Entry[] = [];
const inside = (e: Entry, x: number, z: number, pad: number) => Math.abs(x - e.x) <= e.w / 2 + pad && Math.abs(z - e.z) <= e.d / 2 + pad;

/** a room to build the first time it's needed */
export function lazyRoom(room: { id?: string; name?: string; x: number; z: number; w: number; d: number }, build: () => void) {
  entries.push({ name: room.id ?? room.name ?? '', x: room.x, z: room.z, w: room.w, d: room.d, build, done: false });
}
/** is there a room here still to build? */
export const needsBuild = (x: number, z: number) => entries.some((e) => !e.done && inside(e, x, z, 1));
/** build whatever room this point is in, if it isn't yet */
export function ensureAt(x: number, z: number) {
  for (const e of entries) if (!e.done && inside(e, x, z, 1)) { e.done = true; e.build(); }
}
/** build one by name (for the few things that need a room's parts from outside it) */
export function ensureRoom(name: string) { for (const e of entries) if (!e.done && e.name === name) { e.done = true; e.build(); } }
