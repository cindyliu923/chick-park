// World layout and game constants shared by the client and the server.
// Facing: a chick with rotation `ry` looks along (sin ry, 0, cos ry).

export const ISLAND_RADIUS = 104;
export const WALK_RADIUS = 101;
// ---- 小雞村: a small island of homes off the west coast, at the end of the old street, over a
// wooden bridge (more with the house plots, further down)
export const VILLAGE = {
  /** the islet: its centre, its sand's edge (R), where the grass gives way to sand (grass) */
  x: -163, z: 0, R: 30, grass: 25.5,
  /** the bridge, straight out west along z = 0 from the island's beach to the islet's */
  bx0: -98.5, bx1: -134.5, bw: 3.2, deck: 0.42,
  /** the village lane, from the bridge's foot to the green at the far end */
  lane: { x0: -133, x1: -180, w: 3.2 },
  green: { x: -184, z: 0, r: 4.5 },
};
export const ISLAND_CAPACITY = 40;
export const SPOT_REACH = 2.4; // how close you must be to use a spot

// A character is an animal (species) in one of three shapes (style).
export const SPECIES = ['chick', 'panda', 'bear', 'cat', 'dog', 'fox', 'penguin', 'squirrel', 'rabbit'] as const;
export type Species = (typeof SPECIES)[number];
export const SPECIES_LABEL: Record<Species, string> = { chick: '小雞', panda: '貓熊', bear: '熊熊', cat: '貓咪', dog: '狗狗', fox: '狐狸', penguin: '企鵝', squirrel: '松鼠', rabbit: '兔兔' };
export const STYLES = ['mochi', 'fluffy', 'egg'] as const;
export type Style = (typeof STYLES)[number];
export const STYLE_LABEL: Record<Style, string> = { mochi: '麻糬', fluffy: '毛球', egg: '蛋殼寶寶' };

const CHICK_COLORS = [['#ffe066', '小黃'], ['#fff3d6', '奶油白'], ['#ffc6d9', '草莓粉'], ['#c4e4ff', '天空藍'], ['#e2bf98', '可可']] as const;
/** Colour choices per animal: [hex, label]. The first one is the default. */
export const SPECIES_COLORS: Record<Species, readonly (readonly [string, string])[]> = {
  chick: CHICK_COLORS,
  panda: [['#ffffff', '經典'], ['#ffe3ea', '櫻花']],
  bear: [['#c98e5a', '棕熊'], ['#e8b878', '蜂蜜'], ['#f5f1ea', '北極熊'], ['#f3b9c6', '草莓熊']],
  cat: [['#f6b26b', '橘貓'], ['#c9ccd6', '灰貓'], ['#fff6ea', '白貓'], ['#5b5b66', '黑貓']],
  dog: [['#e9a15b', '柴犬'], ['#fff6ea', '白狗'], ['#a87a52', '巧克力'], ['#f2dcb3', '奶油']],
  fox: [['#f28b3c', '橘狐'], ['#fff6ea', '白狐'], ['#c9ccd6', '銀狐']],
  penguin: [['#34406a', '經典'], ['#6f9fd8', '小藍'], ['#e89bb8', '粉紅']],
  squirrel: [['#c97b4a', '紅松鼠'], ['#a8a8b0', '灰松鼠'], ['#e0a95a', '金花鼠']],
  rabbit: [['#fff6ea', '小白兔'], ['#d6d2cc', '灰兔'], ['#c9976a', '棕兔'], ['#ffd6e2', '粉紅兔']],
};
export const COLORS = CHICK_COLORS.map(([c]) => c);
export function colorFor(species: Species, color: string): string {
  const list = SPECIES_COLORS[species];
  return list.some(([c]) => c === color) ? color : list[0][0];
}
export function isSpecies(v: unknown): v is Species { return (SPECIES as readonly unknown[]).includes(v); }
export function isStyle(v: unknown): v is Style { return (STYLES as readonly unknown[]).includes(v); }
/** Earlier versions saved a single "look" (mochi / fluffy / egg / panda / bear / cat / dog). */
export function fromLegacyLook(look: unknown): { species: Species; style: Style } {
  if (isStyle(look)) return { species: 'chick', style: look };
  if (isSpecies(look)) return { species: look, style: 'mochi' };
  return { species: 'chick', style: 'mochi' };
}

export const ACCESSORIES = ['none', 'bow', 'hat', 'glasses', 'sunglasses', 'headphones'] as const;
export type Accessory = (typeof ACCESSORIES)[number];
export const ACC_LABEL: Record<Accessory, string> = {
  none: '不戴', bow: '蝴蝶結', hat: '草帽', glasses: '眼鏡', sunglasses: '墨鏡', headphones: '耳機',
};

export const ACTIVITIES = ['idle', 'drum', 'sleep', 'massage', 'sit', 'ride', 'drive', 'lie', 'play', 'fish'] as const;
export type Activity = (typeof ACTIVITIES)[number];

export const EMOTES = [
  { id: 'wave', label: '揮手' },
  { id: 'heart', label: '愛心' },
  { id: 'dance', label: '跳舞' },
  { id: 'kiss', label: '飛吻' },
  { id: 'jump', label: '跳跳' },
  { id: 'angry', label: '生氣' },
  { id: 'cheers', label: '乾杯' },
] as const;
export type EmoteId = (typeof EMOTES)[number]['id'] | 'sip' | 'bow';
/** the mini-games that report a score at the end of a round */
export const MINIGAMES = ['hoop', 'fish', 'boulder', 'beer', 'tea', 'banana', 'carousel'] as const;
export const EMOTE_IDS: readonly string[] = [...EMOTES.map((e) => e.id), 'sip', 'bow', 'shoot', 'swing', 'catch', 'trip', 'bump', 'ollie', 'swish', 'horn'];

// ---------------------------------------------------------------------------
// Things you can buy and hold. kind: drink/food get used up; keep stays with you.
// ---------------------------------------------------------------------------
export type ItemKind = 'drink' | 'food' | 'keep';
export const ITEMS: Record<string, { label: string; kind: ItemKind; color: string }> = {
  boba: { label: '珍珠奶茶', kind: 'drink', color: '#c99a6b' },
  mango: { label: '芒果冰沙', kind: 'drink', color: '#ffb347' },
  corn: { label: '玉米濃湯奶茶', kind: 'drink', color: '#f6d77a' },
  pudding: { label: '布丁蛋蛋鮮奶', kind: 'drink', color: '#fff4dc' },
  cloud: { label: '雲朵棉花糖可可', kind: 'drink', color: '#8a5a3b' },
  waffle: { label: '草莓鬆餅', kind: 'food', color: '#f2c14e' },
  chocowaffle: { label: '巧克力鬆餅', kind: 'food', color: '#8a5a3b' },
  chickcake: { label: '小雞蛋糕', kind: 'food', color: '#ffd447' },
  flan: { label: '焦糖布丁', kind: 'food', color: '#ffd166' },
  qqballs: { label: '地瓜球', kind: 'food', color: '#f2a541' },
  grilledcorn: { label: '烤玉米', kind: 'food', color: '#e9b44c' },
  tanghulu: { label: '糖葫蘆', kind: 'food', color: '#ff4d4d' },
  cottoncandy: { label: '棉花糖', kind: 'food', color: '#ffc6d9' },
  scallion: { label: '蔥抓餅', kind: 'food', color: '#f6d58e' },
  blacktea: { label: '珍珠紅茶', kind: 'drink', color: '#b5652b' },
  parcel: { label: '跑腿包裹', kind: 'keep', color: '#c89a62' }, // (an errand's parcel: handed over at the shop door, never sold)
  balloon: { label: '氣球', kind: 'keep', color: '#ff7aa8' },
  pinwheel: { label: '彩色風車', kind: 'keep', color: '#5bb8f0' },
  plushchick: { label: '小雞娃娃', kind: 'keep', color: '#ffd447' },
  plushbear: { label: '大熊娃娃', kind: 'keep', color: '#b07a4a' },
  goldfish: { label: '金魚', kind: 'keep', color: '#ff9f1c' },
  icecream: { label: '霜淇淋', kind: 'food', color: '#fff6e6' },
  onigiri: { label: '三角飯糰', kind: 'food', color: '#ffffff' },
  toast: { label: '果醬吐司', kind: 'food', color: '#f6d58e' },
  soymilk: { label: '豆漿', kind: 'drink', color: '#fff4dc' },
  pineapplebun: { label: '菠蘿麵包', kind: 'food', color: '#f2c14e' },
  bouquet: { label: '小花束', kind: 'keep', color: '#ff8fb1' },
  sandwich: { label: '雞蛋三明治', kind: 'food', color: '#ffe08a' },
  bunnyapple: { label: '兔子蘋果', kind: 'food', color: '#ff5a4f' },
  lemonade: { label: '蜂蜜檸檬水', kind: 'drink', color: '#fff27a' },
  racket: { label: '羽毛球拍', kind: 'keep', color: '#5b8def' },
  book: { label: '繪本', kind: 'keep', color: '#e8473f' },
  canmilktea: { label: '罐裝奶茶', kind: 'drink', color: '#c99a6b' },
  coffee: { label: '拿鐵咖啡', kind: 'drink', color: '#a8784a' },
  sportsdrink: { label: '運動飲料', kind: 'drink', color: '#5bb8f0' },
  water: { label: '礦泉水', kind: 'drink', color: '#dff3ff' },
  juicebox: { label: '鋁箔包蘋果汁', kind: 'drink', color: '#ff6b6b' },
  chips: { label: '洋芋片', kind: 'food', color: '#ffd447' },
  cookies: { label: '小熊餅乾', kind: 'food', color: '#e0a95a' },
  paddle: { label: '桌球拍', kind: 'keep', color: '#e8473f' },
  greentea: { label: '瓶裝綠茶', kind: 'drink', color: '#b8d98a' },
  danbing: { label: '起司蛋餅', kind: 'food', color: '#f2d08f' },
  turnipcake: { label: '蘿蔔糕', kind: 'food', color: '#f1e6c8' },
  ironnoodle: { label: '黑胡椒鐵板麵', kind: 'food', color: '#7a4a2a' },
  porkburger: { label: '豬排漢堡', kind: 'food', color: '#c98443' },
  purplerice: { label: '紫米飯糰', kind: 'food', color: '#7a3f78' },
  ricemilk: { label: '米漿', kind: 'drink', color: '#e6cfa6' },
  bigmilktea: { label: '大冰奶', kind: 'drink', color: '#d9b38a' },
  milk: { label: '鮮奶', kind: 'drink', color: '#ffffff' },
  cupnoodle: { label: '泡麵', kind: 'food', color: '#e8473f' },
  teaegg: { label: '茶葉蛋', kind: 'food', color: '#8a5a3a' },
  beer: { label: '生啤酒', kind: 'drink', color: '#f2b632' },
  cocktail: { label: '水果調酒', kind: 'drink', color: '#ff8a5c' },
  plumwine: { label: '梅酒', kind: 'drink', color: '#e8b04a' },
  nabeer: { label: '無酒精啤酒', kind: 'drink', color: '#f6d36b' },
  edamame: { label: '鹽烤毛豆', kind: 'food', color: '#7fbf4a' },
  oolong: { label: '熱烏龍茶', kind: 'drink', color: '#c9883a' },
  seeds: { label: '一盤瓜子', kind: 'food', color: '#3a3a40' },
  paper: { label: '小雞財經報', kind: 'keep', color: '#efe9dc' },
};
/** drinks with alcohol in them (the game's own: a rosy face and a little sway, nothing more) */
export const ALCOHOL: readonly string[] = ['beer', 'cocktail', 'plumwine'];
export const ITEM_IDS: readonly string[] = Object.keys(ITEMS);
/** kept for older code paths: the drink shop menu */
export const DRINKS = ['boba', 'mango', 'corn', 'pudding', 'cloud'].map((id) => ({ id, ...ITEMS[id] }));

export const QUICK_PHRASES = [
  '哈囉！', '你好可愛 💛', '一起喝飲料嗎？', '來打鼓！', '好睏喔 😴', '謝謝你！', '跟我來！', '掰掰～', '一起野餐嗎？🧺',
];

export const REPORT_REASONS = ['不雅言語', '騷擾別人', '洗頻', '其他'];

export type SpotKind = 'drum' | 'sleep' | 'massage' | 'sit' | 'shop' | 'ride' | 'drive' | 'play' | 'fish';
/** A place you can use. Rides have several seats: the server hands out `${id}-${n}`. */
export interface Spot { id: string; kind: SpotKind; x: number; z: number; ry: number; seats?: number; pool?: string; /** boarding only when a seat is this close (boats, the tram) */ near?: number; wait?: string }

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
/** Beach volleyball on the south shore. The court runs along x; the net is at x = VOLLEY.x. */
export const VOLLEY = { x: 0, z: 91, half: 7, w: 3.6, net: 2.4, toWin: 11 };
/** Outdoor cinema in the south-west: the screen stands at the far (south) end, seats face it. */
export const CINEMA = { x: -34, z: 47, screenZ: 56, w: 13, h: 7.3 };
/** the projector stands off to one side so it never blocks anyone's view */
export const PROJECTOR = { x: CINEMA.x + 3.9, z: CINEMA.z - 6.4 };
/** beanbag seats: 3 rows of 5, the back rows a little wider */
export const CINEMA_SEATS = [0, 1, 2].flatMap((row) =>
  [-2, -1, 0, 1, 2].map((c) => ({ x: CINEMA.x + c * (2.1 + row * 0.25), z: CINEMA.z - row * 2.4 + 1.5, row })),
);
export const STAGE = { x: -27, z: 0, r: 5.4, h: 0.18 };
/** the band: where each player stands on the stage (relative to its centre); everyone faces the audience (+x) */
export const BAND = [
  { id: 'drum', label: '打鼓', x: -2.2, z: 0 },
  { id: 'keys', label: '彈鍵盤', x: -1.2, z: -2.6 },
  { id: 'bass', label: '彈貝斯', x: -1.2, z: 2.6 },
  { id: 'guitar', label: '彈吉他', x: 0.9, z: -1.8 },
  { id: 'sax', label: '吹薩克斯風', x: 0.9, z: 1.8 },
  { id: 'mic', label: '唱歌', x: 2.2, z: 0 },
] as const;
export type BandPart = (typeof BAND)[number]['id'];
export const DRINK_SHOP = { x: 27, z: -1.5 };
export const WAFFLE_STAND = { x: 27, z: 11 };
/** Meeting spots, each with a table, six seats and its own whiteboard. The first is the original nest. */
export const MEETINGS = [
  { id: 'm0', name: '鳥巢會議室', x: -13, z: -13, theme: 'nest', floor: '#d8b07a' },
  { id: 'm1', name: '海景會議室', x: 62, z: 70, theme: 'beach', floor: '#e9cfa4' },
  { id: 'm2', name: '森林會議室', x: -78, z: -45, theme: 'forest', floor: '#9fcf86' },
  { id: 'm3', name: '花園會議室', x: 18, z: -52, theme: 'garden', floor: '#ffe3ea' },
] as const;
export type Meeting = (typeof MEETINGS)[number];
export const MEETING = MEETINGS[0];
export const WHEEL = { x: 25, z: -25, r: 7.5, h: 11, period: 70 };
export const CAROUSEL = { x: -25, z: -25, r: 5.2, period: 24 };
export const CAFE_TABLES = [{ x: 21.5, z: 4.0 }, { x: 24.5, z: 6.8 }, { x: 21.5, z: 8.5 }];
export const NESTS = [{ x: -24, z: 19 }, { x: -20.5, z: 22.5 }, { x: -18, z: 18 }, { x: -22.5, z: 15.5 }];
export const CUSHIONS = [{ x: 20, z: 20 }, { x: 23.5, z: 18.5 }, { x: 22.5, z: 22.5 }];
// on the outer shore, past the tram line
export const LOUNGERS = [{ x: 22.7, z: 95.3 }, { x: 34.1, z: 91.8 }, { x: 45, z: 87 }, { x: 55, z: 80.9 }];

// 啾啾小電車: a little train looping the island on a ring of track.
// It stops 8 s at each of four stations, then glides to the next.
export const TRAM = { r: 78.6, period: 120, dwell: 8, cars: 3, seatsPerCar: 3, gap: 0.068 };
export const TRAM_STATIONS = [
  { id: 'tramS', name: '海灘站', a: 0 }, { id: 'tramE', name: '夜市站', a: Math.PI / 2 },
  { id: 'tramN', name: '城堡站', a: Math.PI }, { id: 'tramW', name: '老街站', a: Math.PI * 1.5 },
].map((s) => ({ ...s, x: Math.sin(s.a) * (TRAM.r - 2.6), z: Math.cos(s.a) * (TRAM.r - 2.6) }));
/** angle of the tram's front car along the loop at time t */
export function tramAngle(t: number) {
  const seg = TRAM.period / 4, u = ((t % TRAM.period) + TRAM.period) % TRAM.period;
  const k = Math.floor(u / seg), v = u - k * seg;
  const f = v < TRAM.dwell ? 0 : (v - TRAM.dwell) / (seg - TRAM.dwell);
  const ease = f * f * (3 - 2 * f);
  return TRAM_STATIONS[k].a + (Math.PI / 2) * ease + TRAM.gap; // the middle car lines up with the platform
}
/** When does the tram next stop at station k (index in TRAM_STATIONS)? Returns the arrival time in
 *  seconds on the shared clock; if it is standing there now, the arrival that is in progress. */
export function tramNext(k: number, t: number) {
  const seg = TRAM.period / 4;
  let a = Math.floor(t / TRAM.period) * TRAM.period + k * seg;
  while (a + TRAM.dwell < t) a += TRAM.period;
  return a;
}
/** position and heading of a point `back` cars behind the front car, `along` units along the car */
export function tramPoint(t: number, back: number, along = 0) {
  const a = tramAngle(t) - back * TRAM.gap + along / TRAM.r;
  return { x: Math.sin(a) * TRAM.r, z: Math.cos(a) * TRAM.r, ry: Math.atan2(Math.cos(a), -Math.sin(a)) };
}

// 啾啾夜市: a lantern-lit street running east from the food street
export const NIGHT_MARKET = { x0: 41, x1: 74, z: 0, w: 7 };
const NM_STALLS = [
  { id: 'nm-qq', name: '地瓜球', color: '#f2a541', game: false },
  { id: 'nm-corn', name: '烤玉米', color: '#e9b44c', game: false },
  { id: 'nm-tang', name: '糖葫蘆', color: '#ff4d4d', game: false },
  { id: 'nm-cotton', name: '棉花糖', color: '#ff9bb8', game: false },
  { id: 'nm-scallion', name: '蔥抓餅', color: '#7fcf6a', game: false },
  { id: 'nm-tea', name: '珍珠紅茶', color: '#b5652b', game: false },
  { id: 'nm-balloon', name: '射氣球', color: '#7ec8ff', game: true },
  { id: 'nm-fish', name: '撈金魚', color: '#5b8def', game: true },
];
/** stalls alternate sides of the street and face it (ry) */
export const STALLS = NM_STALLS.map((s, i) => ({
  ...s, x: 45 + Math.floor(i / 2) * 7.5, z: (i % 2 ? 1 : -1) * (NIGHT_MARKET.w / 2 + 1.6), ry: i % 2 ? Math.PI : 0,
}));

// 啾啾老街: a Taiwanese street with arcaded shophouses, west of the music area
export const TOWN = { x0: -37, x1: -80, z: 0, road: 7, crossX: -58, crossZ: 30, front: 6, arcade: 2.2 };
/** shophouse centres along the main road (both sides) and along the cross street (both sides) */
export const TOWN_ROW = [-42.5, -47.5, -52.5, -63.5, -68.5, -73.5];
export const TOWN_CROSS_ROW = [16.5, 21.5, 26.5];
/**
 * Shops you can go into. Their insides are roomy rooms built far off the island (like the
 * castle hall): the door on the street takes you in, the door inside brings you back.
 */
export const SHOP_ROOMS = [
  { id: 'store', name: '啾啾便利商店', x: -60, z: -240, w: 18, d: 14 },
  { id: 'breakfast', name: '啾早餐', x: -30, z: -240, w: 14, d: 11 },
  { id: 'bakery', name: '雞仔麵包店', x: 0, z: -240, w: 14, d: 11 },
  { id: 'florist', name: '小花花店', x: 30, z: -240, w: 14, d: 11 },
  { id: 'broker', name: '小雞證券', x: 64, z: -240, w: 22, d: 18 },
  { id: 'household', name: '小雞戶政事務所', x: 100, z: -240, w: 18, d: 14 },
  { id: 'furniture', name: '小雞家具行', x: 140, z: -240, w: 20, d: 16 },
];
/** 小雞證券's hall (see SPOTS): the terminals' z along the right wall, the chairs' (x, z) facing the board */
/** the hall's round trading desk in the middle (room frame), and the angles round it (from +z, the
 *  way out) where its terminals face outward; staff come in through the gap at the back */
export const BROKER_DESK = { x: 0, z: 0, r: 2.9 };
export const BROKER_TERMINALS = [35, 80, 125, -35, -80, -125].map((d) => (d * Math.PI) / 180);
/** the teller windows down the hall's sides: which wall (-1 left, 1 right), z, the sign, the clerk */
export const BROKER_WINDOWS: [number, number, string, string][] = [[-1, -5.6, '開戶櫃檯', '開戶專員'], [-1, -2.4, '股票買賣', '交易櫃員'], [1, -5.6, '股票買賣', '交易櫃員'], [1, -2.4, '小雞理財', '理財專員']];
/** the seats in the lounge (two benches facing over a coffee table) and on the bench by the way out: x, z, facing */
export const BROKER_CHAIRS: [number, number, number][] = [
  [-10.0, 4.2, Math.PI / 2], [-10.0, 5.8, Math.PI / 2], [-7.1, 4.2, -Math.PI / 2], [-7.1, 5.8, -Math.PI / 2], [6.2, 8.05, Math.PI], [7.8, 8.05, Math.PI],
];
export const brokerRoom = () => SHOP_ROOMS.find((r) => r.id === 'broker')!;
/** 小雞證券交易所: its own building on the lawn beside the main road south of the gate, its door facing
 *  the road (west). The hall inside is the broker room above. */
export const EXCH = { x: 14, z: 56, w: 16, d: 9, h: 10.5 };
export const EXCH_RY = -Math.PI / 2;
export const EXCH_DOOR = { x: EXCH.x - EXCH.d / 2 - 1.4, z: EXCH.z };
/** `side` -1 is the north row; `street` is the shop's lot along the road; x/z/ry is where you order, at the counter inside */
export const TOWN_SHOPS = [
  { id: 'store', side: -1, street: -45 }, { id: 'breakfast', side: 1, street: -47.5 },
  { id: 'bakery', side: -1, street: -63.5 }, { id: 'florist', side: 1, street: -68.5 },
  { id: 'household', side: 1, street: -52.5 },
  { id: 'furniture', side: -1, street: -73.5 }, // (the last on the street, on the way to 小雞村's bridge)
].map((t) => {
  const r = SHOP_ROOMS.find((s) => s.id === t.id)!;
  return { ...t, x: r.x, z: r.z - r.d / 2 + 4.2, ry: Math.PI };
});
/** the shop door in the arcade, and where you come back out onto the street */
export const shopDoor = (t: (typeof TOWN_SHOPS)[number]) => ({ x: t.street, z: t.side * (TOWN.front + TOWN.arcade - 0.6) });
export const shopStreet = (t: (typeof TOWN_SHOPS)[number]) => ({ x: t.street, z: t.side * (TOWN.front + 0.6), ry: t.side < 0 ? 0 : Math.PI });
/** inside: where you arrive, and the way out */
export const shopEntry = (r: (typeof SHOP_ROOMS)[number]) => ({ x: r.x, z: r.z + r.d / 2 - 4.6, ry: Math.PI });
export const shopExit = (r: (typeof SHOP_ROOMS)[number]) => ({ x: r.x, z: r.z + r.d / 2 - 0.9 });
/** asphalt roads in the town: [ax, az, bx, bz, width] */
export const ROADS: [number, number, number, number, number][] = [
  [TOWN.x0, 0, TOWN.x1, 0, TOWN.road],
  [TOWN.crossX, -TOWN.crossZ, TOWN.crossX, TOWN.crossZ, 6],
];

// 啾啾神社: north-west, reached through a tunnel of torii gates
export const SHRINE = { x: -30, z: -55 };
/** where you pray (in front of the hall) and where you draw a fortune */
export const SHRINE_PRAY = { x: SHRINE.x, z: SHRINE.z + 2.4 };
export const SHRINE_OMIKUJI = { x: SHRINE.x - 6, z: SHRINE.z + 4 };

// The castle's great hall is its own room, built out over the sea north of the
// island; the castle door and the hall door move you between them.
export const HALL = { x: 0, z: -175, w: 20, d: 28 };
export const CASTLE_DOOR = { x: CASTLE.x, z: CASTLE.z + 6.4 };
export const HALL_DOOR = { x: HALL.x, z: HALL.z + HALL.d / 2 - 2 };
/** the throne's dais (a raised platform with a lower step in front) and the top of its seat, where a
 *  sitting chick rests (a seat 0.48 above where its feet would stand) */
export const THRONE_DAIS = { x0: HALL.x - 2.5, x1: HALL.x + 2.5, z0: HALL.z - HALL.d / 2 + 1.3, z1: HALL.z - HALL.d / 2 + 4.5, h: 0.3, stepW: 5.4, stepD: 0.5 };
export const THRONE_SEAT = THRONE_DAIS.h + 0.48;
export function inHall(x: number, z: number, pad = 0) {
  return Math.abs(x - HALL.x) <= HALL.w / 2 + pad && Math.abs(z - HALL.z) <= HALL.d / 2 + pad;
}

// 小雞運動中心: a three-storey building on the north-east shore. Its floors are rooms
// built far off the island (like the castle hall); a lift takes you between them.
export const GYM = { x: 63, z: -63, w: 15, d: 11, h: 17 };
export const GYM_RY = Math.atan2(-GYM.x, -GYM.z); // the front faces the middle of the island
export const GYM_DOOR = { x: GYM.x + Math.sin(GYM_RY) * (GYM.d / 2 + 1.3), z: GYM.z + Math.cos(GYM_RY) * (GYM.d / 2 + 1.3) };
export interface Room { id: string; name: string; x: number; z: number; w: number; d: number }
export const GYM_FLOORS: Room[] = [
  { id: 'gym0', name: '1F 櫃台大廳', x: 140, z: 175, w: 20, d: 16 },
  { id: 'gym1', name: '2F 羽毛球館', x: 0, z: 175, w: 26, d: 20 },
  { id: 'gym2', name: '3F 桌球室', x: 70, z: 175, w: 26, d: 20 },
  { id: 'gym3', name: '4F 籃球場', x: -75, z: 175, w: 32, d: 20 },
  { id: 'gym4', name: '5F 游泳池', x: 210, z: 175, w: 32, d: 24 },
  { id: 'gym5', name: '6F 抱石館', x: -150, z: 175, w: 26, d: 20 },
];
/** 6F boxing gym: a raised ring (you spar in it from either corner) and heavy bags along the right wall */
/** 6F 抱石館: four wall panels along the back of the floor, side by side (angle: + leans out over
 *  you, - leans back), each with its foot `baseZ`; crash mats cover the floor in front of them */
export const BOULDER = {
  h: 4.4, width: 4.6, baseZ: 175 - 10 + 1.0,
  walls: [{ x: -150 - 6.9, angle: 0 }, { x: -150 - 2.3, angle: -0.2 }, { x: -150 + 2.3, angle: 0.32 }, { x: -150 + 6.9, angle: 0.55 }],
  mats: { x0: -150 - 9.3, x1: -150 + 9.3, z0: 175 - 10 + 1.1, z1: 175 - 10 + 5.6, h: 0.35 },
};
/** 5F: the pool basin (you need swimwear to get in) */
export const POOL = { x: 210, z: 175 + 1.5, w: 22, d: 11 };
export const inPool = (x: number, z: number, pad = 0) => Math.abs(x - POOL.x) < POOL.w / 2 + pad && Math.abs(z - POOL.z) < POOL.d / 2 + pad;
/** swimwear: a swimsuit, a swim cap and goggles (Taiwanese pools ask for a cap); you pick it at
 *  the pool's swim shop or the beach dive shop. (The ids are kept from when these were rings.) */
export const SWIMWEAR = [
  { id: 'ring-pink', label: '粉紅泳衣', color: '#ff8fb1', stripe: '#ffffff' },
  { id: 'ring-blue', label: '藍色泳衣', color: '#3b6fd8', stripe: '#ffffff' },
  { id: 'ring-duck', label: '小鴨泳衣', color: '#ffd447', stripe: '#ff8a3c' },
  { id: 'ring-melon', label: '西瓜泳衣', color: '#5bd18b', stripe: '#e8473f' },
];
export const isSwimwear = (w: unknown): w is string => typeof w === 'string' && SWIMWEAR.some((s) => s.id === w);
export const gymFloor = (id: string) => GYM_FLOORS.find((f) => f.id === id)!;
/** where you borrow rackets: the front desk on 1F, and a coach beside each court */
export const GYM_LENDERS = [
  { id: 'gymdesk', floor: 'gym0', x: 0, z: -8 + 3.5, keeper: { x: 0, z: -8 + 1.4 } }, // the bear stands well behind the desk
  { id: 'coachfox', floor: 'gym1', x: 9.5, z: 7.2, keeper: { x: 9.5, z: 5.7 } },
  { id: 'coachpanda', floor: 'gym2', x: 10.5, z: 6.6, keeper: { x: 10.5, z: 5.4 } },
].map((l) => { const f = gymFloor(l.floor); return { ...l, x: f.x + l.x, z: f.z + l.z + 1.6, keeper: { x: f.x + l.keeper.x, z: f.z + l.keeper.z } }; });
// 小雞開發者大會: a conference building north of the castle, across the tram line. Inside is a
// big hall (built off the island) with a stage, a shared slide screen, seats and booths.
export const CONF = { x: 0, z: -93, w: 18, d: 10, h: 9 };
export const CONF_DOOR = { x: CONF.x, z: CONF.z + CONF.d / 2 + 1.3 };
// 啾啾圖書館: a cosy library on the grass south-east of the castle; inside is a big reading room off the island.
export const LIB = { x: 34, z: -58, w: 14, d: 10, h: 7.5 };
/** the library faces the castle */
export const LIB_RY = Math.atan2(-LIB.x, -LIB.z);
export const LIB_DOOR = { x: LIB.x + Math.sin(LIB_RY) * (LIB.d / 2 + 1.3), z: LIB.z + Math.cos(LIB_RY) * (LIB.d / 2 + 1.3) };
export const LIB_HALL: Room = { id: 'lib', name: '啾啾圖書館', x: 80, z: 260, w: 28, d: 22 };
export const libEntry = { x: LIB_HALL.x, z: LIB_HALL.z + LIB_HALL.d / 2 - 4, ry: Math.PI };
export const libExit = { x: LIB_HALL.x, z: LIB_HALL.z + LIB_HALL.d / 2 - 0.9 };
/** reading tables (four seats each) and the librarian's desk */
export const LIB_TABLES = [-8, 0, 8].map((dx) => ({ x: LIB_HALL.x + dx, z: LIB_HALL.z - 1 }));
export const LIB_SEATS = LIB_TABLES.flatMap((t) => [[-0.9, -1.1, 0], [0.9, -1.1, 0], [-0.9, 1.1, Math.PI], [0.9, 1.1, Math.PI]].map(([dx, dz, ry]) => ({ x: t.x + dx, z: t.z + dz, ry })));
/** bean bags in the picture-book corner */
export const LIB_BEANBAGS = [0, 1, 2, 3].map((k) => ({ x: LIB_HALL.x - LIB_HALL.w / 2 + 3 + (k % 2) * 2.6, z: LIB_HALL.z + 3 + Math.floor(k / 2) * 2.6, ry: Math.PI / 2 }));
export const LIB_DESK = { x: LIB_HALL.x + LIB_HALL.w / 2 - 4.5, z: LIB_HALL.z + LIB_HALL.d / 2 - 5 };

export const CONF_HALL: Room = { id: 'conf', name: '開發者大會主會場', x: 0, z: 260, w: 30, d: 24 };
/** in the hall: where you arrive (facing the stage), the way out, the podium and the slide screen */
export const confEntry = { x: CONF_HALL.x, z: CONF_HALL.z + CONF_HALL.d / 2 - 4, ry: Math.PI };
export const confExit = { x: CONF_HALL.x, z: CONF_HALL.z + CONF_HALL.d / 2 - 0.9 };
export const CONF_PODIUM = { x: CONF_HALL.x - 3.5, z: CONF_HALL.z - CONF_HALL.d / 2 + 4.2 };
export const CONF_SCREEN = { x: CONF_HALL.x, z: CONF_HALL.z - CONF_HALL.d / 2 + 0.35 };
/** the stage across the back of the hall: raised, with three-step treads up at each front corner */
export const CONF_STAGE = { x0: CONF_HALL.x - 13, x1: CONF_HALL.x + 13, z0: CONF_HALL.z - CONF_HALL.d / 2, z1: CONF_HALL.z - CONF_HALL.d / 2 + 5.6, h: 0.45, steps: [CONF_HALL.x - 6.6, CONF_HALL.x + 6.6], stepW: 1.6, stepD: 1.05 };
/** audience seats: four rows of six facing the stage */
export const CONF_SEATS = [0, 1, 2, 3].flatMap((row) => [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((c) => ({ x: CONF_HALL.x + c * 2.4, z: CONF_HALL.z - 3.2 + row * 2.3 })));
// 啾啾釣魚碼頭: a wooden pier on the south-west shore, reaching out over the sea.
// It's walkable even though it sticks out past the island's edge.
const DOCK_A = (228 / 180) * Math.PI;
export const DOCK = { r0: 95, len: 21, w: 3.6, dir: { x: Math.sin(DOCK_A), z: Math.cos(DOCK_A) }, side: { x: Math.cos(DOCK_A), z: -Math.sin(DOCK_A) } };
/** a point `t` along the pier (0 = where it starts on the sand) and `l` across it */
export const dockAt = (t: number, l = 0) => ({ x: DOCK.dir.x * (DOCK.r0 + t) + DOCK.side.x * l, z: DOCK.dir.z * (DOCK.r0 + t) + DOCK.side.z * l });
export function onDock(x: number, z: number, pad = 0) {
  const bx = DOCK.dir.x * DOCK.r0, bz = DOCK.dir.z * DOCK.r0;
  const t = (x - bx) * DOCK.dir.x + (z - bz) * DOCK.dir.z, l = (x - bx) * DOCK.side.x + (z - bz) * DOCK.side.z;
  return t >= -1 && t <= DOCK.len + pad && Math.abs(l) <= DOCK.w / 2 + pad;
}
/** fishing spots: four along each side of the pier, sitting on the edge facing the water */
export const FISH_SPOTS = [11, 13.5, 16, 18.5].flatMap((t, i) => [-1, 1].map((s, k) => {
  const p = dockAt(t, s * (DOCK.w / 2 - 0.5));
  return { id: `fish${i * 2 + k}`, ...p, ry: Math.atan2(DOCK.side.x * s, DOCK.side.z * s) };
}));

// 水上樂園 on the east shore: a banana boat towed by a speedboat, and swan boats paddling in a loop.
// Both are rides on the shared clock: where every seat is at any moment is pure math.
const WF_A = (80 / 180) * Math.PI;
const wfOut = { x: Math.sin(WF_A), z: Math.cos(WF_A) }, wfSide = { x: Math.cos(WF_A), z: -Math.sin(WF_A) };
/** a point on the water-fun shore: `r` from the island centre, `l` along the shore */
export const wfAt = (r: number, l = 0) => ({ x: wfOut.x * r + wfSide.x * l, z: wfOut.z * r + wfSide.z * l });

/** The sand under the sea. Past the island's edge the beach shelves gently down into the water,
 *  so waves run up it and slide back. By the pier and the water-fun jetties it drops away at
 *  once, so boats there float in real water. The shoreline wanders a little, like a real one. */
export function shelfY(x: number, z: number) {
  // 小雞村's islet: its beach shelving down into the sea all round
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  if (dv < VILLAGE.R + 22) return Math.max(mainShelf(x, z), dv <= VILLAGE.R - 1.5 ? 0 : Math.max(-3, -(dv - (VILLAGE.R - 1.5)) * 0.17));
  return mainShelf(x, z);
}
function mainShelf(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r <= ISLAND_RADIUS) return 0;
  const a = Math.atan2(x, z);
  const near = (c: number, w: number) => {
    const d = Math.abs(((a - c) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    return Math.max(0, Math.min(1, (w + 0.08 - d) / 0.08));
  };
  const steep = Math.max(near(WF_A, 0.2), near(DOCK_A, 0.1));
  const d = Math.max(0, r - ISLAND_RADIUS + (Math.sin(a * 5) * 0.5 + Math.sin(a * 13 + 1) * 0.25) * (1 - steep));
  return Math.max(-3, -d * (0.13 + steep * 0.9));
}
/** the sea's resting level (the waves rise and fall around it) */
export const SEA_Y = -0.45;
/** in swimwear you may walk on into the sea and swim, out to this far from the island's centre */
export const SWIM_R = 126;
/** somewhere in the open sea you can swim (not the swans' roped-off water, not past SWIM_R) */
export function swimmable(x: number, z: number) {
  const r = Math.hypot(x, z);
  return r > ISLAND_RADIUS - 6 && r <= SWIM_R && !inSwanLake(x, z, 0.5);
}
export const WATERFUN = { a: WF_A, out: wfOut, side: wfSide, center: wfAt(94) };
/** the beach slide on the water-fun shore: a tower at (r, l) whose deck (half-width `deck`) you
 *  reach by stairs running `run` along the shore toward +l; you slide from the deck's sea edge and
 *  swim back in to `land` */
export const SEA_SLIDE = (() => {
  const r = 96.3, l = 20.5, top = 3.3, run = 4.6, deck = 1.5, stairW = 0.8;
  return { r, l, top, run, deck, stairW, tower: wfAt(r, l), foot: wfAt(r, l + deck + run + 0.6), launch: wfAt(r + deck - 0.75, l), land: wfAt(98.3, l - 1.5) };
})();
/** a point in the slide tower's frame: lx along the shore (stairs at +lx), lz out to sea */
export const slideLocal = (x: number, z: number) => ({ lx: x * wfSide.x + z * wfSide.z - SEA_SLIDE.l, lz: x * wfOut.x + z * wfOut.z - SEA_SLIDE.r });
/** the banana boat waits at its jetty, then loops out to sea and back */
/** the banana jetty, in the shore frame (like the swan jetty): long enough that the banana, moored
 *  alongside its end, floats in deep water instead of lying on the beach */
export const BANANA_JETTY = { l: -6, r0: 99, r1: 113, hw: 1.2 };
export const BANANA = { jetty: wfAt(111.5, -8.1), dwell: 9, loop: 34, seats: 5 };
export const BANANA_BOARD = wfAt(99.5, -6);
/** Swan pedal boats you steer yourself, tied up along the second jetty. You pedal about inside a
 *  roped-off stretch of sea (buoys on three sides, the beach on the fourth) and bring the boat
 *  back to the jetty to get off; then it's tied up at its berth again. Two to a boat. */
export const SWAN_BOARD = wfAt(99.5, 7);
/** the swan jetty, in the shore frame: r out from the island centre, l along the shore */
export const SWAN_JETTY = { l: 7, r0: 99, r1: 114, hw: 1.2 };
/** the stretch of sea the swans may go: r0..r1 out, l0..l1 along the shore */
export const SWAN_LAKE = { r0: 104.6, r1: 136, l0: -0.5, l1: 30 };
/** the swans are built roomy enough for two chicks side by side on the bench */
export const SWAN_SCALE = 1.55;
/** how wide a swan is, for bumping (the boat seen from above, as a circle) */
export const SWAN_R = 1.15 * SWAN_SCALE;
const swanBerth = (r: number, l: number) => ({ ...wfAt(r, l), ry: WF_A });
/** where each swan is tied up: two along one side of the jetty, one along the other, bows out */
export const SWAN_BERTHS = [swanBerth(106.7, 9.85), swanBerth(106.7, 4.15), swanBerth(111.6, 9.85)];
export const SWAN = { boats: SWAN_BERTHS.length };
/** the shore frame: r out from the island centre, l along the shore */
export const shoreLocal = (x: number, z: number) => ({ r: x * wfOut.x + z * wfOut.z, l: x * wfSide.x + z * wfSide.z });
/** out on the swans' stretch of sea (pad > 0 lets you a little past the ropes) */
export function inSwanLake(x: number, z: number, pad = 0) {
  const { r, l } = shoreLocal(x, z), L = SWAN_LAKE;
  return r >= L.r0 - pad && r <= L.r1 + pad && l >= L.l0 - pad && l <= L.l1 + pad;
}
/** on the swan jetty's planks */
export function onSwanJetty(x: number, z: number, pad = 0) { return onJettyOf(SWAN_JETTY, x, z, pad); }
function onJettyOf(J: { l: number; r0: number; r1: number; hw: number }, x: number, z: number, pad: number) {
  const { r, l } = shoreLocal(x, z);
  return Math.abs(l - J.l) <= J.hw + pad && r >= J.r0 - pad && r <= J.r1 - 0.5 + pad;
}
/** on either water-fun jetty (the banana's or the swans'), and which */
export const jettyAt = (x: number, z: number, pad = 0) => [SWAN_JETTY, BANANA_JETTY].find((J) => onJettyOf(J, x, z, pad)) ?? null;
export const onJetty = (x: number, z: number, pad = 0) => !!jettyAt(x, z, pad);
/** the boat spots: steer (`swan0`), or sit beside whoever steers (`swan0p`) */
export const swanSpot = (id: string | null | undefined) => {
  const m = /^swan(\d)(p?)$/.exec(id ?? '');
  return m && Number(m[1]) < SWAN_BERTHS.length ? { k: Number(m[1]), passenger: m[2] === 'p' } : null;
};
/** a seat in a swan, from the boat's pose: the bench is a little behind the middle, two side by side */
export function swanSeat(p: { x: number; z: number; ry: number }, passenger: boolean) {
  const s = (passenger ? 0.4 : -0.4) * SWAN_SCALE, b = 0.4 * SWAN_SCALE;
  return { x: p.x + Math.cos(p.ry) * s - Math.sin(p.ry) * b, z: p.z - Math.sin(p.ry) * s - Math.cos(p.ry) * b };
}
/** the banana boat's run, in (out to sea, along the shore): it waits moored alongside its jetty,
 *  nose out to sea, heads out, loops round on the side away from the swans, comes back in, turns
 *  close to the beach and noses back up into its berth */
const BANANA_PATH = (() => {
  const pts: [number, number][] = [[111.5, -8.1], [117, -8.4], [123, -9.6], [127, -13], [126, -17.5], [120, -19], [116, -17], [114, -13.8], [112.6, -11], [112, -9.2], [111.7, -8.4], [111.5, -8.1]];
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const N = 40, dense: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < N; k++) { const t = k / N; dense.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)]); }
  }
  dense.push(pts[pts.length - 1]);
  const len = [0]; for (let i = 1; i < dense.length; i++) len.push(len[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  return { dense, len, total: len[len.length - 1] };
})();
const ease = (s: number) => s - Math.sin(2 * Math.PI * s) / (2 * Math.PI) * 0.85;
/** the banana boat's nose and heading at time t */
export function bananaPose(t: number) {
  const P = BANANA.dwell + BANANA.loop, u = ((t % P) + P) % P;
  const s = u < BANANA.dwell ? 0 : ease((u - BANANA.dwell) / BANANA.loop);
  const { dense, len, total } = BANANA_PATH, want = s * total;
  let lo = 0, hi = len.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (len[m] <= want) lo = m; else hi = m; }
  const f = len[hi] > len[lo] ? (want - len[lo]) / (len[hi] - len[lo]) : 0;
  const r = dense[lo][0] + (dense[hi][0] - dense[lo][0]) * f, l = dense[lo][1] + (dense[hi][1] - dense[lo][1]) * f;
  const a = dense[Math.max(0, Math.min(lo, dense.length - 2))], b = dense[Math.max(1, Math.min(lo + 1, dense.length - 1))];
  const dr = b[0] - a[0], dl = b[1] - a[1], p = wfAt(r, l);
  const dx = wfOut.x * dr + wfSide.x * dl, dz = wfOut.z * dr + wfSide.z * dl;
  return { x: p.x, z: p.z, ry: Math.atan2(dx, dz), moving: u >= BANANA.dwell };
}
/** the water slide in the 5F pool: walk up the stairs along the back of the pool onto the tower's
 *  deck, sit in the chute's mouth, round one turn and splash into the water. The deck is
 *  x0..x1 × z0..z1 at `top`; the stairs rise eastward from `foot` to the deck's west edge between
 *  stairZ0..stairZ1 */
export const SLIDE = (() => {
  const top = 3.8, x0 = 221.8, x1 = 223.8, z0 = 180.5, z1 = 184.9, stairZ0 = 183.3, stairZ1 = 184.9, run = 5.4;
  return { x: 224, z: 181.5, top, x0, x1, z0, z1, stairZ0, stairZ1, run, footX: x0 - run, launch: { x: 223.35, z: 181.5 } };
})();

/** 珊瑚礁海底: an underwater area you dive into from the end of the pier (wearing swimwear) */
export const REEF: Room = { id: 'reef', name: '珊瑚礁海底', x: 0, z: 400, w: 60, d: 44 };
export const REEF_SURFACE = 8.5;
/** you land here after diving, beside the anchor rope that takes you back up */
export const reefEntry = { x: REEF.x - REEF.w / 2 + 10, z: REEF.z + REEF.d / 2 - 9, ry: Math.PI * 0.7 };
export const REEF_ROPE = { x: REEF.x - REEF.w / 2 + 12.5, z: REEF.z + REEF.d / 2 - 12 };
export const inReef = (x: number, z: number) => Math.abs(x - REEF.x) <= REEF.w / 2 && Math.abs(z - REEF.z) <= REEF.d / 2;
/** the diving board at the end of the pier, and the dive shop on the sand beside it */
export const DIVE_POINT = dockAt(DOCK.len - 0.9, 0);
export const DIVE_SHOP = dockAt(-4, DOCK.w / 2 + 4.6);
/** treasure chests on the sea floor; what's inside is decided on your own device */
export const REEF_CHESTS = [
  { id: 'chest0', x: REEF.x + 10, z: REEF.z - 9 },  // by the shipwreck
  { id: 'chest1', x: REEF.x - 17, z: REEF.z - 12 }, // in the coral garden
  { id: 'chest2', x: REEF.x + 22, z: REEF.z + 12 }, // past the kelp forest
];

/** 啾啾泰拳館: a Thai boxing gym just outside the gate; inside (off the island) a ring where
 *  you fight different characters, one at a time */
export const MUAY = { x: -16, z: 62, w: 12, d: 9, h: 6 };
export const MUAY_RY = Math.atan2(GATE.x - MUAY.x, GATE.z - 6 - MUAY.z); // facing the gate
export const MUAY_DOOR = { x: MUAY.x + Math.sin(MUAY_RY) * (MUAY.d / 2 + 1.3), z: MUAY.z + Math.cos(MUAY_RY) * (MUAY.d / 2 + 1.3) };
export const MUAY_HALL: Room = { id: 'muay', name: '啾啾泰拳館', x: -90, z: 260, w: 24, d: 20 };
export const muayEntry = { x: MUAY_HALL.x, z: MUAY_HALL.z + MUAY_HALL.d / 2 - 3.5, ry: Math.PI };
export const muayExit = { x: MUAY_HALL.x, z: MUAY_HALL.z + MUAY_HALL.d / 2 - 0.9 };
/** the fight ring inside: you climb in at the red corner */
export const MUAY_RING = { x: MUAY_HALL.x, z: MUAY_HALL.z - 2, size: 6.4, h: 0.6 };
// ---- 小雞村: a small island of homes off the west coast, at the end of the old street, over a
// wooden bridge. Each signed-in player has a home; along the lane you see yours and your friends'.
/** the house plots: four each side of the lane, each a cottage behind a little front garden, its
 *  door facing the lane (ry: the way the front faces) */
export const HOME_PLOTS = [-143.5, -154, -164.5, -175].flatMap((x, i) => [1, -1].map((s, k) => ({
  i: i * 2 + k, x, z: s * 10.2, ry: s > 0 ? Math.PI : 0, side: s,
  /** the front door, and where you stand to go in */
  door: { x, z: s * 7.25 }, step: { x, z: s * 6.2 },
})));
/** the house's footprint (w along the lane, d across it) and its plot's fence */
export const HOME_SIZE = { w: 6.4, d: 5.6, plotW: 9.6, plotFront: 3.2, plotBack: 15.6 };
/** inside a home: one room far off the map, shown to whoever's home it is */
export const HOME_ROOM: Room = { id: 'home', name: '我的家', x: -260, z: -330, w: 11, d: 8.5 };
/** how high the home's rooms are inside (the camera keeps below it, so you never see out over the walls) */
export const HOME_H = 3.6;
export const homeEntry = { x: HOME_ROOM.x, z: HOME_ROOM.z + HOME_ROOM.d / 2 - 1.4, ry: Math.PI };
export const homeExit = { x: HOME_ROOM.x, z: HOME_ROOM.z + HOME_ROOM.d / 2 - 0.6 };
/** furniture for a home: footprint (w along x, d along z, before turning), price in 啾幣; rugs lie
 *  flat, so things can stand on them. The first few come with every home. */
export const FURNITURE = {
  bed: { name: '雙人床', w: 1.7, d: 2.25, price: 20000 },
  nightstand: { name: '床頭櫃', w: 0.55, d: 0.45, price: 4000 },
  dining: { name: '圓餐桌組', w: 1.3, d: 2.3, price: 12000 },
  bookcase: { name: '書櫃', w: 1.3, d: 0.42, price: 9000 },
  rug: { name: '圓地毯', w: 2.8, d: 2.8, price: 4000, flat: true },
  floorlamp: { name: '立燈', w: 0.42, d: 0.42, price: 3000 },
  plant: { name: '盆栽', w: 0.55, d: 0.55, price: 2000 },
  sofa: { name: '布沙發', w: 2.0, d: 0.9, price: 18000 },
  armchair: { name: '單人沙發', w: 0.9, d: 0.85, price: 9000 },
  coffee: { name: '木茶几', w: 1.1, d: 0.6, price: 6000 },
  tv: { name: '電視櫃', w: 1.6, d: 0.45, price: 22000 },
  wardrobe: { name: '衣櫃', w: 1.2, d: 0.6, price: 15000 },
  desk: { name: '書桌椅', w: 1.2, d: 1.15, price: 12000 },
  piano: { name: '直立鋼琴', w: 1.5, d: 0.62, price: 60000 },
  aquarium: { name: '魚缸', w: 1.05, d: 0.45, price: 25000 },
  fridge: { name: '冰箱', w: 0.72, d: 0.7, price: 16000 },
  fig: { name: '琴葉榕', w: 0.6, d: 0.6, price: 5000 },
  runner: { name: '長地毯', w: 2.4, d: 1.4, price: 3500, flat: true },
} as const;
export type FurnitureId = keyof typeof FURNITURE;
/** one piece of furniture where it stands in a home: what, where (room coordinates), which way (0–3 quarter turns) */
export interface Placed { t: FurnitureId; x: number; z: number; r: number }
export const HOME_MAX_ITEMS = 40;
/** 小雞家具行's showroom (room coordinates, the way out at +z, the counter at the back): every piece
 *  on show, set out as rooms would be, each with its price card; walk up to one to buy it */
export const FURN_SHOW: Placed[] = [
  // a bedroom on the left
  { t: 'bed', x: -7.6, z: -1.4, r: 1 }, { t: 'nightstand', x: -9.4, z: 0.4, r: 1 }, { t: 'wardrobe', x: -9.5, z: 3.4, r: 1 }, { t: 'runner', x: -6.4, z: 1.9, r: 0 },
  // a living room in the middle
  { t: 'rug', x: 0, z: 0.4, r: 0 }, { t: 'tv', x: 0, z: -1.9, r: 0 }, { t: 'coffee', x: 0, z: 0.4, r: 0 }, { t: 'sofa', x: 0, z: 2.2, r: 2 },
  { t: 'armchair', x: 2.3, z: 0.4, r: 3 }, { t: 'floorlamp', x: -1.6, z: 2.9, r: 0 }, { t: 'fig', x: 2.1, z: -1.9, r: 0 },
  // dining, study and music on the right
  { t: 'dining', x: 6.2, z: -1.6, r: 1 }, { t: 'fridge', x: 9.45, z: -3.9, r: 3 }, { t: 'piano', x: 9.55, z: 1.4, r: 3 }, { t: 'desk', x: 5.8, z: 3.2, r: 0 },
  // along the back wall, either side of the counter
  { t: 'bookcase', x: -6.0, z: -7.55, r: 0 }, { t: 'aquarium', x: 6.0, z: -7.5, r: 0 }, { t: 'plant', x: -3.6, z: -7.4, r: 0 },
];
/** every new home's furniture, where it starts */
export const STARTER_HOME: Placed[] = [
  { t: 'bed', x: 4.35, z: -2.95, r: 0 }, { t: 'nightstand', x: 3.15, z: -3.8, r: 0 }, { t: 'dining', x: -2.9, z: -0.4, r: 1 },
  { t: 'bookcase', x: -5.25, z: 2.3, r: 1 }, { t: 'rug', x: 0.4, z: 0.6, r: 0 }, { t: 'floorlamp', x: 5.05, z: 1.4, r: 0 }, { t: 'plant', x: -4.9, z: 3.65, r: 0 },
];
/** 今日任務: three a day for each player, from things the island itself sees you do (so they can't
 *  be ticked off from afar), each paid in 啾幣, and a bonus for all three that grows with your streak */
export const QUESTS = {
  swim: { label: '完成一場小雞海泳賽', icon: '🏊', hint: '貝殼沙灘的報名帳篷，換上泳衣去報名' },
  race: { label: '跑完一場賽車', icon: '🏁', hint: '搭渡輪去小雞賽車場，選一台車出賽' },
  job: { label: '送完一趟跑腿', icon: '📦', hint: '老街路口的跑腿站接任務' },
  fish: { label: '釣到一條魚', icon: '🎣', hint: '到碼頭或防波堤找釣魚位' },
  snack: { label: '買一樣好吃的', icon: '🍡', hint: '夜市、老街或便利商店都買得到' },
  tram: { label: '搭一趟環島電車', icon: '🚃', hint: '到電車站等車上車' },
  swan: { label: '划天鵝船出海', icon: '🦢', hint: '到天鵝船碼頭，自己划一艘' },
  wheels: { label: '騎機車或腳踏車兜風', icon: '🛵', hint: '路邊停著的機車和腳踏車都能騎' },
  home: { label: '回家坐一下或睡個覺', icon: '🏠', hint: '過橋去小雞村，回自己家' },
  game: { label: '玩一場小遊戲', icon: '🎯', hint: '投籃機、攀岩、香蕉船…到處都有' },
} as const;
export type QuestId = keyof typeof QUESTS;
/** 零用錢 (pocket money): the wallet for life on the island, apart from the stock account. Earned by
 *  errands and today's quests, spent on furniture; everyone starts with a little. (The stock
 *  account keeps its own 啾幣 for trading, and nothing moves between the two.) */
export const POCKET = { start: 3000 };
export const QUEST = { perDay: 3, pay: 3000, allBonus: 5000, streakStep: 1000, streakMax: 7 };
/** today's three for a player (their account key: `u:…` signed in, `g:…` a guest, who has no home) */
export function questsFor(key: string, day: string): QuestId[] {
  const pool = (Object.keys(QUESTS) as QuestId[]).filter((q) => q !== 'home' || key.startsWith('u:'));
  let h = 2166136261; for (const ch of `${key}|${day}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const out: QuestId[] = [];
  while (out.length < QUEST.perDay) { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; const q = pool[h % pool.length]; if (!out.includes(q)) out.push(q); }
  return out;
}
export const isFlat = (t: FurnitureId) => !!(FURNITURE[t] as { flat?: boolean }).flat;
/** what you can do with a piece of furniture in a home (in its own frame, its front at +z): seats to
 *  sit or lie on (y: how high the seat is), and things to use from in front of it */
export type HomeUse = { kind: 'sit' | 'sleep'; x: number; z: number; y: number; ry: number } | { kind: 'tv' | 'piano' | 'fridge' | 'book' | 'fish' | 'wardrobe'; x: number; z: number; ry: number };
export const HOME_USES: Partial<Record<FurnitureId, HomeUse[]>> = {
  sofa: [{ kind: 'sit', x: -0.48, z: 0.12, y: 0.49, ry: 0 }, { kind: 'sit', x: 0.48, z: 0.12, y: 0.49, ry: 0 }],
  armchair: [{ kind: 'sit', x: 0, z: 0.1, y: 0.5, ry: 0 }],
  dining: [{ kind: 'sit', x: 0, z: -0.92, y: 0.53, ry: 0 }, { kind: 'sit', x: 0, z: 0.92, y: 0.53, ry: Math.PI }],
  desk: [{ kind: 'sit', x: -0.15, z: 0.3, y: 0.51, ry: Math.PI }],
  bed: [{ kind: 'sleep', x: 0, z: 0.3, y: 0.62, ry: 0 }],
  tv: [{ kind: 'tv', x: 0, z: 1.3, ry: Math.PI }],
  piano: [{ kind: 'piano', x: 0, z: 0.85, ry: Math.PI }],
  fridge: [{ kind: 'fridge', x: 0, z: 0.95, ry: Math.PI }],
  bookcase: [{ kind: 'book', x: 0, z: 0.8, ry: Math.PI }],
  aquarium: [{ kind: 'fish', x: 0, z: 0.8, ry: Math.PI }],
  wardrobe: [{ kind: 'wardrobe', x: 0, z: 0.8, ry: Math.PI }],
};
/** what you can take at home: a drink from the fridge, a book from the shelf */
export const HOME_ITEMS = ['milk', 'juicebox', 'water', 'greentea', 'soymilk', 'book'];
/** a home seat's spot id: the piece's place in the room's list, then which of its seats */
export const homeSeatId = (k: number, n: number) => `hs:${k}:${n}`;
export const parseHomeSeat = (id: string | null | undefined) => { const m = /^hs:(\d{1,2}):(\d)$/.exec(id ?? ''); return m ? { k: +m[1], n: +m[2] } : null; };
/** what's built into the home (room frame): the shoe cabinet by the door, left of it */
export const HOME_FIXTURES = [{ x: -1.4, z: HOME_ROOM.d / 2 - 0.21, hw: 0.45, hd: 0.19 }];
/** the floor a piece takes up, turned */
export function footprint(p: Placed) {
  const f = FURNITURE[p.t], q = p.r % 2 === 1;
  return { hw: (q ? f.d : f.w) / 2, hd: (q ? f.w : f.d) / 2 };
}
/** can this piece stand here: inside the walls, clear of the door, not in another piece (rugs under anything) */
export function placeOk(p: Placed, others: Placed[]) {
  const R = HOME_ROOM, { hw, hd } = footprint(p);
  if (!(p.t in FURNITURE) || ![0, 1, 2, 3].includes(p.r)) return false;
  if (Math.abs(p.x) + hw > R.w / 2 - 0.02 || Math.abs(p.z) + hd > R.d / 2 - 0.02) return false;
  // the way in: a clear patch inside the front door
  if (isFlat(p.t)) return true;
  if (Math.abs(p.x) < 0.9 + hw && p.z + hd > R.d / 2 - 1.9) return false;
  // nor on the built-in shoe cabinet
  if (HOME_FIXTURES.some((f) => Math.abs(p.x - f.x) < hw + f.hw && Math.abs(p.z - f.z) < hd + f.hd)) return false;
  return others.every((o) => {
    if (o === p || isFlat(o.t)) return true;
    const b = footprint(o);
    return Math.abs(o.x - p.x) >= hw + b.hw - 0.01 || Math.abs(o.z - p.z) >= hd + b.hd - 0.01;
  });
}

// ---- 小雞賽車場: a circuit on its own island far out to sea, reached by the shuttle from the
// stop by the carousel. One loop round the islet: a long straight past the stands, a hairpin, a
// sweeping S and a fast curve back.
export const CIRCUIT = { x: 0, z: -470, w: 250, d: 150, width: 13, R: 0 };
/** the racing line's control points (circuit coordinates), clockwise from the start line */
const TRACK_CTRL: [number, number][] = [
  [-20, 42], [30, 42], [70, 38], [92, 18], [92, -8], [74, -28], [46, -30], [26, -14], [4, -22], [-16, -40], [-48, -44], [-80, -34], [-96, -8], [-90, 22], [-64, 40],
];
/** the centre line sampled evenly along its length: points, the way it runs, the distance to each */
export const TRACK = (() => {
  const P = TRACK_CTRL, n = P.length, raw: [number, number][] = [];
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) for (let k = 0; k < 24; k++) {
    const [a, b, c, d] = [P[(i - 1 + n) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]], t = k / 24;
    raw.push([cr(a[0], b[0], c[0], d[0], t), cr(a[1], b[1], c[1], d[1], t)]);
  }
  const cum = [0]; for (let i = 1; i <= raw.length; i++) { const p = raw[i - 1], q = raw[i % raw.length]; cum.push(cum[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const L = cum[raw.length], N = 400, pts: { x: number; z: number; tx: number; tz: number; s: number }[] = [];
  let j = 0;
  for (let k = 0; k < N; k++) {
    const s = (k / N) * L; while (cum[j + 1] < s) j++;
    const p = raw[j], q = raw[(j + 1) % raw.length], f = (s - cum[j]) / (cum[j + 1] - cum[j]);
    const tx = q[0] - p[0], tz = q[1] - p[1], tl = Math.hypot(tx, tz) || 1;
    pts.push({ x: p[0] + tx * f, z: p[1] + tz * f, tx: tx / tl, tz: tz / tl, s });
  }
  return { pts, L };
})();
/** where on the circuit a point is: how far round (s), how far off the centre line (signed, + is left) */
export function trackNearest(x: number, z: number) {
  const lx = x - CIRCUIT.x, lz = z - CIRCUIT.z;
  let best = 0, bd = Infinity;
  for (let k = 0; k < TRACK.pts.length; k++) { const p = TRACK.pts[k], d = (p.x - lx) ** 2 + (p.z - lz) ** 2; if (d < bd) { bd = d; best = k; } }
  const p = TRACK.pts[best], side = (lx - p.x) * -p.tz + (lz - p.z) * p.tx;
  return { s: p.s, k: best, off: side, d: Math.sqrt(bd) };
}
/** a point on the centre line, s along it, moved `off` to the left; and the way the track runs there */
export function trackAt(s: number, off = 0) {
  const L = TRACK.L, u = (((s % L) + L) % L) / L * TRACK.pts.length, k = Math.floor(u), f = u - k;
  const a = TRACK.pts[k % TRACK.pts.length], b = TRACK.pts[(k + 1) % TRACK.pts.length];
  const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, tx = a.tx + (b.tx - a.tx) * f, tz = a.tz + (b.tz - a.tz) * f, tl = Math.hypot(tx, tz) || 1;
  return { x: CIRCUIT.x + x - (tz / tl) * off, z: CIRCUIT.z + z + (tx / tl) * off, ry: Math.atan2(tx / tl, tz / tl) };
}
/** standing anywhere on the circuit's islet (to its sand) */
export function onCircuit(x: number, z: number, pad = 0) {
  return Math.abs(x - CIRCUIT.x) <= CIRCUIT.w / 2 + pad && Math.abs(z - CIRCUIT.z) <= CIRCUIT.d / 2 + pad;
}
export const RACE = { laps: 3, slots: 6, cars: 4, checkpoints: 16, gather: 12_000, maxRun: 240_000 };
// ---- 小雞海泳賽: an open-water swim off the shell beach. A beach start under the inflatable arch,
// out round two big turn buoys (keeping them on your left), back up the sand under the arch, and
// round again: two laps. The arch is the lap and finish line. ----
const SR_A = (24 / 180) * Math.PI;
const srOut = { x: Math.sin(SR_A), z: Math.cos(SR_A) }, srSide = { x: Math.cos(SR_A), z: -Math.sin(SR_A) };
/** a point by the race course: `r` out from the island's centre, `l` along the shore */
export const swimAt = (r: number, l = 0) => ({ x: srOut.x * r + srSide.x * l, z: srOut.z * r + srSide.z * l });
/** and back: how far out and along the shore a point is */
export const swimLocal = (x: number, z: number) => ({ r: x * srOut.x + z * srOut.z, l: x * srSide.x + z * srSide.z });
export const SWIM_RACE = {
  a: SR_A, out: srOut, side: srSide,
  laps: 2, slots: 6, swimmers: 4, gather: 12_000, maxRun: 300_000,
  /** the inflatable arch on the sand at the water's edge (r, half its span) */
  arch: { r: 101.2, hw: 4.6 },
  /** the two turn buoys, out where it's deep */
  buoys: [{ r: 119, l: -13 }, { r: 119, l: 13 }],
  /** the start line, just behind the arch, a place each */
  startR: 99.6,
  /** the entry tent, up the beach beside the arch */
  tent: { r: 98.2, l: 10.2 },
  /** how close counts as having rounded a buoy, or come under the arch */
  reach: { buoy: 5, arch: 4.4 },
};
/** your place on the start line */
export function swimSlot(slot: number) { const p = swimAt(SWIM_RACE.startR, -3.75 + slot * 1.5); return { ...p, ry: SR_A }; }
/** the checkpoints in order: buoy 1, buoy 2, the arch, and again */
export function swimCheckpoint(i: number) {
  const k = i % 3;
  return k < 2 ? swimAt(SWIM_RACE.buoys[k].r, SWIM_RACE.buoys[k].l) : swimAt(SWIM_RACE.arch.r, 0);
}
export const SWIM_CPS = SWIM_RACE.laps * 3;
/** the cars to choose from: how they look (they all drive the same, so a race is fair) */
export const RACE_CARS = [
  { id: 'red', name: '紅色閃電', body: '#e8473f', trim: '#2b2d33', no: 7 },
  { id: 'blue', name: '藍色海風', body: '#2f6fd8', trim: '#ffffff', no: 12 },
  { id: 'yellow', name: '小雞黃', body: '#ffd23f', trim: '#2b2d33', no: 1 },
  { id: 'green', name: '薄荷綠', body: '#3fbf8a', trim: '#ffffff', no: 24 },
] as const;
// 雞TA: the town's own cars, open roadsters like the circuit's but in plain paint and on Taiwanese
// plates, waiting nose-in in the car park at the south end of the old street's cross street.
// Anyone can take one and drive it anywhere on the island; it stays where you leave it.
/** the turning circle at the north end of the cross street: asphalt round a planted island */
export const TURN_CIRCLE = { x: TOWN.crossX - 1.5, z: -TOWN.crossZ - 5, r: 5.2, island: 1.5 };
/** other paved ground, kept clear of grass and flowers like the areas on the map */
export const PAVED = [{ x: TURN_CIRCLE.x, z: TURN_CIRCLE.z, r: TURN_CIRCLE.r + 0.3 }, { x: TOWN.crossX, z: -TOWN.crossZ - 1, r: 3.2 }];
export const CARPARK = { x: TOWN.crossX, z: 39.5, w: 14, d: 13, bayZ: 41.9, bays: [-4.5, -1.5, 1.5, 4.5] };
export const STREET_CARS = [
  { id: 'auto0', name: '奶油白敞篷車', body: '#f1e8d2', trim: '#8a6a45', no: 0, plate: 'CHK-0520' },
  { id: 'auto1', name: '薄荷綠敞篷車', body: '#7fcbb0', trim: '#f4efe2', no: 0, plate: 'PIO-8888' },
  { id: 'auto2', name: '櫻桃紅敞篷車', body: '#c8323a', trim: '#f4efe2', no: 0, plate: 'BAK-1688' },
  { id: 'auto3', name: '天空藍敞篷車', body: '#5f9fd8', trim: '#f4efe2', no: 0, plate: 'EGG-3939' },
].map((c, k) => ({ ...c, x: CARPARK.x + CARPARK.bays[k], z: CARPARK.bayZ, ry: 0 }));
export const STREET_CAR_BY_ID: Record<string, (typeof STREET_CARS)[number]> = Object.fromEntries(STREET_CARS.map((c) => [c.id, c]));
/** a town car left out of the car park goes back to its bay after this long untouched */
export const CAR_RETURN_MS = 20 * 60_000;
/** a town car's body for bumping into: half its length and width (to the outside of the wheels) */
export const CAR_HALF = { l: 2.3, w: 1.12 };
/** the starting grid: two by two behind the line, a car's length apart */
export const raceGrid = (slot: number) => trackAt(-10 - Math.floor(slot / 2) * 9, (slot % 2 ? -1 : 1) * 3.2);
/** the shuttle stop on the island, and where the shuttle drops you at the circuit */
// 小雞渡輪: the ferry to the circuit's island, from a jetty on the park's south beach to one on the
// circuit's north shore. Each pier: its head on the sand, its end out where the boat lies.
const FERRY_A = (192 / 180) * Math.PI, ferryOut = { x: Math.sin(FERRY_A), z: Math.cos(FERRY_A) };
export const FERRY = {
  main: { head: { x: ferryOut.x * 97.4, z: ferryOut.z * 97.4 }, end: { x: ferryOut.x * 116, z: ferryOut.z * 116 }, ry: FERRY_A },
  circuit: { head: { x: CIRCUIT.x - 98, z: CIRCUIT.z + 73.5 }, end: { x: CIRCUIT.x - 98, z: CIRCUIT.z + 96 }, ry: 0 }, // (west of the garages, clear of them)
};
/** where you board for the circuit: at the head of the park's jetty */
export const RACE_STOP = { x: ferryOut.x * 96.2, z: ferryOut.z * 96.2 };
/** off the boat at the circuit, at the head of its jetty, facing into the island */
export const RACE_ARRIVE = { x: CIRCUIT.x - 96, z: CIRCUIT.z + 68.5, ry: Math.PI - 0.9 }; // (looking in towards the garages)
/** and back at the park, a step up the beach from the jetty, facing inland */
export const FERRY_HOME = { x: ferryOut.x * 94.6, z: ferryOut.z * 94.6, ry: FERRY_A + Math.PI };

/** on the bridge's planks (the ramps at either end included) */
export function onBridge(x: number, z: number, pad = 0) {
  const V = VILLAGE;
  return x <= V.bx0 + 1 + pad && x >= V.bx1 - 1 - pad && Math.abs(z) <= V.bw / 2 + pad;
}
/** on the village islet (to the edge of its sand), or on the bridge out to it */
export function onVillage(x: number, z: number, pad = 0) {
  return Math.hypot(x - VILLAGE.x, z - VILLAGE.z) <= VILLAGE.R - 1.2 + pad || onBridge(x, z, pad);
}
/** how high the bridge's deck is here: a gentle ramp up from each shore, then level */
export function bridgeY(x: number) {
  const V = VILLAGE, a = V.bx0 + 1 - x, b = x - (V.bx1 - 1), ramp = 4;
  return V.deck * Math.min(1, Math.max(0, Math.min(a, b) / ramp));
}

export const ROOMS: Room[] = [{ id: 'hall', name: '城堡大廳', ...HALL }, ...GYM_FLOORS, ...SHOP_ROOMS, CONF_HALL, LIB_HALL, MUAY_HALL, REEF, HOME_ROOM];
/** the indoor room a point is in, if any */
export function roomAt(x: number, z: number, pad = 0): Room | null {
  return ROOMS.find((r) => Math.abs(x - r.x) <= r.w / 2 + pad && Math.abs(z - r.z) <= r.d / 2 + pad) ?? null;
}
/** the lift on each gym floor, by the front-left corner; you step out just in front of it */
export const liftOf = (r: Room) => ({ x: r.x - r.w / 2 + 2.2, z: r.z + r.d / 2 - 1.6 });
export const liftArrive = (r: Room) => ({ x: r.x - r.w / 2 + 3.2, z: r.z + r.d / 2 - 6 });
/** the sports centre lobby's glass entrance doors, in its front wall: you come in here and leave here */
export const GYM_LOBBY_DOOR = (() => { const r = GYM_FLOORS[0]; return { x: r.x + 2.5, z: r.z + r.d / 2, inside: { x: r.x + 2.5, z: r.z + r.d / 2 - 2.0, ry: Math.PI }, exit: { x: r.x + 2.5, z: r.z + r.d / 2 - 0.9 } }; })();
/** basketball hoops on 3F: along the back wall, each with a throwing spot in front */
/** 4F is a full basketball court along x: a hoop at each end (rims face the middle) */
export const HOOP_RIMS = [-1, 1].map((s) => ({ x: gymFloor('gym3').x + s * 12.4, z: gymFloor('gym3').z, face: -s }));
/** shooting spots: the free-throw line and a three-point wing at each end */
export const HOOPS = HOOP_RIMS.flatMap((r, i) => [
  { id: `hoop${i * 2}`, x: r.x + r.face * 4.6, z: r.z, rim: r },
  { id: `hoop${i * 2 + 1}`, x: r.x + r.face * 4.6, z: r.z + 4.4, rim: r },
]);
export const hoopSpot = (h: { x: number; z: number }) => ({ x: h.x, z: h.z });

// Scooters you can ride: parked along the old street, at the gate and by the night market.
/** 滑板公園: a concrete skate park east of the Ferris wheel, its entrance (+z) toward the island's
 *  middle. In its own frame (lx across, lz toward the entrance): a funbox in the middle, a quarter
 *  pipe with a deck along the back, a ledge to the right, and skateboards lying by the entrance. */
export const SKATE = { x: 54, z: -30, ry: Math.atan2(-54, 30), hw: 9, hd: 7.4 };
export const skateAt = (lx: number, lz: number) => {
  const c = Math.cos(SKATE.ry), s = Math.sin(SKATE.ry);
  return { x: SKATE.x + lx * c + lz * s, z: SKATE.z - lx * s + lz * c };
};
export const skateLocal = (x: number, z: number) => {
  const dx = x - SKATE.x, dz = z - SKATE.z, c = Math.cos(SKATE.ry), s = Math.sin(SKATE.ry);
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
};
/** the funbox: up a ramp, along a flat top, down a ramp (along lx) */
export const FUNBOX = { x0: -3.6, x1: 3.6, z0: -1.2, z1: 1.8, h: 0.55, ramp: 1.8 };
/** the quarter pipe: flat up to z0, then a curve of radius R up to height h, then the deck */
export const QPIPE = { x0: -6, x1: 6, z0: -3.9, R: 2.2, h: 1.4, deck: 1.1 };
export const QPIPE_LIP = QPIPE.z0 - Math.sqrt(QPIPE.R ** 2 - (QPIPE.R - QPIPE.h) ** 2);
/** a concrete ledge with a steel edge */
export const LEDGE = { x0: 5.9, x1: 6.6, z0: -2.4, z1: 1.8, h: 0.45 };
/** height of the skate park's surfaces at a point in its frame (null: not on a feature) */
export function skateHeight(lx: number, lz: number): number | null {
  if (Math.abs(lx) > SKATE.hw + 0.3 || Math.abs(lz) > SKATE.hd + 0.3) return null;
  const F = FUNBOX;
  if (lx > F.x0 && lx < F.x1 && lz > F.z0 && lz < F.z1) return F.h * Math.min(1, (lx - F.x0) / F.ramp, (F.x1 - lx) / F.ramp);
  const L = LEDGE;
  if (lx > L.x0 && lx < L.x1 && lz > L.z0 && lz < L.z1) return L.h;
  const Q = QPIPE;
  if (lx > Q.x0 && lx < Q.x1 && lz < Q.z0) {
    const d = Q.z0 - lz;
    if (lz > QPIPE_LIP) return Q.R - Math.sqrt(Q.R ** 2 - d * d);
    if (lz > QPIPE_LIP - Q.deck) return Q.h;
  }
  return null;
}
/** the skateboards lie on the ground by the entrance, ready to borrow */
const SKATE_COLS = ['#ff6f5a', '#3fb6c9', '#ffd447', '#9b6bff'];

const SCOOTER_COLS = ['#ff7aa8', '#7ec8ff', '#ffd447', '#a8e48a', '#ffffff'];
export const SCOOTERS = [
  ...Array.from({ length: 9 }, (_, i) => ({ x: TOWN.x0 - 3 - i * 4.4, z: (i % 2 ? 1 : -1) * (TOWN.road / 2 + 0.7), ry: Math.PI / 2 + (i % 3) * 0.12 }))
    .filter((s) => Math.abs(s.x - TOWN.crossX) >= 4.5),
  { x: 5.5, z: 41, ry: 0.2 }, { x: 7.2, z: 41.3, ry: -0.15 },
  { x: 38.5, z: 5.2, ry: Math.PI / 2 }, { x: 38.5, z: 6.8, ry: Math.PI / 2 },
].map((s, i) => ({ ...s, id: `scooter${i}`, color: SCOOTER_COLS[i % SCOOTER_COLS.length], kind: 'scooter' as 'scooter' | 'bike' | 'skate' }));
/** bicycles you can ride, parked beside the stands in front of the sports centre */
export const BIKES = [[-5.75, '#e8478a'], [-4.85, '#5b8def'], [-3.05, '#7fbf62']].map(([lx, color], k) => {
  const x = lx as number, z = GYM.d / 2 + 2.75, c = Math.cos(GYM_RY), sn = Math.sin(GYM_RY);
  return { x: GYM.x + x * c + z * sn, z: GYM.z - x * sn + z * c, ry: GYM_RY, id: `bike${k}`, color: color as string, kind: 'bike' as 'scooter' | 'bike' | 'skate' };
});
SCOOTERS.push(...BIKES);
/** skateboards, lying in a row inside the skate park's entrance */
export const SKATEBOARDS = SKATE_COLS.map((color, k) => {
  const p = skateAt(-3.3 + k * 2.2, 5.4);
  return { ...p, ry: SKATE.ry + Math.PI / 2 + (k % 2 ? 0.08 : -0.06), id: `skate${k}`, color, kind: 'skate' as 'scooter' | 'bike' | 'skate' };
});
SCOOTERS.push(...SKATEBOARDS);

export interface Shop { name: string; verb: string; items: string[] }
export const SHOPS: Record<string, Shop> = {
  drink: { name: '啾啾茶飲', verb: '點飲料', items: ['boba', 'mango', 'corn', 'pudding', 'cloud'] },
  waffle: { name: '啾啾鬆餅', verb: '點鬆餅', items: ['waffle', 'chocowaffle', 'chickcake', 'flan'] },
  'nm-qq': { name: '地瓜球攤', verb: '買地瓜球', items: ['qqballs'] },
  'nm-corn': { name: '烤玉米攤', verb: '買烤玉米', items: ['grilledcorn'] },
  'nm-tang': { name: '糖葫蘆攤', verb: '買糖葫蘆', items: ['tanghulu'] },
  'nm-cotton': { name: '棉花糖攤', verb: '買棉花糖', items: ['cottoncandy'] },
  'nm-scallion': { name: '蔥抓餅攤', verb: '買蔥抓餅', items: ['scallion'] },
  'nm-tea': { name: '珍珠紅茶攤', verb: '買紅茶', items: ['blacktea'] },
  'nm-balloon': { name: '射氣球', verb: '玩射氣球', items: ['balloon', 'pinwheel', 'plushchick', 'plushbear'] }, // prizes, by how many you pop
  'nm-fish': { name: '撈金魚', verb: '玩撈金魚', items: ['goldfish'] },
  store: { name: '啾啾便利商店・櫃台', verb: '櫃台結帳・點熱食', items: ['icecream', 'teaegg', 'coffee'] },
  homefridge: { name: '家裡的冰箱', verb: '拿飲料', items: ['milk', 'juicebox', 'water', 'greentea', 'soymilk'] },
  storefridge: { name: '啾啾便利商店・冰箱', verb: '打開冰箱拿飲料', items: ['greentea', 'milk', 'soymilk', 'sportsdrink', 'water', 'juicebox', 'canmilktea'] },
  storeshelf: { name: '啾啾便利商店・零食架', verb: '拿零食', items: ['chips', 'cookies', 'cupnoodle', 'onigiri'] },
  breakfast: { name: '啾早餐', verb: '買早餐', items: ['danbing', 'porkburger', 'toast', 'turnipcake', 'ironnoodle', 'purplerice', 'bigmilktea', 'soymilk', 'ricemilk'] },
  bakery: { name: '雞仔麵包店', verb: '買麵包', items: ['pineapplebun', 'chickcake'] },
  florist: { name: '小花花店', verb: '買花', items: ['bouquet'] },
  broker: { name: '小雞證券', verb: '看盤交易 📈', items: [] },
  household: { name: '小雞戶政事務所', verb: '辦理結婚・離婚登記 💍', items: [] },
  furniture: { name: '小雞家具行', verb: '看家具型錄 📖', items: [] },
  picnic: { name: '野餐籃', verb: '打開野餐籃', items: ['sandwich', 'bunnyapple', 'onigiri', 'lemonade'] },
  gymdesk: { name: '運動中心櫃台', verb: '借球拍', items: ['racket', 'paddle'] },
  coachfox: { name: '狐狸教練', verb: '跟狐狸教練借球拍', items: ['racket'] },
  coachpanda: { name: '貓熊教練', verb: '跟貓熊教練借球拍', items: ['paddle'] },
  libdesk: { name: '借書櫃台', verb: '借書', items: ['book'] },
  paperrack: { name: '報架', verb: '拿一份報紙 📰', items: ['paper'] },
  confcafe: { name: '咖啡吧', verb: '買咖啡點心', items: ['coffee', 'water', 'cookies', 'chips'] },
  beer: { name: '海景啤酒花園・吧台', verb: '點飲料', items: ['beer', 'cocktail', 'plumwine', 'nabeer', 'lemonade', 'edamame'] },
  gossip: { name: '八卦涼亭・阿姨的茶', verb: '喝茶嗑瓜子', items: ['oolong', 'seeds'] },
  swimshop: { name: '泳衣店', verb: '選泳衣', items: [] },
  diveshop: { name: '潛水店', verb: '選泳衣', items: [] },
  wfswim: { name: '海灘泳衣店', verb: '選泳衣', items: [] },
  gymvend: { name: '飲料機', verb: '買飲料', items: ['sportsdrink', 'water', 'juicebox', 'canmilktea'] },
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`vend${i}`, { name: '自動販賣機', verb: '買零食飲料', items: ['canmilktea', 'juicebox', 'chips', 'cookies'] }])),
};
/** vending machines by the paths and next to every meeting spot: grab a snack, take it to the meeting */
export const VENDING = [
  { x: -18, z: -13, ry: 1.57 }, { x: 61.3, z: 64.4, ry: 0.12 }, { x: -75.6, z: -40, ry: -2.69 }, { x: 13.5, z: -48.7, ry: 2.2 },
  { x: 8, z: 12, ry: 2.4 }, { x: 4.5, z: 28, ry: -1.57 }, { x: 30, z: 76, ry: 1.74 }, { x: 36.5, z: 3, ry: 3.14 }, { x: -25, z: 40, ry: 0.46 },
];

// Each meeting spot's whiteboard sits 3.4 units from its table, on the side facing the middle of the island.
const boardOf = (m: { x: number; z: number }) => {
  const l = Math.hypot(m.x, m.z);
  return { x: m.x - (3.4 * m.x) / l, z: m.z - (3.4 * m.z) / l };
};
export const BOARDS = [...MEETINGS.map((m) => ({ id: m.id, name: m.name, ...boardOf(m) })), { id: 'conf', name: '研討會主螢幕', ...CONF_SCREEN }];
export const BOARD_BY_ID: Record<string, (typeof BOARDS)[number]> = Object.fromEntries(BOARDS.map((b) => [b.id, b]));
/** the original meeting-room whiteboard */
export const WHITEBOARD = BOARDS[0];
export const BOARD_W = 1024, BOARD_H = 608;
/** The last colour is the eraser. */
export const BOARD_COLORS = ['#2b1d14', '#ff5a4f', '#5b8def', '#3fae5a', '#ff7aa8', '#f2a541', '#ffffff'];
export const BOARD_SIZES = [5, 10, 20];
export const BOARD_MAX_STROKES = 400;
export interface Stroke { c: number; w: number; p: number[] } // p: x,y pairs in 0..1000

/** 海景啤酒花園: a wooden deck outside the tram track on the north-east shore. Its frame: +z looks
 *  out to sea, the bar is on the land side (-z). */
export const BEER = { x: 71, z: 55, ry: Math.atan2(71, 55) };
export const beerAt = (lx: number, lz: number) => ({ x: BEER.x + lx * Math.cos(BEER.ry) + lz * Math.sin(BEER.ry), z: BEER.z - lx * Math.sin(BEER.ry) + lz * Math.cos(BEER.ry) });
/** its three picnic tables (in the deck's frame), long side along x, a bench either side */
export const BEER_TABLES = [{ x: -3.1, z: 0.6 }, { x: 3.1, z: 0.6 }, { x: 0, z: 3.7 }];
/** 八卦涼亭: a six-sided pavilion between the castle plaza and the night market; its entrance
 *  faces the path up from the market (-z in its frame, which is the market's way) */
export const GOSSIP = { x: 43, z: 29, ry: 0 };
export const gossipAt = (lx: number, lz: number) => ({ x: GOSSIP.x + lx * Math.cos(GOSSIP.ry) + lz * Math.sin(GOSSIP.ry), z: GOSSIP.z - lx * Math.sin(GOSSIP.ry) + lz * Math.cos(GOSSIP.ry) });
export const GOSSIP_R = 3.8; // the pavilion's columns stand on this circle
export const GOSSIP_PLAT = GOSSIP_R + 0.45, GOSSIP_STEP = GOSSIP_PLAT + 0.45; // its round stone platform, and the step round that
export const GOSSIP_STOOL = 1.5; // the drum stools round the stone table
/** how far the benches along the rails stand in from the middle (their seat's centre line) */
export const GOSSIP_BENCH = GOSSIP_R * Math.cos(Math.PI / 6) - 0.3;
/** the benches, one per side between the columns: side k faces (k + 1) × 60° round from +z; side 2
 *  is the way in (no bench) and side 5 at the back is the aunties' */
export const GOSSIP_SIDES = [0, 1, 3, 4, 5];

export interface Zone { id: string; name: string; x: number; z: number; r: number; floor: string }
export const ZONES: Zone[] = [
  { id: 'plaza', name: '城堡廣場', x: PLAZA.x, z: PLAZA.z, r: PLAZA.r, floor: '#f6e8c0' },
  { id: 'castle', name: '蛋殼城堡', x: CASTLE.x, z: CASTLE.z, r: 8, floor: '#f1dfb3' },
  { id: 'music', name: '音樂區', x: STAGE.x, z: STAGE.z, r: 8.5, floor: '#e8d4f5' },
  { id: 'food', name: '美食街', x: 24.5, z: 5, r: 9, floor: '#ffe3ea' },
  ...MEETINGS.map((m, k) => ({ id: k ? `meeting${k}` : 'meeting', name: m.name, x: m.x, z: m.z, r: k ? 4.8 : 4.2, floor: m.floor })),
  { id: 'carousel', name: '旋轉木馬', x: CAROUSEL.x, z: CAROUSEL.z, r: 8, floor: '#ffeec2' },
  { id: 'wheel', name: '摩天輪', x: WHEEL.x, z: WHEEL.z, r: 8, floor: '#d9ecff' },
  { id: 'nap', name: '午睡草地', x: -21, z: 19, r: 7, floor: '#c9ebb4' },
  { id: 'spa', name: '小雞 SPA', x: 22, z: 20.5, r: 6, floor: '#ffe3ea' },
  { id: 'beach', name: '貝殼海灘', x: 38, z: 88, r: 8, floor: '#f6e3b0' },
  { id: 'lib', name: '啾啾圖書館', x: LIB.x, z: LIB.z, r: 8.5, floor: '#efe6d2' },
  { id: 'muay', name: '泰拳館', x: MUAY.x, z: MUAY.z, r: 7.5, floor: '#e9d2b0' },
  { id: 'waterfun', name: '水上樂園', x: wfAt(95).x, z: wfAt(95).z, r: 9, floor: '#f6e3b0' },
  { id: 'dock', name: '啾啾釣魚碼頭', ...dockAt(-3), r: 4, floor: '#f6e3b0' },
  { id: 'conf', name: '小雞開發者大會', x: CONF.x, z: CONF.z, r: 10, floor: '#e3e6f2' },
  { id: 'gym', name: '小雞運動中心', x: GYM.x, z: GYM.z, r: 9.5, floor: '#d9e4ef' },
  { id: 'volley', name: '沙灘排球', x: VOLLEY.x, z: VOLLEY.z, r: 11, floor: '#f6e3b0' },
  { id: 'nightmarket', name: '啾啾夜市', x: 57.5, z: 0, r: 15, floor: '#ffd1a8' },
  { id: 'town', name: '啾啾老街', x: -58, z: 0, r: 26, floor: '#c9ccd6' },
  { id: 'carpark', name: '🅿️ 停車場', x: CARPARK.x, z: CARPARK.z, r: 7.5, floor: '' },
  { id: 'shrine', name: '啾啾神社', x: SHRINE.x, z: SHRINE.z + 2, r: 10, floor: '#e9e2d4' },
  { id: 'cinema', name: '露天電影院', x: CINEMA.x, z: CINEMA.z + 2, r: 11, floor: '#d7ecc6' },
  { id: 'gate', name: '入口大門', x: GATE.x, z: GATE.z - 4, r: 5, floor: '#f6e8c0' },
  { id: 'beer', name: '海景啤酒花園', x: BEER.x, z: BEER.z, r: 7.5, floor: '#e6c9a0' },
  { id: 'gossip', name: '八卦涼亭', x: GOSSIP.x, z: GOSSIP.z, r: 7.2, floor: '#f1e8da' },
  // (on the open beach: no paved patch, just a place on the map to go)
  { id: 'village', name: '🏡 小雞村', x: VILLAGE.bx0 + 1.5, z: 0, r: 2, floor: '' },
  { id: 'ferry', name: '⛴ 渡輪碼頭', x: FERRY.main.head.x, z: FERRY.main.head.z, r: 4, floor: '' },
  { id: 'swimrace', name: '小雞海泳賽', x: swimAt(SWIM_RACE.tent.r, SWIM_RACE.tent.l).x, z: swimAt(SWIM_RACE.tent.r, SWIM_RACE.tent.l).z, r: 4, floor: '' },
  { id: 'skate', name: '滑板公園', x: SKATE.x, z: SKATE.z, r: 12.4, floor: '#d9d6cf' }, // reaching the slab's corners
];

/** Walkways drawn on the ground: [ax, az, bx, bz, width]. */
export const PATHS: [number, number, number, number, number][] = [
  [0, 40, 0, 8, 5.5], // main street
  [0, -8, 0, -15, 4.5],
  [-8, 0, -21, 0, 3.6], [8, 0, 17, 0, 3.6],
  [-6, -6, -19.5, -19.5, 3.2], [6, -6, 19.5, -19.5, 3.2],
  [-6, 6, -16.5, 15, 3.2], [6, 6, 17.5, 16.5, 3.2],
  [24.5, 13, 22.5, 16, 2.6], [23.5, 26, 33, 80, 2.8],
  [33, 0, 41, 0, 4], [NIGHT_MARKET.x0, 0, NIGHT_MARKET.x1, 0, NIGHT_MARKET.w],
  [-34, 0, -37, 0, 4],
  [-80, 0, -98.5, 0, 3.2], // from the old street's end out to the bridge to 小雞村
  [-27.5, -31, -30, -45, 3.4],
  [0, 40, 0, TRAM.r - 4, 3], [0, -28, 0, -(TRAM.r - 4), 3],
  [0, TRAM.r - 4, 0, VOLLEY.z - VOLLEY.w - 2, 3], // across the track to the volleyball court
  [0, -(TRAM.r - 4), 0, CONF_DOOR.z - 1, 3], // on north, across the track to the conference
  [GYM_DOOR.x, GYM_DOOR.z, 33, -33, 3], // from the ferris wheel to the sports centre
  [-9, -9, -11, -11, 3.0],
  [-4, 39, -24, 42, 3], // to the cinema
  [NIGHT_MARKET.x0 - 4, 3, GOSSIP.x - 0.5, GOSSIP.z - 6.6, 2.6], // from the night market's gate up to the gossip pavilion
  [NIGHT_MARKET.x1 - 2, 4, beerAt(-4.6, -5.4).x, beerAt(-4.6, -5.4).z, 2.8],
  [33, -33, skateAt(0, SKATE.hd + 0.4).x, skateAt(0, SKATE.hd + 0.4).z, 2.8], // from the sports-centre path at the Ferris wheel up to the skate park's slab // from the night market's far end out to the beer garden by the sea, arriving beside the bar
];

const wheelFace = face(WHEEL.x, WHEEL.z, 0, 0);
const carouselEdge = toward(CAROUSEL, ORIGIN, CAROUSEL.r + 1.6);
const wheelFront = toward(WHEEL, ORIGIN, 3.2);

export const SPOTS: Spot[] = [
  ...BAND.map((b) => ({ id: b.id, kind: (b.id === 'drum' ? 'drum' : 'play') as SpotKind, x: STAGE.x + b.x, z: STAGE.z + b.z, ry: Math.PI / 2 })),
  { id: 'drink', kind: 'shop', x: DRINK_SHOP.x - 2.1, z: DRINK_SHOP.z, ry: Math.PI / 2 },
  { id: 'waffle', kind: 'shop', x: WAFFLE_STAND.x - 2.1, z: WAFFLE_STAND.z, ry: Math.PI / 2 },
  ...STALLS.map((st) => ({ id: st.id, kind: 'shop' as const, x: st.x, z: st.z + (st.z < 0 ? 1.9 : -1.9), ry: st.ry + Math.PI })),
  ...TOWN_SHOPS.map((t) => ({ id: t.id, kind: 'shop' as const, x: t.x, z: t.z, ry: t.ry })),
  // 小雞證券's hall: the counter at the back, the terminals round the trading desk in the middle, the lounge's
  // benches (in the room's own frame, the way out at +z)
  { id: 'broker', kind: 'shop' as const, x: brokerRoom().x, z: brokerRoom().z - brokerRoom().d / 2 + 4.2, ry: Math.PI },
  ...BROKER_TERMINALS.map((a, k) => ({ id: `brokerT${k}`, kind: 'shop' as const, x: brokerRoom().x + BROKER_DESK.x + Math.sin(a) * 3.45, z: brokerRoom().z + BROKER_DESK.z + Math.cos(a) * 3.45, ry: a + Math.PI })),
  // (at each teller window you stand in its lane, facing the clerk)
  ...BROKER_WINDOWS.map(([sw, z], k) => ({ id: `brokerW${k}`, kind: 'shop' as const, x: brokerRoom().x + sw * (brokerRoom().w / 2 - 2.4), z: brokerRoom().z + z, ry: sw * Math.PI / 2 })),
  ...BROKER_CHAIRS.map(([x, z, ry], k) => ({ id: `brk${k}`, kind: 'sit' as const, x: brokerRoom().x + x, z: brokerRoom().z + z, ry })),
  // the newspaper rack in the lounge's corner: take a paper, read it, put it back
  { id: 'paperrack', kind: 'shop' as const, x: brokerRoom().x - 9.3, z: brokerRoom().z + 7.4, ry: -Math.PI / 2 },
  // inside the convenience store: in front of the drinks fridges, and in the snack aisle
  { id: 'storefridge', kind: 'shop' as const, x: -60 - 18 / 2 + 2.0, z: -240 + 0.3, ry: -Math.PI / 2 },
  { id: 'storeshelf', kind: 'shop' as const, x: -60 + 3.8, z: -240 + 1.5, ry: Math.PI / 2 },
  { id: 'wheel', kind: 'ride', x: wheelFront.x, z: wheelFront.z, ry: wheelFace, seats: 8 },
  { id: 'banana', kind: 'ride', ...wfAt(109.5, BANANA_JETTY.l - 0.6), ry: WF_A, seats: BANANA.seats, near: 9, wait: '香蕉船還沒回來喔，等它靠岸' },
  ...SWAN_BERTHS.flatMap((b, k) => [
    { id: `swan${k}`, kind: 'drive' as const, x: b.x, z: b.z, ry: b.ry },
    { id: `swan${k}p`, kind: 'sit' as const, ...swanSeat(b, true), ry: b.ry },
  ]),
  { id: 'carousel', kind: 'ride', x: carouselEdge.x, z: carouselEdge.z, ry: face(carouselEdge.x, carouselEdge.z, CAROUSEL.x, CAROUSEL.z), seats: 8 },
  ...NESTS.map((n, i) => ({ id: `nest${i}`, kind: 'sleep' as const, x: n.x, z: n.z, ry: face(n.x, n.z, 0, 0) })),
  ...CUSHIONS.map((c, i) => ({ id: `spa${i}`, kind: 'massage' as const, x: c.x, z: c.z, ry: face(c.x, c.z, 0, 0) })),
  ...MEETINGS.flatMap((m, k) => Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const x = m.x + Math.sin(a) * 2.1, z = m.z + Math.cos(a) * 2.1;
    // the nest keeps its original seat names
    return { id: k ? `${m.id}s${i}` : `meet${i}`, kind: 'sit' as const, x, z, ry: face(x, z, m.x, m.z) };
  })),
  ...CAFE_TABLES.flatMap((t, i) => [
    { id: `cafe${i}a`, kind: 'sit' as const, x: t.x - 0.95, z: t.z, ry: Math.PI / 2 },
    { id: `cafe${i}b`, kind: 'sit' as const, x: t.x + 0.95, z: t.z, ry: -Math.PI / 2 },
  ]),
  ...LOUNGERS.map((l, i) => ({ id: `beach${i}`, kind: 'sit' as const, x: l.x, z: l.z, ry: Math.atan2(l.x, l.z) })),
  ...CINEMA_SEATS.map((s, i) => ({ id: `cine${i}`, kind: 'sit' as const, x: s.x, z: s.z, ry: Math.atan2(CINEMA.x - s.x, CINEMA.screenZ - s.z) })),
  ...HOOPS.map((h) => ({ id: h.id, kind: 'play' as const, x: h.x, z: h.z, ry: Math.atan2(h.rim.x - h.x, h.rim.z - h.z) })),
  ...GYM_LENDERS.map((l) => ({ id: l.id, kind: 'shop' as const, x: l.x, z: l.z, ry: Math.PI })),
  // the swim shop counter beside the pool
  { id: 'swimshop', kind: 'shop' as const, x: gymFloor('gym4').x + gymFloor('gym4').w / 2 - 3.2, z: gymFloor('gym4').z - gymFloor('gym4').d / 2 + 3.6, ry: Math.PI },
  // the water park's beach swimwear cabana (built in waterfun.ts at WF_SWIM), its counter facing the park
  { id: 'wfswim', kind: 'shop' as const, x: wfAt(90.6, -14).x, z: wfAt(90.6, -14).z, ry: WF_A },
  { id: 'diveshop', kind: 'shop' as const, x: dockAt(-4, DOCK.w / 2 + 4.6).x, z: dockAt(-4, DOCK.w / 2 + 4.6).z, ry: (228 / 180) * Math.PI },
  // the conference: the speaker's podium, the audience seats and the coffee bar
  { id: 'podium', kind: 'play' as const, x: CONF_PODIUM.x, z: CONF_PODIUM.z, ry: 0 },
  // step into the Thai boxing ring (red corner) to take on an opponent
  { id: 'ringmt', kind: 'play' as const, x: MUAY_RING.x - 1.6, z: MUAY_RING.z, ry: Math.PI / 2 },
  { id: 'ringmt2', kind: 'play' as const, x: MUAY_RING.x + 1.6, z: MUAY_RING.z, ry: -Math.PI / 2 }, // blue corner: wait here for a player to take the red
  // the foot of each bouldering wall, facing it
  // (a chick is about 1 m round, so it stands 1.25 m out from the wall's face at its middle's height)
  ...BOULDER.walls.map((w, i) => ({ id: `boulder${i}`, kind: 'play' as const, x: w.x, z: BOULDER.baseZ + 1.25 + Math.max(0, 1.1 * Math.tan(w.angle)), ry: Math.PI })),
  ...FISH_SPOTS.map((f) => ({ id: f.id, kind: 'fish' as const, x: f.x, z: f.z, ry: f.ry })),
  ...CONF_SEATS.map((s, i) => ({ id: `conf${i}`, kind: 'sit' as const, x: s.x, z: s.z, ry: Math.PI })),
  ...LIB_SEATS.map((s, i) => ({ id: `lib${i}`, kind: 'sit' as const, x: s.x, z: s.z, ry: s.ry })),
  ...LIB_BEANBAGS.map((s, i) => ({ id: `bean${i}`, kind: 'sit' as const, x: s.x, z: s.z, ry: s.ry })),
  // 啾早餐: the stools either side of its four tables (see interiors.ts), facing the table
  ...(() => {
    const r = SHOP_ROOMS.find((q) => q.id === 'breakfast')!;
    return [[-4, 1.2], [4, 1.2], [-4, -1.6], [4, -1.6]].flatMap(([tx, tz], i) => [-1, 1].map((sd) => ({ id: `bf${i}${sd < 0 ? 'a' : 'b'}`, kind: 'sit' as const, x: r.x + tx + sd * 0.85, z: r.z + tz, ry: sd < 0 ? Math.PI / 2 : -Math.PI / 2 })));
  })(),
  { id: 'libdesk', kind: 'shop' as const, x: LIB_DESK.x, z: LIB_DESK.z + 1.4, ry: Math.PI },
  // the beer garden: order at the bar (facing it, on the deck), sit on a bench at a picnic table
  { id: 'beer', kind: 'shop' as const, ...beerAt(0, -3.5), ry: BEER.ry + Math.PI },
  ...BEER_TABLES.flatMap((t, i) => [-1, 1].flatMap((side) => [-0.6, 0.6].map((dx, k) => ({ id: `beer${i}${side < 0 ? 'a' : 'b'}${k}`, kind: 'sit' as const, ...beerAt(t.x + dx, t.z + side * 1.05), ry: BEER.ry + (side < 0 ? 0 : Math.PI) })))),
  // the gossip pavilion: the aunties' tea and seeds by their bench, four stone stools round the table
  { id: 'gossip', kind: 'shop' as const, ...gossipAt(0, GOSSIP_BENCH - 1.15), ry: GOSSIP.ry },
  ...[0, 1, 2, 3].map((k) => { const a = Math.PI / 4 + (k * Math.PI) / 2, lx = Math.sin(a) * GOSSIP_STOOL, lz = Math.cos(a) * GOSSIP_STOOL; return { id: `gos${k}`, kind: 'sit' as const, ...gossipAt(lx, lz), ry: GOSSIP.ry + Math.atan2(-lx, -lz) }; }),
  // two seats on each side bench (the back one is the aunties'), facing into the pavilion
  ...[0, 1, 3, 4].flatMap((k) => [-0.85, 0.85].map((u, j) => {
    const m = ((k + 1) * Math.PI) / 3, d = GOSSIP_BENCH - 0.12, lx = Math.sin(m) * d + Math.cos(m) * u, lz = Math.cos(m) * d - Math.sin(m) * u;
    return { id: `gosb${k}${j}`, kind: 'sit' as const, ...gossipAt(lx, lz), ry: GOSSIP.ry + Math.atan2(-lx, -lz) };
  })),
  { id: 'confcafe', kind: 'shop' as const, x: CONF_HALL.x + CONF_HALL.w / 2 - 3, z: CONF_HALL.z + CONF_HALL.d / 2 - 4.6, ry: Math.PI / 2 },
  // the drinks machine in the sports centre lobby (it stands in the back-right corner, facing the room)
  { id: 'gymvend', kind: 'shop' as const, x: gymFloor('gym0').x + gymFloor('gym0').w / 2 - 1.2, z: gymFloor('gym0').z - gymFloor('gym0').d / 2 + 2.4, ry: Math.PI },
  // stand in front of a vending machine, facing it
  ...VENDING.map((v, i) => ({ id: `vend${i}`, kind: 'shop' as const, x: v.x + Math.sin(v.ry) * 1.3, z: v.z + Math.cos(v.ry) * 1.3, ry: v.ry + Math.PI })),
  { id: 'throne', kind: 'sit', x: HALL.x, z: HALL.z - HALL.d / 2 + 3.2, ry: 0 },
  ...SCOOTERS.map((sc) => ({ id: sc.id, kind: 'drive' as const, x: sc.x, z: sc.z, ry: sc.ry })),
  ...STREET_CARS.map((c) => ({ id: c.id, kind: 'drive' as const, x: c.x, z: c.z, ry: c.ry })),
  ...TRAM_STATIONS.map((st) => ({ id: st.id, kind: 'ride' as const, x: st.x, z: st.z, ry: st.a + Math.PI, seats: TRAM.cars * TRAM.seatsPerCar - TRAM.seatsPerCar, pool: 'tram' })),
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
  if (ride === 'tram') {
    // passenger cars are 1 and 2 (car 0 is the chick engine); three seats each
    const car = 1 + Math.floor(i / TRAM.seatsPerCar), slot = (i % TRAM.seatsPerCar) - 1;
    const p = tramPoint(t, car, slot * 1.15);
    return { x: p.x, y: 0.68, z: p.z, ry: p.ry }; // on the bench seats
  }
  if (ride === 'banana') {
    // five riders astride the banana, nose first
    const p = bananaPose(t), fx = Math.sin(p.ry), fz = Math.cos(p.ry), back = 1.0 + i * 0.85;
    return { x: p.x - fx * back, z: p.z - fz * back, y: -0.12 + Math.sin(t * 3 + i) * (p.moving ? 0.08 : 0.03), ry: p.ry }; // astride the tube
  }
  if (ride === 'carousel') {
    const a = (i / 8) * Math.PI * 2 + (t / CAROUSEL.period) * Math.PI * 2;
    const R = CAROUSEL.r - 1.3;
    return {
      x: CAROUSEL.x + Math.sin(a) * R, z: CAROUSEL.z + Math.cos(a) * R,
      y: 1.1 + 0.18 * Math.sin(t * 2.2 + i * 1.3), ry: a + Math.PI / 2, // the horses' hooves stay above the floor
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
  return [...PATHS, ...ROADS].some(([ax, az, bx, bz, w]) => distToSegment(x, z, ax, az, bx, bz) < w / 2 + pad);
}
export function inZone(x: number, z: number, pad = 0) {
  return ZONES.some((zn) => Math.hypot(x - zn.x, z - zn.z) < zn.r + pad) || PAVED.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + pad);
}

export const TREES: { x: number; z: number; s: number }[] = (() => {
  let seed = 20251;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const out: { x: number; z: number; s: number }[] = [];
  for (let tries = 0; out.length < 210 && tries < 12000; tries++) {
    const a = rnd() * Math.PI * 2, r = 8 + rnd() * (ISLAND_RADIUS - 12);
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (inZone(x, z, 2) || onPath(x, z, 2)) continue;
    if (Math.abs(Math.hypot(x, z) - TRAM.r) < 4) continue; // keep the track clear
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < 4)) continue;
    out.push({ x, z, s: 0.9 + rnd() * 0.7 });
  }
  return out;
})();

// Circles you cannot walk through.
export const OBSTACLES: { x: number; z: number; r: number }[] = [
  { x: 0, z: 0, r: 2.9 }, // fountain (its basin; the step round it is walkable)
  { x: CASTLE.x, z: CASTLE.z - 0.5, r: 5.6 },
  { x: DRINK_SHOP.x + 0.2, z: DRINK_SHOP.z, r: 1.7 },
  { x: WAFFLE_STAND.x + 0.2, z: WAFFLE_STAND.z, r: 1.7 },
  { x: STAGE.x - 1.4, z: STAGE.z, r: 0.95 }, // drum kit
  { x: STAGE.x - 0.5, z: STAGE.z - 2.6, r: 0.5 }, // keyboard
  ...MEETINGS.map((m) => ({ x: m.x, z: m.z, r: 1.3 })),
  ...VENDING.flatMap((v) => [{ x: v.x, z: v.z, r: 0.75 }, { x: v.x + Math.cos(v.ry) * 0.95 + Math.sin(v.ry) * 0.12, z: v.z - Math.sin(v.ry) * 0.95 + Math.cos(v.ry) * 0.12, r: 0.3 }]), // and its recycling bin
  { x: CAROUSEL.x, z: CAROUSEL.z, r: CAROUSEL.r + 0.3 },
  ...[-1, 1].map((s) => ({ x: WHEEL.x + Math.cos(wheelFace) * s * 3.2, z: WHEEL.z - Math.sin(wheelFace) * s * 3.2, r: 0.9 })),
  ...[-1, 1].map((s) => ({ x: GATE.x + s * 5, z: GATE.z, r: 1.4 })),
  ...CAFE_TABLES.map((t) => ({ x: t.x, z: t.z, r: 0.45 })),
  ...NESTS.map((n) => ({ x: n.x, z: n.z, r: 0.9 })),
  ...CUSHIONS.map((c) => ({ x: c.x, z: c.z, r: 0.8 })),
  ...CINEMA_SEATS.map((s) => ({ x: s.x, z: s.z - 0.55, r: 0.45 })),
  ...[-1, 1].map((s) => ({ x: CINEMA.x + s * (CINEMA.w / 2 + 0.3), z: CINEMA.screenZ, r: 0.6 })), // screen legs
  { x: PROJECTOR.x, z: PROJECTOR.z, r: 0.6 }, // projector
  ...[-1, 1].map((s) => ({ x: VOLLEY.x, z: VOLLEY.z + s * (VOLLEY.w + 0.7), r: 0.35 })), // net posts
  ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.55 * t.s })),
];

/**
 * Park benches along the paths: every so often, on alternating sides, facing the path, clear of
 * trees, rides, shops and the tram line. Each seats two (spots `bench{n}a` / `bench{n}b`).
 */
// the exchange's forecourt and the short path to it from the main road: added after the trees are
// planted (so every other tree stays where it was); the few standing there make way
ZONES.push({ id: 'exchange', name: '小雞證券交易所', x: EXCH.x - 2, z: EXCH.z, r: 13.5, floor: '#e9e4dc' }); // (it lays a square forecourt inside this, exchangebldg.ts)
PATHS.push([1.6, EXCH.z, EXCH.x - EXCH.d / 2 - 2.5, EXCH.z, 3.2]);
for (let i = TREES.length - 1; i >= 0; i--) { const t = TREES[i]; if (inZone(t.x, t.z, 2) || onPath(t.x, t.z, 2)) TREES.splice(i, 1); }

export const BENCHES: { x: number; z: number; ry: number }[] = (() => {
  const out: { x: number; z: number; ry: number }[] = [];
  let side = 1;
  for (const [ax, az, bx, bz, w] of PATHS) {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 14) continue;
    const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux;
    for (let t = 7; t < len - 6; t += 13) {
      side = -side;
      const x = ax + ux * t + nx * side * (w / 2 + 1.2), z = az + uz * t + nz * side * (w / 2 + 1.2);
      const r = Math.hypot(x, z);
      if (r > WALK_RADIUS - 3 || Math.abs(r - TRAM.r) < 3.5 || inZone(x, z, 0.5) || onPath(x, z, 0.3)) continue;
      if (OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.6)) continue;
      if (SPOTS.some((sp) => Math.hypot(sp.x - x, sp.z - z) < 2.6)) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 7)) continue;
      if (Math.abs(Math.abs(x) - 3.7) < 1.2 && z > 10 && z < 34) continue; // the main street's lamp posts
      if (Math.hypot(x + 29.2, z + 40) < 7.5) continue; // the shrine's torii approach has stone railings instead
      out.push({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, ry: Math.atan2(-nx * side, -nz * side) });
    }
  }
  return out;
})();
BENCHES.forEach((b, i) => {
  // a seat at each end of the bench, and the bench itself to bump into behind them
  const ax = Math.cos(b.ry), az = -Math.sin(b.ry); // along the bench
  for (const [k, s] of [['a', -1], ['b', 1]] as const) {
    const sp: Spot = { id: `bench${i}${k}`, kind: 'sit', x: b.x + ax * s * 0.55, z: b.z + az * s * 0.55, ry: b.ry };
    SPOTS.push(sp); SPOT_BY_ID[sp.id] = sp;
  }
  OBSTACLES.push({ x: b.x - Math.sin(b.ry) * 0.45, z: b.z - Math.cos(b.ry) * 0.45, r: 0.35 });
});

export function groundHeight(x: number, z: number): number {
  // up on the boxing rings' canvas, wherever you stand inside the ropes
  const r = MUAY_RING; if (Math.abs(x - r.x) < r.size / 2 + 0.4 && Math.abs(z - r.z) < r.size / 2 + 0.4) return r.h + 0.005;
  const m = BOULDER.mats; if (x > m.x0 && x < m.x1 && z > m.z0 && z < m.z1) return m.h; // on the crash mats
  // the skate park's ramps, funbox and ledge
  if (Math.abs(x - SKATE.x) < 12 && Math.abs(z - SKATE.z) < 12) { const L = skateLocal(x, z), h = skateHeight(L.lx, L.lz); if (h !== null) return h; }
  // the bridge out to 小雞村
  if (onBridge(x, z)) return bridgeY(x);
  // the fishing pier's planks
  if (onDock(x, z)) return 0.06;
  // the boarding jetties' plank decks (7 m out from the shore, 2.4 m wide)
  for (const [b, len] of [[BANANA_BOARD, BANANA_JETTY.r1 - BANANA_JETTY.r0], [SWAN_BOARD, SWAN_JETTY.r1 - SWAN_JETTY.r0]] as const) { const dx = x - b.x, dz = z - b.z, along = dx * wfOut.x + dz * wfOut.z, side = dx * wfSide.x + dz * wfSide.z; if (Math.abs(side) < 1.2 && along > -0.5 && along < len - 0.5) return 0.345; }
  // the Ferris wheel's stone plinth (8.2 × 3.2 m, 0.4 m high, turned to face the boarding spot)
  { const a = SPOT_BY_ID.wheel?.ry ?? 0, dx = x - WHEEL.x, dz = z - WHEEL.z, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a);
    if (Math.abs(lx) < 4.1 && Math.abs(lz) < 1.6) return 0.4; }
  // up the beach slide's stairs, and on its deck
  { const S = SEA_SLIDE, { lx, lz } = slideLocal(x, z);
    if (Math.abs(lx) < S.deck && Math.abs(lz) < S.deck) return S.top + 0.08;
    if (lx >= S.deck && lx < S.deck + S.run && Math.abs(lz) < S.stairW) return S.top * (1 - (lx - S.deck) / S.run); }
  // the gossip pavilion's round stone platform and the step ring round it
  { const d = Math.hypot(x - GOSSIP.x, z - GOSSIP.z); if (d < GOSSIP_PLAT) return 0.18; if (d < GOSSIP_STEP) return 0.09; }
  // the throne's dais and the step in front of it
  { const T = THRONE_DAIS;
    if (x > T.x0 && x < T.x1 && z > T.z0 && z < T.z1) return T.h;
    if (Math.abs(x - (T.x0 + T.x1) / 2) < T.stepW / 2 && z >= T.z1 && z < T.z1 + T.stepD) return T.h / 2; }
  // the conference stage, and its steps
  { const S = CONF_STAGE;
    if (x > S.x0 && x < S.x1 && z > S.z0 && z < S.z1) return S.h;
    if (z >= S.z1 && z < S.z1 + S.stepD && S.steps.some((sx) => Math.abs(x - sx) < S.stepW / 2)) return S.h * (1 - Math.floor(((z - S.z1) / S.stepD) * 3) / 3); }
  // the pool slide's stairs and deck (5F, a room far out over the sea)
  { const S = SLIDE;
    if (x > S.x0 && x < S.x1 && z > S.z0 && z < S.z1) return S.top + 0.08;
    if (x > S.footX && x <= S.x0 && z > S.stairZ0 && z < S.stairZ1) return S.top * (x - S.footX) / S.run; }
  return Math.hypot(x - STAGE.x, z - STAGE.z) < STAGE.r ? STAGE.h : 0;
}

/** New chicks appear just inside the gate, facing the castle. */
export function randomSpawn(): { x: number; z: number; ry: number } {
  // just outside the gate, facing it, so you arrive looking at the park's name and walk in
  return { x: (Math.random() - 0.5) * 3, z: GATE.z + 6 + Math.random() * 2, ry: Math.PI };
}

// ---------------------------------------------------------------------------
// Picnic mats: anyone can spread one on the grass. It belongs to its owner and
// is folded away when they leave. Four friends can sit on it and share the basket.
// ---------------------------------------------------------------------------
export interface Mat { x: number; z: number; ry: number; c: number }
/** something you've put down: what, where (y: the surface it's on), which way, and how much is eaten */
export interface Put { item: string; x: number; z: number; y: number; ry: number; b: number }
/** things that are only lent (they go back where they came from), so can't be left lying about */
/** what things cost in 零用錢, about what they'd cost in a Taiwanese shop or night market (NT$).
 *  Borrowed things (LENT), the fridge and shelf at home and a picnic basket are free; the night
 *  market's games charge for a go (GAME_FEE) and the prize comes with it */
export const ITEM_PRICE: Record<string, number> = {
  boba: 60, mango: 75, corn: 55, pudding: 65, cloud: 70, blacktea: 45, lemonade: 50, coffee: 55, greentea: 25, milk: 30, soymilk: 25,
  sportsdrink: 30, water: 20, juicebox: 15, canmilktea: 25, beer: 120, nabeer: 80, cocktail: 150, plumwine: 130, oolong: 40, ricemilk: 25, bigmilktea: 30,
  waffle: 80, chocowaffle: 90, chickcake: 50, flan: 45, qqballs: 40, grilledcorn: 60, tanghulu: 50, cottoncandy: 40, scallion: 45, icecream: 35,
  onigiri: 35, toast: 30, pineapplebun: 35, sandwich: 40, bunnyapple: 30, chips: 35, cookies: 30, danbing: 40, turnipcake: 35, ironnoodle: 75,
  porkburger: 60, purplerice: 45, cupnoodle: 30, teaegg: 12, edamame: 60, seeds: 50, bouquet: 150,
};
export const GAME_FEE: Record<string, number> = { 'nm-balloon': 50, 'nm-fish': 30 };
/** the convenience store's fridge and shelf: take it now, pay at the counter */
export const PAY_AT_COUNTER = ['storefridge', 'storeshelf'];
export const LENT = ['book', 'racket', 'paddle', 'paper', 'parcel']; // (and an errand's parcel: it's someone else's)
export const MAT = { w: 3.6, d: 3.0, max: 12, colors: ['#ff6b6b', '#5b8def', '#4fbf6a', '#ff8fb1'], ahead: 2.4 };
const MAT_SEATS = [[-0.85, -1.05], [0.85, -1.05], [-0.85, 1.05], [0.85, 1.05]];
/** where the four sitters go, each facing the middle of the mat */
export function matSeats(m: Mat) {
  const c = Math.cos(m.ry), s = Math.sin(m.ry);
  return MAT_SEATS.map(([lx, lz]) => {
    const x = m.x + lx * c + lz * s, z = m.z - lx * s + lz * c;
    return { x, z, ry: Math.atan2(m.x - x, m.z - z) + (lx < 0 ? -0.35 : 0.35) * (lz < 0 ? 1 : -1) };
  });
}
/** "mat:<owner>:<seat>" */
export function parseMatSeat(id: string | null | undefined): { owner: string; k: number } | null {
  const m = /^mat:([a-z0-9]{1,16}):([0-3])$/.exec(id ?? '');
  return m ? { owner: m[1], k: Number(m[2]) } : null;
}
const MAT_OK_ZONES = new Set(['nap', 'beach', 'cinema']);
/** Why a mat can't go here (or null if it can). Keeps mats off paths, rides, shops and each other. */
export function matProblem(x: number, z: number, others: Mat[]): string | null {
  if (others.length >= MAT.max) return '這座島的野餐墊太多了，跟朋友一起坐吧';
  if (Math.hypot(x, z) > WALK_RADIUS - 3 || inHall(x, z)) return '這裡不能鋪喔';
  if (Math.abs(Math.hypot(x, z) - TRAM.r) < 3.5) return '電車軌道旁邊不能鋪喔';
  if (ZONES.some((zn) => !MAT_OK_ZONES.has(zn.id) && Math.hypot(x - zn.x, z - zn.z) < zn.r + 1)) return '這裡人來人往，找塊草地吧';
  if (onPath(x, z, 1.4)) return '不要擋到步道喔，往草地走一點';
  if (OBSTACLES.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 1.5)) return '這裡太擠了，換個空曠的地方吧';
  if (SPOTS.some((sp) => Math.hypot(x - sp.x, z - sp.z) < 2.6)) return '這裡太擠了，換個空曠的地方吧';
  if (others.some((m) => Math.hypot(x - m.x, z - m.z) < 4.2)) return '旁邊已經有野餐墊了';
  return null;
}

// ---- 小雞跑腿: errands from the board at the car park. A shop has something ready at its door;
// take it to someone across the island (a building's front desk, or one of the residents) before
// time runs out. Pay goes up with the distance, with a bonus for getting there quickly; the server
// checks you were really at each end, and how many you can run in a day.
/** the notice board, at the car park's way in (facing whoever walks down from the street) */
export const JOB_BOARD = { x: CARPARK.x - 5.3, z: TOWN.crossZ + 0.9, ry: Math.PI };
// (an old-street shop hands it over at the kerb in front of it, out from under the arcade: where you'd pull up)
const townShop = (id: string) => { const t = TOWN_SHOPS.find((s) => s.id === id)!; return { x: t.street, z: t.side * (TOWN.road / 2 + 0.9) }; };
const spotAt = (id: string) => { const s = SPOT_BY_ID[id]; return { x: s.x, z: s.z }; };
/** where you collect: outside each shop, where its staff hand it over (r: how close counts) */
export const JOB_PICKUPS = [
  { id: 'breakfast', name: '啾早餐', goods: '蛋餅和豆漿', icon: '🥞', ...townShop('breakfast') },
  { id: 'bakery', name: '雞仔麵包店', goods: '一袋剛出爐的麵包', icon: '🍞', ...townShop('bakery') },
  { id: 'florist', name: '小花花店', goods: '一束花', icon: '💐', ...townShop('florist') },
  { id: 'store', name: '啾啾便利商店', goods: '咖啡和報紙', icon: '☕', ...townShop('store') },
  { id: 'drink', name: '啾啾茶飲', goods: '六杯珍珠奶茶', icon: '🧋', ...spotAt('drink') },
  { id: 'waffle', name: '啾啾鬆餅', goods: '一盒鬆餅', icon: '🧇', ...spotAt('waffle') },
  { id: 'scallion', name: '夜市蔥抓餅攤', goods: '三份蔥抓餅', icon: '🫓', ...spotAt('nm-scallion') },
].map((p) => ({ ...p, r: 3.2 }));
/** who it's for, and where they are (the residents wander a little round their own spot) */
export const JOB_DROPS = [
  { id: 'lib', name: '啾啾圖書館櫃台', ...LIB_DOOR, r: 3.2 },
  { id: 'conf', name: '小雞開發者大會報到處', ...CONF_DOOR, r: 3.2 },
  { id: 'gym', name: '小雞運動中心櫃台', ...GYM_DOOR, r: 3.2 },
  { id: 'exch', name: '小雞證券交易所', ...EXCH_DOOR, r: 3.2 },
  { id: 'castle', name: '蛋殼城堡的守衛', ...CASTLE_DOOR, r: 3.2 },
  { id: 'ferry', name: '渡輪碼頭的船長', x: FERRY.main.head.x, z: FERRY.main.head.z, r: 3.5 },
  { id: 'beer', name: '海景啤酒花園', x: BEER.x, z: BEER.z, r: 4.5 },
  { id: 'gossip', name: '八卦涼亭的阿姨們', x: GOSSIP.x, z: GOSSIP.z, r: 4.5 },
  { id: 'dock', name: '釣魚碼頭的釣客', ...dockAt(-2), r: 3.5 },
  // (the residents: their homes and how far they stroll, as in npc.ts)
  { id: 'bear', name: '熊熊阿姨', x: 21, z: -5, r: 5 },
  { id: 'cat', name: '貓咪按摩師', x: 18.5, z: 18, r: 4.5 },
  { id: 'dog', name: '狗狗樂手', x: -19.5, z: 7, r: 4.5 },
  { id: 'panda', name: '貓熊爺爺', x: -16.5, z: 21.5, r: 4 },
  { id: 'chick', name: '小雞站長', x: 3.5, z: 26, r: 4.5 },
  { id: 'hug', name: '抱抱貓', x: -5.5, z: -6, r: 6.5 },
];
export const JOB = {
  perDay: 10, // errands a day for each player
  offers: 3, // on the board at a time
  window: 10 * 60_000, // the board's errands change every 10 minutes
  maxSpeed: 16, // m/s, as the crow flies: faster than anyone gets anywhere (a car flat out is 19, but the way round is longer)
  maxPay: 6000,
};
export interface JobDef { id: string; from: (typeof JOB_PICKUPS)[number]; to: (typeof JOB_DROPS)[number]; dist: number; pay: number; limit: number; fast: number }
/** an errand by its id ("pickup>drop"): how far, what it pays, the time allowed and the time for the bonus (s) */
export function jobDef(id: string): JobDef | null {
  const [a, b] = String(id).split('>'), from = JOB_PICKUPS.find((p) => p.id === a), to = JOB_DROPS.find((d) => d.id === b);
  if (!from || !to) return null;
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  return { id: `${from.id}>${to.id}`, from, to, dist, pay: Math.min(JOB.maxPay, Math.round((600 + dist * 28) / 100) * 100), limit: Math.round(dist / 2.2 + 60), fast: Math.round(dist / 7 + 15) };
}
/** the errands on the board for someone, this window: picked by a hash of who and when, far enough to be worth it */
export function jobOffers(who: string, now: number): string[] {
  const w = Math.floor(now / JOB.window);
  let h = 2166136261; for (const ch of `${who}:${w}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  const out: string[] = [];
  for (let k = 0; k < 60 && out.length < JOB.offers; k++) {
    const a = JOB_PICKUPS[Math.floor(rnd() * JOB_PICKUPS.length)], b = JOB_DROPS[Math.floor(rnd() * JOB_DROPS.length)];
    const id = `${a.id}>${b.id}`, d = jobDef(id)!;
    if (d.dist > 35 && !out.includes(id) && !out.some((o) => o.startsWith(`${a.id}>`))) out.push(id);
  }
  return out;
}

// ---- the town's traffic: a few cars that run up and down the cross street, turning round in the
// car park at the south end and round a little turning circle at the north end, keeping to the
// right, stopping at the crossing's lights and for anyone in the road
export const TRAFFIC_CARS = [
  { id: 'tr0', name: '', body: '#2d4f8f', trim: '#e9e4d8', no: 0, plate: 'TPE-5168', driver: { species: 'dog', style: 'mochi', color: '#e9a15b' } },
  { id: 'tr1', name: '', body: '#ece6d8', trim: '#2b2d33', no: 0, plate: 'KHH-7749', driver: { species: 'cat', style: 'fluffy', color: '#c9ccd6' } },
  { id: 'tr2', name: '', body: '#7b2f45', trim: '#f4efe2', no: 0, plate: 'TXG-2266', driver: { species: 'bear', style: 'egg', color: '#b07a4a' } },
];
/** the way round, keeping right (north is -z): up the east side of the cross street, round the
 *  turning circle, down the west side, and round the car park's aisle back to the start */
export const TRAFFIC_ROUTE: [number, number][] = (() => {
  const X = TOWN.crossX, T = TURN_CIRCLE, up = X + 1.5, down = X - 1.5, R = 3.4;
  const round: [number, number][] = [0.15, 0.5, 0.85, 1.2, 1.45].map((u) => { const a = -u * Math.PI; return [T.x + Math.cos(a) * R, T.z + Math.sin(a) * R] as [number, number]; });
  return [
    [up, 29], [up, 12], [up, -12], [up, -27.5],
    [T.x + R * 0.92, T.z + 1.6], ...round,
    [down, -28.5], [down, -12], [down, 12], [down, 29],
    [X - 2.8, 33], [X - 1.2, 36.6], [X + 2.0, 36.8], [X + 3.0, 33.6], [up, 30.8],
  ];
})();
export const TRAFFIC = { speed: 7, stopFront: TOWN.road / 2 + 1.1 };
/** the crossing's lights, on the shared clock: 0 green, 1 yellow, 2 red, for the main road and the
 *  cross street (a 24 s cycle with a moment of red both ways between them) */
export function trafficPhase(ms: number) {
  const t = (ms / 1000) % 24;
  return { main: t < 8 ? 0 : t < 10 ? 1 : 2, cross: t >= 12 && t < 20 ? 0 : t >= 20 && t < 22 ? 1 : 2 } as { main: 0 | 1 | 2; cross: 0 | 1 | 2 };
}

/** 島上時間表: what happens at set times each day (Taiwan time), the same for everyone, worked out
 *  from the clock (nothing runs on the server for it). `from`/`to` are minutes after midnight */
export const ISLAND_EVENTS = [
  { id: 'breakfast', from: 7 * 60, to: 10 * 60, icon: '☀️', name: '早餐時段', desc: '啾早餐全部 8 折', where: () => shopDoor(TOWN_SHOPS.find((t) => t.id === 'breakfast')!) },
  { id: 'swimgold', from: 16 * 60, to: 17 * 60, icon: '🏊', name: '海泳賽獎金時段', desc: '這時候游完海泳賽，多拿 800 零用錢（每天一次）', where: () => swimAt(SWIM_RACE.tent.r, SWIM_RACE.tent.l) },
  { id: 'fishrush', from: 17 * 60, to: 18 * 60 + 30, icon: '🎣', name: '黃昏魚汛', desc: '稀有的魚比較容易上鉤', where: () => ({ x: FISH_SPOTS[0].x, z: FISH_SPOTS[0].z }) },
  { id: 'fireworks', from: 20 * 60, to: 20 * 60 + 15, icon: '🎆', name: '夜市煙火', desc: '夜市上空放煙火，找個好位置看', where: () => ({ x: (NIGHT_MARKET.x0 + NIGHT_MARKET.x1) / 2, z: NIGHT_MARKET.z }) },
  { id: 'nightrace', from: 21 * 60, to: 22 * 60, icon: '🏁', name: '夜間賽車', desc: '這時候跑完賽車，多拿 800 零用錢（每天一次）', where: () => RACE_STOP },
] as const;
export type EventId = (typeof ISLAND_EVENTS)[number]['id'];
export const EVENT_PAY = 800;
/** minutes after midnight in Taiwan */
export const twMinute = (ms: number) => Math.floor((((ms / 1000 + 8 * 3600) % 86400) + 86400) % 86400 / 60);
export const eventOn = (id: EventId, minute: number) => ISLAND_EVENTS.some((e) => e.id === id && minute >= e.from && minute < e.to);

/** the park's residents (npc.ts draws them): where each lives and how far it wanders, and what it
 *  might ask you to bring it (one of these, some days). The island checks a hand-over by these */
export const NPC_HOMES = {
  bear: { name: '熊熊阿姨', x: 21, z: -5, roam: 2.5, wants: ['teaegg', 'pineapplebun', 'scallion'] },
  cat: { name: '貓咪按摩師', x: 18.5, z: 18, roam: 2, wants: ['oolong', 'lemonade', 'milk'] },
  dog: { name: '狗狗樂手', x: -19.5, z: 7, roam: 2, wants: ['sportsdrink', 'boba', 'bigmilktea'] },
  panda: { name: '貓熊爺爺', x: -16.5, z: 21.5, roam: 1.5, wants: ['seeds', 'oolong', 'turnipcake'] },
  chick: { name: '小雞站長', x: 3.5, z: 26, roam: 2, wants: ['onigiri', 'coffee', 'danbing'] },
  hug: { name: '抱抱貓', x: -5.5, z: -6, roam: 4, wants: ['cottoncandy', 'icecream', 'bouquet'] },
} as const;
export type NpcId = keyof typeof NPC_HOMES;
export const NPC_ASK = { perDay: 2, pay: 1200 };
/** today's requests for a player: two residents, each wanting one thing */
export function npcAsksFor(key: string, day: string): { id: NpcId; item: string }[] {
  const ids = Object.keys(NPC_HOMES) as NpcId[];
  let h = 2166136261; for (const ch of `npc|${key}|${day}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const out: { id: NpcId; item: string }[] = [];
  while (out.length < NPC_ASK.perDay) {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; const id = ids[h % ids.length];
    if (out.some((o) => o.id === id)) continue;
    h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; const w = NPC_HOMES[id].wants; out.push({ id, item: w[h % w.length] });
  }
  return out;
}
