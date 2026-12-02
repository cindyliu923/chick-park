// World layout and game constants shared by the client and the server.
// Facing: a chick with rotation `ry` looks along (sin ry, 0, cos ry).

export const ISLAND_RADIUS = 15.5;
export const WALK_RADIUS = 14.6;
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

export const ACTIVITIES = ['idle', 'drum', 'sleep', 'massage', 'sit'] as const;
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

export type SpotKind = 'drum' | 'sleep' | 'massage' | 'sit' | 'drink';
export interface Spot { id: string; kind: SpotKind; x: number; z: number; ry: number }

const face = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);

// --- landmarks ---
export const STAGE = { x: -10, z: -1.5, r: 2.8, h: 0.16 };
export const DRINK_SHOP = { x: 10.2, z: -1.5 };
export const MEETING = { x: -3.5, z: -8.5 };
export const CASTLE = { x: 0, z: -12.6 };
export const CAFE_TABLES = [{ x: 8.6, z: 3.0 }, { x: 11.2, z: 4.4 }];
export const NESTS = [{ x: -8.6, z: 7.0 }, { x: -6.0, z: 9.3 }, { x: -4.4, z: 6.5 }];
export const CUSHIONS = [{ x: 5.8, z: 8.8 }, { x: 8.6, z: 7.2 }];

export const SPOTS: Spot[] = [
  { id: 'drum', kind: 'drum', x: STAGE.x - 0.4, z: STAGE.z, ry: Math.PI / 2 },
  { id: 'drink', kind: 'drink', x: DRINK_SHOP.x - 2.1, z: DRINK_SHOP.z, ry: Math.PI / 2 },
  ...NESTS.map((n, i) => ({ id: `nest${i}`, kind: 'sleep' as const, x: n.x, z: n.z, ry: face(n.x, n.z, 0, 0) })),
  ...CUSHIONS.map((c, i) => ({ id: `spa${i}`, kind: 'massage' as const, x: c.x, z: c.z, ry: face(c.x, c.z, 0, 0) })),
  ...Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const x = MEETING.x + Math.sin(a) * 1.9, z = MEETING.z + Math.cos(a) * 1.9;
    return { id: `meet${i}`, kind: 'sit' as const, x, z, ry: face(x, z, MEETING.x, MEETING.z) };
  }),
  ...CAFE_TABLES.flatMap((t, i) => [
    { id: `cafe${i}a`, kind: 'sit' as const, x: t.x - 0.95, z: t.z, ry: Math.PI / 2 },
    { id: `cafe${i}b`, kind: 'sit' as const, x: t.x + 0.95, z: t.z, ry: -Math.PI / 2 },
  ]),
];
export const SPOT_BY_ID: Record<string, Spot> = Object.fromEntries(SPOTS.map((s) => [s.id, s]));

export const TREES = [
  { x: -12.2, z: 4.0, s: 1.2 }, { x: 12.4, z: -5.8, s: 1.0 }, { x: -6.5, z: -12.0, s: 1.1 },
  { x: 6.2, z: -11.6, s: 0.9 }, { x: 2.6, z: 12.6, s: 1.1 }, { x: -1.8, z: 13.2, s: 0.85 },
  { x: 12.0, z: 7.6, s: 0.95 }, { x: -12.6, z: -6.0, s: 1.0 }, { x: -10.2, z: 10.0, s: 1.3 },
];

// Circles you cannot walk through.
export const OBSTACLES: { x: number; z: number; r: number }[] = [
  { x: 0, z: 0, r: 1.8 }, // fountain
  { x: CASTLE.x, z: CASTLE.z, r: 2.6 },
  { x: DRINK_SHOP.x + 0.2, z: DRINK_SHOP.z, r: 1.7 },
  { x: STAGE.x + 0.5, z: STAGE.z, r: 0.95 }, // drum kit
  { x: MEETING.x, z: MEETING.z, r: 1.15 },
  ...CAFE_TABLES.map((t) => ({ x: t.x, z: t.z, r: 0.45 })),
  ...NESTS.map((n) => ({ x: n.x, z: n.z, r: 0.9 })),
  ...CUSHIONS.map((c) => ({ x: c.x, z: c.z, r: 0.8 })),
  ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s })),
];

export function groundHeight(x: number, z: number): number {
  return Math.hypot(x - STAGE.x, z - STAGE.z) < STAGE.r ? STAGE.h : 0;
}

export function randomSpawn(): { x: number; z: number; ry: number } {
  const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 2.5;
  const x = Math.sin(a) * r, z = Math.cos(a) * r;
  return { x, z, ry: face(x, z, 0, 0) + Math.PI };
}
