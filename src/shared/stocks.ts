// 小雞證券交易所: real Taiwan stocks, played the day after. Each trading afternoon the server
// takes the day's real open, high, low and close from the Taiwan Stock Exchange's open data; on
// the next trading day, from 9:00 to 13:30, the price moves every 15 seconds along a path that
// opens at that real open, touches its real high and low and ends at its real close. The path is
// worked out the same way on every phone and on the server, so nothing needs to be sent to show
// a price, and the server can check the price of every trade. Taiwan's rules: a lot (張) is 1,000
// shares and odd lots (零股) are allowed, prices move in Taiwan's tick sizes, at most 10% from the
// previous close, a 0.1425% fee each way (20 at least) and 0.3% tax when you sell (0.1% for ETFs).
// Play money (啾幣) only: nothing here can be bought with, or turned into, real money.

/** `yld`: the yearly dividend, as a share of the price (paid a week's worth each Monday in the game) */
export interface StockDef { code: string; name: string; etf?: boolean; tag: string; yld: number }
/** the well-known ones: the big names, banks, food, shipping, the old industries, and the popular ETFs */
export const STOCKS: StockDef[] = [
  { code: '0050', name: '元大台灣50', etf: true, tag: 'ETF', yld: 0.03 },
  { code: '0056', name: '元大高股息', etf: true, tag: 'ETF', yld: 0.07 },
  { code: '2330', name: '台積電', tag: '半導體', yld: 0.015 },
  { code: '2454', name: '聯發科', tag: '半導體', yld: 0.04 },
  { code: '2303', name: '聯電', tag: '半導體', yld: 0.05 },
  { code: '3711', name: '日月光投控', tag: '半導體', yld: 0.035 },
  { code: '2317', name: '鴻海', tag: '電子', yld: 0.03 },
  { code: '2308', name: '台達電', tag: '電子', yld: 0.02 },
  { code: '2382', name: '廣達', tag: '電腦', yld: 0.03 },
  { code: '2357', name: '華碩', tag: '電腦', yld: 0.04 },
  { code: '2412', name: '中華電', tag: '電信', yld: 0.04 },
  { code: '2881', name: '富邦金', tag: '金融', yld: 0.045 },
  { code: '2882', name: '國泰金', tag: '金融', yld: 0.04 },
  { code: '2891', name: '中信金', tag: '金融', yld: 0.05 },
  { code: '2886', name: '兆豐金', tag: '金融', yld: 0.05 },
  { code: '1301', name: '台塑', tag: '塑膠', yld: 0.02 },
  { code: '2002', name: '中鋼', tag: '鋼鐵', yld: 0.025 },
  { code: '1216', name: '統一', tag: '食品', yld: 0.03 },
  { code: '2912', name: '統一超', tag: '零售', yld: 0.03 },
  { code: '2603', name: '長榮', tag: '航運', yld: 0.08 },
  { code: '2609', name: '陽明', tag: '航運', yld: 0.08 },
  { code: '2207', name: '和泰車', tag: '汽車', yld: 0.03 },
  // more of the well-known names: popular ETFs, chips and computers, telecom, banks, the old
  // industries, shipping and airlines (all listed on the Taiwan Stock Exchange, so its daily data has them)
  { code: '006208', name: '富邦台50', etf: true, tag: 'ETF', yld: 0.03 },
  { code: '00878', name: '國泰永續高股息', etf: true, tag: 'ETF', yld: 0.065 },
  { code: '00919', name: '群益台灣精選高息', etf: true, tag: 'ETF', yld: 0.08 },
  { code: '00929', name: '復華台灣科技優息', etf: true, tag: 'ETF', yld: 0.07 },
  { code: '00713', name: '元大台灣高息低波', etf: true, tag: 'ETF', yld: 0.06 },
  { code: '3034', name: '聯詠', tag: '半導體', yld: 0.06 },
  { code: '2379', name: '瑞昱', tag: '半導體', yld: 0.04 },
  { code: '2408', name: '南亞科', tag: '半導體', yld: 0.01 },
  { code: '3008', name: '大立光', tag: '光學', yld: 0.025 },
  { code: '2327', name: '國巨', tag: '電子零件', yld: 0.03 },
  { code: '2345', name: '智邦', tag: '網通', yld: 0.02 },
  { code: '3231', name: '緯創', tag: '電腦', yld: 0.035 },
  { code: '2356', name: '英業達', tag: '電腦', yld: 0.04 },
  { code: '2376', name: '技嘉', tag: '電腦', yld: 0.04 },
  { code: '4938', name: '和碩', tag: '電子', yld: 0.06 },
  { code: '2353', name: '宏碁', tag: '電腦', yld: 0.04 },
  { code: '2301', name: '光寶科', tag: '電子', yld: 0.045 },
  { code: '2395', name: '研華', tag: '電腦', yld: 0.025 },
  { code: '3045', name: '台灣大', tag: '電信', yld: 0.045 },
  { code: '4904', name: '遠傳', tag: '電信', yld: 0.04 },
  { code: '2884', name: '玉山金', tag: '金融', yld: 0.045 },
  { code: '2885', name: '元大金', tag: '金融', yld: 0.045 },
  { code: '2892', name: '第一金', tag: '金融', yld: 0.045 },
  { code: '5880', name: '合庫金', tag: '金融', yld: 0.04 },
  { code: '2880', name: '華南金', tag: '金融', yld: 0.045 },
  { code: '1303', name: '南亞', tag: '塑膠', yld: 0.02 },
  { code: '6505', name: '台塑化', tag: '油電', yld: 0.02 },
  { code: '1101', name: '台泥', tag: '水泥', yld: 0.04 },
  { code: '1402', name: '遠東新', tag: '紡織', yld: 0.04 },
  { code: '1476', name: '儒鴻', tag: '紡織', yld: 0.03 },
  { code: '9910', name: '豐泰', tag: '鞋業', yld: 0.03 },
  { code: '2105', name: '正新', tag: '輪胎', yld: 0.035 },
  { code: '2615', name: '萬海', tag: '航運', yld: 0.06 },
  { code: '2618', name: '長榮航', tag: '航空', yld: 0.05 },
  { code: '2610', name: '華航', tag: '航空', yld: 0.03 },
  { code: '2633', name: '台灣高鐵', tag: '交通', yld: 0.03 },
];
export const STOCK_BY_CODE: Record<string, StockDef> = Object.fromEntries(STOCKS.map((s) => [s.code, s]));

/** one stock's real trading day: the close before it, then open, high, low, close, shares traded */
export interface Quote { p: number; o: number; h: number; l: number; c: number; v: number }
/** a real trading day (`date`), played back on `plays` (both Taiwan dates, YYYY-MM-DD) */
export interface MarketDay { date: string; plays: string; idx: { p: number; c: number } | null; q: Record<string, Quote> }

export const LOT = 1000;
export const FEE = 0.001425, FEE_MIN = 20, TAX = 0.003, TAX_ETF = 0.001;
export const START_CASH = 1_000_000;
/** the day's first visit to the exchange; the floor and the top-up of the weekly rescue */
/** reserved orders (預約單) one account may have waiting at once */
export const MAX_ORDERS = 5;
export const DAILY_GIFT = 10_000, RESCUE_BELOW = 100_000, RESCUE_TO = 300_000;
/** the game's weeks, Monday to Sunday (Taiwan dates), numbered from 1970 */
export const weekOf = (twDate: string) => Math.floor((Date.parse(`${twDate}T00:00:00Z`) / 86_400_000 + 3) / 7);
export const TICK_SEC = 15;
const OPEN = 9 * 3600, CLOSE = 13.5 * 3600, TICKS = (CLOSE - OPEN) / TICK_SEC; // 1080 moves a session

/** Taiwan time: the date (YYYY-MM-DD) and the seconds since midnight, from a clock in seconds */
export function twTime(nowSec: number) {
  const t = nowSec + 8 * 3600, day = Math.floor(t / 86400);
  return { date: new Date(day * 86400_000).toISOString().slice(0, 10), sec: t - day * 86400 };
}
/** the next weekday after a date (YYYY-MM-DD) */
export function nextWeekday(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

/** Taiwan's price steps (stocks; ETFs step 0.01 under 50 and 0.05 above) */
export function tickSize(p: number, etf = false) {
  if (etf) return p < 50 ? 0.01 : 0.05;
  return p < 10 ? 0.01 : p < 50 ? 0.05 : p < 100 ? 0.1 : p < 500 ? 0.5 : p < 1000 ? 1 : 5;
}
export function roundTick(p: number, etf = false, dir: 'near' | 'down' | 'up' = 'near') {
  const t = tickSize(p, etf), k = p / t, n = dir === 'down' ? Math.floor(k + 1e-9) : dir === 'up' ? Math.ceil(k - 1e-9) : Math.round(k);
  return Math.round(n * t * 100) / 100;
}
/** the highest and lowest a stock may trade today: 10% either side of the close before */
export const limitUp = (prev: number, etf = false) => roundTick(prev * 1.1, etf, 'down');
export const limitDown = (prev: number, etf = false) => roundTick(prev * 0.9, etf, 'up');

/** what a trade costs or brings in: the shares' value, the fee, the tax (selling), and the total */
export function tradeCost(side: 'buy' | 'sell', price: number, qty: number, etf = false) {
  const gross = Math.round(price * qty), fee = Math.max(FEE_MIN, Math.floor(gross * FEE)), tax = side === 'sell' ? Math.floor(gross * (etf ? TAX_ETF : TAX)) : 0;
  return { gross, fee, tax, total: side === 'buy' ? gross + fee : gross - fee - tax };
}

// a small seeded random number generator: the same seed gives the same path everywhere
function seeded(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
}

const paths = new Map<string, number[]>();
/**
 * The day's path, one price per 15 s from 9:00 (index 0, the open) to 13:30 (the close): through the
 * real high and low (low first on a day that rose, high first on one that fell), wandering between
 * them, always within that day's real range and on Taiwan's price steps.
 */
export function dayPath(day: MarketDay, code: string): number[] {
  const key = `${day.date}/${code}`, have = paths.get(key); if (have) return have;
  const q = day.q[code], etf = !!STOCK_BY_CODE[code]?.etf;
  if (!q) return [];
  const r = seeded(key), N = TICKS;
  const up = q.c >= q.o;
  const a = Math.round(N * (0.12 + r() * 0.3)), b = Math.round(N * (0.55 + r() * 0.33)); // when the two extremes come
  const pts: [number, number][] = [[0, q.o], [a, up ? q.l : q.h], [b, up ? q.h : q.l], [N, q.c]];
  const out = new Array<number>(N + 1), span = Math.max(q.h - q.l, q.c * 0.002);
  for (let k = 0; k < 3; k++) {
    const [i0, v0] = pts[k], [i1, v1] = pts[k + 1], n = i1 - i0;
    // a Brownian bridge: a random walk pinned at both ends, so each leg starts and ends where it must
    let w = 0; const walk: number[] = [0];
    for (let i = 1; i <= n; i++) { w += (r() - 0.5); walk.push(w); }
    for (let i = 0; i <= n; i++) {
      const u = n ? i / n : 1, bridge = walk[i] - u * walk[n];
      out[i0 + i] = v0 + (v1 - v0) * u + bridge * span * 0.045;
    }
  }
  for (let i = 0; i <= N; i++) out[i] = roundTick(Math.min(q.h, Math.max(q.l, out[i])), etf);
  for (const [i, v] of pts) out[i] = v; // exactly the real open, extremes and close
  paths.set(key, out);
  if (paths.size > 200) paths.delete(paths.keys().next().value!);
  return out;
}

/** where the market is: before the session (the close before), trading (the path), or closed */
export function phaseOf(day: MarketDay | null, nowSec: number): 'pre' | 'open' | 'closed' {
  if (!day) return 'closed';
  const { date, sec } = twTime(nowSec);
  if (date < day.plays || (date === day.plays && sec < OPEN)) return 'pre';
  if (date === day.plays && sec < CLOSE) return 'open';
  return 'closed';
}
/** which 15 s step of the session it is (0 at 9:00), during the session */
export const tickOf = (nowSec: number) => Math.max(0, Math.min(TICKS, Math.floor((twTime(nowSec).sec - OPEN) / TICK_SEC)));

/** a stock's price now; and the close before (昨收) it's measured against */
export function priceAt(day: MarketDay | null, code: string, nowSec: number): { price: number; prev: number } | null {
  const q = day?.q[code]; if (!day || !q) return null;
  const ph = phaseOf(day, nowSec);
  if (ph === 'pre') return { price: q.p, prev: q.p };
  if (ph === 'closed') return { price: q.c, prev: q.p };
  return { price: dayPath(day, code)[tickOf(nowSec)], prev: q.p };
}
/** today's prices so far (for the little chart), one per 15 s */
export function pathSoFar(day: MarketDay | null, code: string, nowSec: number) {
  if (!day?.q[code]) return [];
  const ph = phaseOf(day, nowSec);
  if (ph === 'pre') return [day.q[code].p];
  return dayPath(day, code).slice(0, ph === 'open' ? tickOf(nowSec) + 1 : TICKS + 1);
}
/** the weighted index (加權指數): from the close before to the real close, wandering a little */
export function indexAt(day: MarketDay | null, nowSec: number) {
  if (!day?.idx) return null;
  const { p, c } = day.idx, ph = phaseOf(day, nowSec);
  if (ph !== 'open') return { value: ph === 'pre' ? p : c, prev: p };
  const k = tickOf(nowSec), u = k / TICKS, r = seeded(`${day.date}/idx/${Math.floor(k / 4)}`);
  const wobble = Math.sin(u * Math.PI) * (r() - 0.5) * Math.abs(c - p) * 0.25 + Math.sin(u * 9 + 1) * Math.sin(u * Math.PI) * p * 0.0015;
  return { value: Math.round((p + (c - p) * u + wobble) * 100) / 100, prev: p };
}

/** the session times, for showing */
export const SESSION_TEXT = '09:00–13:30';
