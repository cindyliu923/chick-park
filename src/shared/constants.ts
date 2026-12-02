// World layout and game constants shared by the client and the server.
// Facing: a chick with rotation `ry` looks along (sin ry, 0, cos ry).

export const ISLAND_RADIUS = 52;
export const WALK_RADIUS = 50;
export const ISLAND_CAPACITY = 40;
export const SPOT_REACH = 2.4; // how close you must be to use a spot

export const LOOKS = ['mochi', 'fluffy', 'egg'] as const;
export type Look = (typeof LOOKS)[number];
export const LOOK_LABEL: Record<Look, string> = { mochi: '麻糬', fluffy: '毛球', egg: '蛋殼寶寶' };

export const COLORS = ['#ffe066', '#fff3d6', '#ffc6d9', '#c4e4ff', '#e2bf98'] as const;
export const COLOR_LABEL = ['小黃', '奶油白', '草莓粉', '天空藍', '可可'];

export const ACCESSORIES = ['none', 'bow', 'hat', 'glasses', 'headphones'] as const;
export type Accessory = (typeof ACCESSORIES)[number];
export const ACC_LABEL: Record<Accessory, string> = {
  none: '不戴', bow: '蝴蝶結', hat: '草帽', glasses: '眼鏡', headphones: '耳機',
};

export const ACTIVITIES = ['idle', 'drum', 'sleep', 'massage', 'sit', 'ride'] as const;
export type Activity = (typeof ACTIVITIES)[number];

export const EMOTES = [
  { id: 'wave', label: '揮手' },
  { id: 'heart', label: '愛心' },
  { id: 'dance', label: '跳舞' },
  { id: 'kiss', label: '飛吻' },
  { id: 'jump', label: '跳跳' },
] as const;
export type EmoteId = (typeof EMOTES)[number]['id'] | 'sip';
export const EMOTE_IDS: readonly string[] = [...EMOTES.map((e) => e.id), 'sip'];

export const DRINKS = [
  { id: 'boba', label: '珍珠奶茶', color: '#c99a6b', top: '#c99a6b' },
  { id: 'mango', label: '芒果冰沙', color: '#ffb347', top: '#ffd27f' },
  { id: 'corn', label: '玉米濃湯奶茶', color: '#f6d77a', top: '#fff1b8' },
  { id: 'pudding', label: '布丁蛋蛋鮮奶', color: '#fff4dc', top: '#f5c04a' },
  { id: 'cloud', label: '雲朵棉花糖可可', color: '#8a5a3b', top: '#ffffff' },
] as const;
export const DRINK_IDS: readonly string[] = DRINKS.map((d) => d.id);

export const QUICK_PHRASES = [
  '哈囉！', '你好可愛 💛', '一起喝飲料嗎？', '來打鼓！', '好睏喔 😴', '謝謝你！', '跟我來！', '掰掰～',
];

export const REPORT_REASONS = ['不雅言語', '騷擾別人', '洗頻', '其他'];

export type SpotKind = 'drum' | 'sleep' | 'massage' | 'sit' | 'drink' | 'ride';
/** A place you can use. Rides have several seats: the server hands out `${id}-${n}`. */
export interface Spot { id: string; kind: SpotKind; x: number; z: number; ry: number; seats?: number }

const face = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
const toward = (from: { x: number; z: number }, to: { x: number; z: number }, d: number) => {
  const l = Math.hypot(to.x - from.x, to.z - from.z) || 1;
  return { x: from.x + ((to.x - from.x) / l) * d, z: from.z + ((to.z - from.z) / l) * d };
};
const ORIGIN = { x: 0, z: 0 };

// ---------------------------------------------------------------------------
// Map: a castle plaza in the middle, a main street from the gate in the south,
// and themed areas around it. North is -z.
// ---------------------------------------------------------------------------
export const PLAZA = { x: 0, z: 0, r: 10 };
export const CASTLE = { x: 0, z: -21 };
export const GATE = { x: 0, z: 36 };
export const STAGE = { x: -27, z: 0, r: 3.4, h: 0.18 };
export const DRINK_SHOP = { x: 27, z: -1.5 };
export const WAFFLE_STAND = { x: 27, z: 11 };
export const MEETING = { x: -13, z: -13 };
export const WHEEL = { x: 25, z: -25, r: 7.5, h: 11, period: 70 };
export const CAROUSEL = { x: -25, z: -25, r: 5.2, period: 24 };
export const CAFE_TABLES = [{ x: 21.5, z: 4.0 }, { x: 24.5, z: 6.8 }, { x: 21.5, z: 8.5 }];
export const NESTS = [{ x: -24, z: 19 }, { x: -20.5, z: 22.5 }, { x: -18, z: 18 }, { x: -22.5, z: 15.5 }];
export const CUSHIONS = [{ x: 20, z: 20 }, { x: 23.5, z: 18.5 }, { x: 22.5, z: 22.5 }];
export const LOUNGERS = [{ x: 12, z: 43.5 }, { x: 16.5, z: 41.8 }, { x: 21, z: 39.5 }, { x: 25, z: 36.8 }];

export interface Zone { id: string; name: string; x: number; z: number; r: number; floor: string }
export const ZONES: Zone[] = [
  { id: 'plaza', name: '城堡廣場', x: PLAZA.x, z: PLAZA.z, r: PLAZA.r, floor: '#f6e8c0' },
  { id: 'castle', name: '蛋殼城堡', x: CASTLE.x, z: CASTLE.z, r: 8, floor: '#f1dfb3' },
  { id: 'music', name: '音樂區', x: STAGE.x, z: STAGE.z, r: 7, floor: '#e8d4f5' },
  { id: 'food', name: '美食街', x: 24.5, z: 5, r: 9, floor: '#ffe3ea' },
  { id: 'meeting', name: '鳥巢會議室', x: MEETING.x, z: MEETING.z, r: 4.2, floor: '#d8b07a' },
  { id: 'carousel', name: '旋轉木馬', x: CAROUSEL.x, z: CAROUSEL.z, r: 8, floor: '#ffeec2' },
  { id: 'wheel', name: '摩天輪', x: WHEEL.x, z: WHEEL.z, r: 8, floor: '#d9ecff' },
  { id: 'nap', name: '午睡草地', x: -21, z: 19, r: 7, floor: '#c9ebb4' },
  { id: 'spa', name: '小雞 SPA', x: 22, z: 20.5, r: 6, floor: '#ffe3ea' },
  { id: 'beach', name: '貝殼海灘', x: 18.5, z: 40.5, r: 6, floor: '#f6e3b0' },
  { id: 'gate', name: '入口大門', x: GATE.x, z: GATE.z - 4, r: 5, floor: '#f6e8c0' },
];

/** Walkways drawn on the ground: [ax, az, bx, bz, width]. */
export const PATHS: [number, number, number, number, number][] = [
  [0, 40, 0, 8, 5.5], // main street
  [0, -8, 0, -15, 4.5],
  [-8, 0, -21, 0, 3.6], [8, 0, 17, 0, 3.6],
  [-6, -6, -19.5, -19.5, 3.2], [6, -6, 19.5, -19.5, 3.2],
  [-6, 6, -16.5, 15, 3.2], [6, 6, 17.5, 16.5, 3.2],
  [24.5, 13, 22.5, 16, 2.6], [23.5, 26, 19.5, 37.5, 2.8],
  [-9, -9, -11, -11, 3.0],
];

const wheelFace = face(WHEEL.x, WHEEL.z, 0, 0);
const carouselEdge = toward(CAROUSEL, ORIGIN, CAROUSEL.r + 1.6);
const wheelFront = toward(WHEEL, ORIGIN, 3.2);

export const SPOTS: Spot[] = [
  { id: 'drum', kind: 'drum', x: STAGE.x - 0.4, z: STAGE.z, ry: Math.PI / 2 },
  { id: 'drink', kind: 'drink', x: DRINK_SHOP.x - 2.1, z: DRINK_SHOP.z, ry: Math.PI / 2 },
  { id: 'wheel', kind: 'ride', x: wheelFront.x, z: wheelFront.z, ry: wheelFace, seats: 8 },
  { id: 'carousel', kind: 'ride', x: carouselEdge.x, z: carouselEdge.z, ry: face(carouselEdge.x, carouselEdge.z, CAROUSEL.x, CAROUSEL.z), seats: 8 },
  ...NESTS.map((n, i) => ({ id: `nest${i}`, kind: 'sleep' as const, x: n.x, z: n.z, ry: face(n.x, n.z, 0, 0) })),
  ...CUSHIONS.map((c, i) => ({ id: `spa${i}`, kind: 'massage' as const, x: c.x, z: c.z, ry: face(c.x, c.z, 0, 0) })),
  ...Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const x = MEETING.x + Math.sin(a) * 2.1, z = MEETING.z + Math.cos(a) * 2.1;
    return { id: `meet${i}`, kind: 'sit' as const, x, z, ry: face(x, z, MEETING.x, MEETING.z) };
  }),
  ...CAFE_TABLES.flatMap((t, i) => [
    { id: `cafe${i}a`, kind: 'sit' as const, x: t.x - 0.95, z: t.z, ry: Math.PI / 2 },
    { id: `cafe${i}b`, kind: 'sit' as const, x: t.x + 0.95, z: t.z, ry: -Math.PI / 2 },
  ]),
  ...LOUNGERS.map((l, i) => ({ id: `beach${i}`, kind: 'sit' as const, x: l.x, z: l.z, ry: Math.atan2(l.x, l.z) })),
];
export const SPOT_BY_ID: Record<string, Spot> = Object.fromEntries(SPOTS.map((s) => [s.id, s]));

/** "wheel-3" -> the wheel spot; plain ids map to themselves. */
export function spotOf(id: string | null | undefined): Spot | undefined {
  if (!id) return undefined;
  return SPOT_BY_ID[id] ?? SPOT_BY_ID[id.split('-')[0]];
}

/** Where a ride seat is at time `t` (seconds, shared clock). Pure math so every client agrees. */
export function ridePose(seat: string, t: number): { x: number; y: number; z: number; ry: number } | null {
  const [ride, n] = seat.split('-');
  const i = Number(n);
  if (!Number.isFinite(i)) return null;
  if (ride === 'wheel') {
    const a = (i / 8) * Math.PI * 2 + (t / WHEEL.period) * Math.PI * 2;
    const lx = Math.sin(a) * WHEEL.r; // in the wheel's plane
    const y = WHEEL.h + Math.cos(a) * WHEEL.r - 2.6; // gondolas hang below the rim
    // the wheel's plane is perpendicular to the direction it faces
    const rx = Math.cos(wheelFace), rz = -Math.sin(wheelFace);
    return { x: WHEEL.x + rx * lx, y, z: WHEEL.z + rz * lx, ry: wheelFace };
  }
  if (ride === 'carousel') {
    const a = (i / 8) * Math.PI * 2 + (t / CAROUSEL.period) * Math.PI * 2;
    const R = CAROUSEL.r - 1.3;
    return {
      x: CAROUSEL.x + Math.sin(a) * R, z: CAROUSEL.z + Math.cos(a) * R,
      y: 0.75 + 0.35 * Math.sin(t * 2.2 + i * 1.3), ry: a + Math.PI / 2,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Trees: scattered with a fixed seed so the server and every client agree.
// ---------------------------------------------------------------------------
function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
export function onPath(x: number, z: number, pad = 0) {
  return PATHS.some(([ax, az, bx, bz, w]) => distToSegment(x, z, ax, az, bx, bz) < w / 2 + pad);
}
export function inZone(x: number, z: number, pad = 0) {
  return ZONES.some((zn) => Math.hypot(x - zn.x, z - zn.z) < zn.r + pad);
}

export const TREES: { x: number; z: number; s: number }[] = (() => {
  let seed = 20251;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const out: { x: number; z: number; s: number }[] = [];
  for (let tries = 0; out.length < 70 && tries < 4000; tries++) {
    const a = rnd() * Math.PI * 2, r = 8 + rnd() * 37;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (inZone(x, z, 2) || onPath(x, z, 2)) continue;
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < 4)) continue;
    out.push({ x, z, s: 0.9 + rnd() * 0.7 });
  }
  return out;
})();

// Circles you cannot walk through.
export const OBSTACLES: { x: number; z: number; r: number }[] = [
  { x: 0, z: 0, r: 2.7 }, // fountain
  { x: CASTLE.x, z: CASTLE.z - 0.5, r: 5.6 },
  { x: DRINK_SHOP.x + 0.2, z: DRINK_SHOP.z, r: 1.7 },
  { x: WAFFLE_STAND.x + 0.2, z: WAFFLE_STAND.z, r: 1.7 },
  { x: STAGE.x + 0.5, z: STAGE.z, r: 0.95 }, // drum kit
  { x: MEETING.x, z: MEETING.z, r: 1.3 },
  { x: CAROUSEL.x, z: CAROUSEL.z, r: CAROUSEL.r + 0.3 },
  ...[-1, 1].map((s) => ({ x: WHEEL.x + Math.cos(wheelFace) * s * 3.2, z: WHEEL.z - Math.sin(wheelFace) * s * 3.2, r: 0.9 })),
  ...[-1, 1].map((s) => ({ x: GATE.x + s * 5, z: GATE.z, r: 1.4 })),
  ...CAFE_TABLES.map((t) => ({ x: t.x, z: t.z, r: 0.45 })),
  ...NESTS.map((n) => ({ x: n.x, z: n.z, r: 0.9 })),
  ...CUSHIONS.map((c) => ({ x: c.x, z: c.z, r: 0.8 })),
  ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.55 * t.s })),
];

export function groundHeight(x: number, z: number): number {
  return Math.hypot(x - STAGE.x, z - STAGE.z) < STAGE.r ? STAGE.h : 0;
}

/** New chicks appear just inside the gate, facing the castle. */
export function randomSpawn(): { x: number; z: number; ry: number } {
  return { x: (Math.random() - 0.5) * 6, z: GATE.z - 6 - Math.random() * 3, ry: Math.PI };
}
