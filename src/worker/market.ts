import { DurableObject } from 'cloudflare:workers';
import {
  DAILY_GIFT, RESCUE_BELOW, RESCUE_TO, weekOf, LOT, START_CASH, STOCKS, STOCK_BY_CODE, nextWeekday, phaseOf, priceAt, tradeCost, twTime, limitUp, limitDown, roundTick, MAX_ORDERS, dayPath, tickOf, TICK_SEC,
  type MarketDay, type Quote,
} from '../shared/stocks';
import { SAMPLE_DAY } from '../shared/stocks-sample';
import { EVENT_PAY, JOB, NPC_ASK, POCKET, QUEST, npcAsksFor, questsFor } from '../shared/constants';

// The stock exchange: one object for the whole game. It keeps the latest real trading day (taken
// from the Taiwan Stock Exchange's open data once each afternoon, by the scheduled task or, if that
// was missed, when someone next looks), every player's account (play money only), and the
// leaderboard of signed-in players. Nothing runs on its own between requests: prices come from the
// shared path on whoever asks, and each trade is checked and settled here, when it's made.

const TWSE = 'https://openapi.twse.com.tw/v1/exchangeReport';
const TRADE_GAP = 1500; // ms between one player's trades
const TRADES_PER_DAY = 300;
const MAX_QTY = 100 * LOT; // 100 lots a trade at most
const LB_SIZE = 50;

export interface Holding { q: number; cost: number }
export interface Fill { t: number; code: string; side: 'buy' | 'sell'; qty: number; price: number; total: number; pre?: boolean }
/** a reserved order (預約單), placed outside the session for the next one: filled at that session's
 *  opening price (at the limit or better, if it has one) when the account is next looked at */
export interface Order { id: string; code: string; side: 'buy' | 'sell'; qty: number; limit: number | null; for: string; at: number; /** a bid during the session (出價): from this 15 s step on, filled when the price reaches it */ tick?: number }
/** what became of a reserved order, told to you once */
export interface OrderNews { code: string; side: 'buy' | 'sell'; qty: number; ok: boolean; price?: number; why?: string; /** a bid during the session, not a reserved one */ bid?: boolean }
export interface Account {
  name: string; member: boolean; cash: number; spent?: number; pos: Record<string, Holding>; pl: number; n: number; day: string; dn: number; last: number; log: Fill[];
  /** the last day the daily gift was taken; the last week dividends were paid, and how much; the last week of a rescue */
  gift?: string; divWeek?: number; div?: number; divTotal?: number; rescueWeek?: number;
  orders?: Order[]; news?: OrderNews[];
  /** the last few reserved orders and what became of them, kept so you can look back */
  done?: (OrderNews & { for: string; t: number })[];
  /** 啾幣 given rather than earned (the daily gifts, rescue money), kept apart from profit and loss */
  bonus?: number;
  /** errands run today: the day, how many */
  jobDay?: string; jobN?: number;
  /** today's quests: the day, the ones done; the last day all were done, and how many days in a row */
  qDay?: string; qDone?: string[]; qLast?: string; qStreak?: number;
  /** 零用錢: the wallet for life on the island (errands and quests in, furniture out), apart from `cash` */
  life?: number; lifeSpent?: number;
  /** the island's timed events paid today: the day, which */
  evDay?: string; evDone?: string[];
  /** residents' requests: done today (the day, whose), and how many you've done for each, ever */
  npcDay?: string; npcDone?: string[]; npcF?: Record<string, number>;
}
interface Board { k: string; name: string; total: number; at: number }

const num = (s: unknown) => { const v = Number(String(s ?? '').replace(/,/g, '')); return Number.isFinite(v) ? v : NaN; };

export class Market extends DurableObject {
  private day: MarketDay | null = null;
  /** the day before this one, kept so a bid left open on it can still be settled */
  private prev: MarketDay | null = null;
  private lastTry = 0;

  private async load() {
    if (!this.day) { this.day = (await this.ctx.storage.get<MarketDay>('day')) ?? null; this.prev = (await this.ctx.storage.get<MarketDay>('prevDay')) ?? null; }
    return this.day;
  }

  /** the day being played (or the sample, before there's ever been one), fetching a new one if it's due */
  async market(now = Date.now()): Promise<{ day: MarketDay; sample: boolean }> {
    const day = await this.load(), tw = twTime(now / 1000);
    const weekday = new Date(`${tw.date}T00:00:00Z`).getUTCDay() % 6 !== 0;
    // due: there's none; or it's a weekday afternoon and today's close isn't in yet; or the day we
    // have was for an earlier date (a fetch missed)
    const due = !day || (weekday && tw.sec > 14.75 * 3600 && day.date < tw.date) || day.plays < tw.date || Object.keys(day.q).length < STOCKS.length * 0.8;
    if (due && now - this.lastTry > 15 * 60_000) {
      this.lastTry = now;
      if (!day) await this.refresh().catch(() => null); else this.ctx.waitUntil(this.refresh().catch(() => null));
    }
    const have = this.day;
    if (have) return { day: have, sample: false };
    // never fetched anything (or the exchange can't be reached): a real day, shown as an example
    return { day: { ...SAMPLE_DAY, plays: nextWeekday(tw.date) }, sample: true };
  }

  /** take the latest real trading day from the exchange; a newer one is played on the next session */
  async refresh(): Promise<string> {
    // (a plain request with no browser name is turned away by some servers: say who's asking)
    const headers = { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; ChickParkMarket/1.0)' };
    let status = 0;
    const get = (path: string) => fetch(`${TWSE}/${path}`, { headers }).then((r) => { if (path === 'STOCK_DAY_ALL') status = r.status; return r.ok ? r.json() : null; });
    let result: string;
    try {
      const [all, idx] = await Promise.all([get('STOCK_DAY_ALL') as Promise<Record<string, string>[] | null>, get('MI_INDEX').catch(() => null) as Promise<Record<string, string>[] | null>]);
      result = all ? await this.ingest(all, idx) : `exchange answered ${status || 'nothing'}`;
    } catch (e) { result = `fetch failed: ${String(e).slice(0, 80)}`; }
    // kept for the owner's dashboard: when it last tried and how it went
    await this.ctx.storage.put('lastRefresh', { at: Date.now(), result });
    return result;
  }
  /** a day's rows as the exchange publishes them (STOCK_DAY_ALL, MI_INDEX): from the fetch above, or
   *  handed in by the owner from the dashboard if the exchange couldn't be reached */
  async ingest(all: Record<string, string>[] | null, idx: Record<string, string>[] | null): Promise<string> {
    if (!Array.isArray(all) || !all.length) return 'no data';
    const roc = String(all[0].Date ?? ''); // 民國 date, e.g. 1151211
    if (!/^\d{7}$/.test(roc)) return 'bad date';
    const date = `${Number(roc.slice(0, 3)) + 1911}-${roc.slice(3, 5)}-${roc.slice(5, 7)}`;
    const have = await this.load();
    if (have && have.date > date) return 'up to date';
    if (have && have.date === date && Object.keys(have.q).length >= STOCKS.filter((x) => all.some((r) => String(r.Code) === x.code)).length) return 'up to date';
    const q: Record<string, Quote> = {};
    for (const row of all) {
      const def = STOCK_BY_CODE[String(row.Code)]; if (!def) continue;
      const c = num(row.ClosingPrice), ch = num(row.Change), o = num(row.OpeningPrice), h = num(row.HighestPrice), l = num(row.LowestPrice), v = num(row.TradeVolume);
      if (![c, ch, o, h, l].every(Number.isFinite) || !(c > 0 && o > 0 && l > 0 && h >= l)) continue; // no trades that day (prices show --)
      q[def.code] = { p: Math.round((c - ch) * 100) / 100, o, h, l, c, v: v || 0 };
    }
    if (Object.keys(q).length < 15) return 'too few'; // (a partial day is no use)
    const ix = Array.isArray(idx) ? idx.find((r) => r['指數'] === '發行量加權股價指數') : null;
    const ic = num(ix?.['收盤指數']), ip = num(ix?.['漲跌點數']), down = ix?.['漲跌'] === '-';
    // played on the next weekday that hasn't started yet
    if (have && have.date === date) { // the same day again, with stocks it didn't have: add them, keep everything else
      const merged: MarketDay = { ...have, q: { ...q, ...have.q } };
      this.day = merged; await this.ctx.storage.put('day', merged);
      return `added ${Object.keys(q).length - Object.keys(have.q).length} stocks to ${date}`;
    }
    const tw = twTime(Date.now() / 1000);
    // played on the next weekday after it; if that's today and it came in late (after the open),
    // it's still played today, as long as there's some of the session left
    let plays = nextWeekday(date);
    while (plays < tw.date || (plays === tw.date && tw.sec >= 13 * 3600)) plays = nextWeekday(plays);
    const day: MarketDay = { date, plays, idx: ic > 0 && ip >= 0 ? { p: Math.round((down ? ic + ip : ic - ip) * 100) / 100, c: ic } : null, q };
    if (have) { this.prev = have; await this.ctx.storage.put('prevDay', have); }
    this.day = day;
    await this.ctx.storage.put('day', day);
    await this.rebuildBoard(day);
    return `new day ${date}, plays ${plays}`;
  }

  // ---- accounts ----
  private async account(key: string): Promise<Account | null> { return (await this.ctx.storage.get<Account>(`pf:${key}`)) ?? null; }
  private fresh(name: string, member: boolean, now = Date.now()): Account { return { name, member, cash: START_CASH, pos: {}, pl: 0, n: 0, day: '', dn: 0, last: 0, log: [], divWeek: weekOf(twTime(now / 1000).date) }; }

  /** dividends: for each week begun since they were last paid (four at most), a week's share of each
   *  holding's yearly yield at the close before. Returns what was paid now. */
  private dividends(acc: Account, day: MarketDay, now: number) {
    const week = weekOf(twTime(now / 1000).date);
    if (acc.divWeek === undefined) { acc.divWeek = week; return 0; }
    const weeks = Math.min(4, week - acc.divWeek);
    if (weeks <= 0) return 0;
    let paid = 0;
    for (const [code, h] of Object.entries(acc.pos)) {
      const def = STOCK_BY_CODE[code], q = day.q[code];
      if (def && q) paid += Math.floor(h.q * q.p * (def.yld / 52) * weeks);
    }
    acc.divWeek = week; acc.div = paid; acc.divTotal = (acc.divTotal ?? 0) + paid; acc.cash += paid;
    return paid;
  }
  private bonusOf(acc: Account) { return acc.bonus ?? (acc.n === 0 && !Object.keys(acc.pos).length ? Math.max(0, acc.cash - START_CASH) : 0); }
  private worthNow(acc: Account, day: MarketDay, now: number) { return this.worth(acc, day, now / 1000); }

  /** your account (a new one with the starting money, if you've never traded) */
  async me(key: string, name: string, member: boolean, now = Date.now()) {
    const { day, sample } = await this.market(now);
    const had = await this.account(key), acc = had ?? this.fresh(name, member, now);
    const paid = had && !sample ? this.dividends(acc, day, now) : 0;
    const filled = had && !sample ? this.settle(acc, day, now) : 0;
    const news = acc.news ?? []; if (news.length) delete acc.news;
    if (acc.bonus === undefined) acc.bonus = this.bonusOf(acc); // (told to the client; saved with the next change)
    if (acc.life === undefined) acc.life = POCKET.start;
    if (paid || filled || news.length) await this.ctx.storage.put(`pf:${key}`, acc);
    if (filled && member) await this.place(key, acc, day, now);
    const today = twTime(now / 1000).date, week = weekOf(today);
    return {
      acc, rank: member ? (await this.board()).findIndex((b) => b.k === key) + 1 : 0, sample, date: day.date, paid, news,
      gift: acc.gift !== today, rescue: this.worthNow(acc, day, now) < RESCUE_BELOW && acc.rescueWeek !== week,
    };
  }

  /** the day's first visit: a gift of 啾幣, once a day */
  async checkIn(key: string, name: string, member: boolean, now = Date.now()) {
    const acc = (await this.account(key)) ?? this.fresh(name, member, now), today = twTime(now / 1000).date;
    if (acc.gift === today) return { got: 0, acc };
    acc.bonus = this.bonusOf(acc) + DAILY_GIFT; acc.gift = today; acc.cash += DAILY_GIFT; acc.name = name || acc.name;
    await this.ctx.storage.put(`pf:${key}`, acc);
    await this.count(today, false, 'gifts');
    return { got: DAILY_GIFT, acc };
  }

  /** spending 零用錢 (furniture for your home): only what you have in it; the stock account isn't touched */
  async spend(key: string, name: string, member: boolean, amount: number, now = Date.now()) {
    if (!Number.isInteger(amount) || amount <= 0 || amount > 1_000_000) return { error: '金額不對' };
    const acc = (await this.account(key)) ?? this.fresh(name, member, now), life = acc.life ?? POCKET.start;
    if (life < amount) return { error: `零用錢不夠喔（還差 ${(amount - life).toLocaleString('en-US')}），做每日任務或跑腿賺一點吧` };
    acc.life = life - amount; acc.lifeSpent = (acc.lifeSpent ?? 0) + amount; acc.name = name || acc.name;
    await this.ctx.storage.put(`pf:${key}`, acc);
    return { life: acc.life };
  }
  /** pay for an errand (checked by the island it was run on): only so much at once, only so many a day */
  async earn(key: string, name: string, member: boolean, amount: number, now = Date.now()) {
    if (!Number.isInteger(amount) || amount <= 0 || amount > JOB.maxPay * 1.5) return { error: '金額不對' };
    const acc = (await this.account(key)) ?? this.fresh(name, member, now), today = twTime(now / 1000).date;
    if (acc.jobDay !== today) { acc.jobDay = today; acc.jobN = 0; }
    if ((acc.jobN ?? 0) >= JOB.perDay) return { error: '今天的跑腿已經跑滿了，明天再來喔' };
    acc.jobN = (acc.jobN ?? 0) + 1; acc.life = (acc.life ?? POCKET.start) + amount; acc.name = name || acc.name;
    await this.ctx.storage.put(`pf:${key}`, acc);
    await this.count(today, false, 'jobs');
    return { life: acc.life, left: JOB.perDay - acc.jobN };
  }
  /** a quest done (the island saw it happen): paid once, only if it's one of today's for you; all
   *  three done adds the bonus and carries the streak on */
  async quest(key: string, name: string, member: boolean, q: string, now = Date.now()) {
    const today = twTime(now / 1000).date, list = questsFor(key, today) as string[];
    if (!list.includes(q)) return null;
    const acc = (await this.account(key)) ?? this.fresh(name, member, now);
    if (acc.qDay !== today) { acc.qDay = today; acc.qDone = []; }
    if (acc.qDone!.includes(q)) return null;
    acc.qDone!.push(q);
    let pay = QUEST.pay, bonus = 0;
    if (list.every((x) => acc.qDone!.includes(x))) {
      const yesterday = twTime(now / 1000 - 86400).date;
      acc.qStreak = acc.qLast === yesterday ? (acc.qStreak ?? 0) + 1 : 1; acc.qLast = today;
      bonus = QUEST.allBonus + QUEST.streakStep * (Math.min(acc.qStreak, QUEST.streakMax) - 1);
    }
    acc.life = (acc.life ?? POCKET.start) + pay + bonus; acc.name = name || acc.name;
    await this.ctx.storage.put(`pf:${key}`, acc);
    await this.count(today, false, 'quests');
    return { day: today, list, done: acc.qDone!, streak: this.streakOf(acc, now), just: { q, pay, bonus, life: acc.life } };
  }
  /** a timed event's bonus (the island saw it done in its hour): once a day each */
  async eventPay(key: string, name: string, member: boolean, id: string, now = Date.now()) {
    const today = twTime(now / 1000).date, acc = (await this.account(key)) ?? this.fresh(name, member, now);
    if (acc.evDay !== today) { acc.evDay = today; acc.evDone = []; }
    if (acc.evDone!.includes(id)) return null;
    acc.evDone!.push(id); acc.life = (acc.life ?? POCKET.start) + EVENT_PAY; acc.name = name || acc.name;
    await this.ctx.storage.put(`pf:${key}`, acc);
    return { pay: EVENT_PAY, life: acc.life };
  }
  /** a resident's request done (the island saw you hand it over): once a day each, only if it's one
   *  of today's for you and it's what they asked for */
  async npcPay(key: string, name: string, member: boolean, id: string, item: string, now = Date.now()) {
    const today = twTime(now / 1000).date, ask = npcAsksFor(key, today).find((a) => a.id === id);
    if (!ask || ask.item !== item) return null;
    const acc = (await this.account(key)) ?? this.fresh(name, member, now);
    if (acc.npcDay !== today) { acc.npcDay = today; acc.npcDone = []; }
    if (acc.npcDone!.includes(id)) return null;
    acc.npcDone!.push(id); acc.npcF = { ...(acc.npcF ?? {}), [id]: (acc.npcF?.[id] ?? 0) + 1 };
    acc.life = (acc.life ?? POCKET.start) + NPC_ASK.pay; acc.name = name || acc.name;
    await this.ctx.storage.put(`pf:${key}`, acc);
    return { pay: NPC_ASK.pay, life: acc.life, friend: acc.npcF[id], npc: this.npcOf(acc, today, key) };
  }
  private npcOf(acc: Account | null, today: string, key: string) {
    return { asks: npcAsksFor(key, today), done: acc && acc.npcDay === today ? acc.npcDone ?? [] : [], friend: acc?.npcF ?? {} };
  }
  /** today's quests as they stand */
  async quests(key: string, now = Date.now()) {
    const today = twTime(now / 1000).date, acc = await this.account(key);
    return { day: today, list: questsFor(key, today) as string[], done: acc && acc.qDay === today ? acc.qDone ?? [] : [], streak: acc ? this.streakOf(acc, now) : 0, npc: this.npcOf(acc, today, key) };
  }
  /** the streak still standing: all done today or yesterday, else it's broken */
  private streakOf(acc: Account, now: number) { const t = twTime(now / 1000).date, y = twTime(now / 1000 - 86400).date; return acc.qLast === t || acc.qLast === y ? acc.qStreak ?? 0 : 0; }
  /** how many errands you can still run today */
  async jobsLeft(key: string, now = Date.now()) {
    const acc = await this.account(key), today = twTime(now / 1000).date;
    return JOB.perDay - (acc && acc.jobDay === today ? acc.jobN ?? 0 : 0);
  }
  /** give it back (a purchase that couldn't be delivered) */
  async refund(key: string, amount: number) {
    const acc = await this.account(key); if (!acc || amount <= 0 || amount > 1_000_000) return;
    acc.life = (acc.life ?? POCKET.start) + amount; acc.lifeSpent = Math.max(0, (acc.lifeSpent ?? 0) - amount);
    await this.ctx.storage.put(`pf:${key}`, acc);
  }

  /** the weekly rescue: worth under 100,000 (cash and shares at the price now) → topped up to 300,000 */
  async rescue(key: string, now = Date.now()) {
    const { day, sample } = await this.market(now);
    const acc = await this.account(key), week = weekOf(twTime(now / 1000).date);
    if (!acc || sample) return { error: '還不需要救濟喔' };
    if (acc.rescueWeek === week) return { error: '這週已經領過救濟金了，下週一再來' };
    const w = this.worthNow(acc, day, now);
    if (w >= RESCUE_BELOW) return { error: `總資產還有 ${w.toLocaleString()}，低於 ${RESCUE_BELOW.toLocaleString()} 才能申請` };
    const got = RESCUE_TO - w;
    acc.bonus = this.bonusOf(acc) + got; acc.cash += got; acc.rescueWeek = week;
    await this.ctx.storage.put(`pf:${key}`, acc);
    await this.count(twTime(now / 1000).date, false, 'rescues');
    return { got, acc };
  }

  /** buy or sell at the price right now, during the session only */
  async trade(key: string, name: string, member: boolean, code: string, side: 'buy' | 'sell', qty: number, now = Date.now()) {
    const { day, sample } = await this.market(now);
    if (sample) return { error: '交易所還在準備資料，晚點再來喔' };
    const def = STOCK_BY_CODE[code];
    if (!def || !day.q[code]) return { error: '沒有這支股票' };
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { error: '數量不對' };
    if (phaseOf(day, now / 1000) !== 'open') return { error: '現在沒有開盤（交易時間 09:00–13:30）' };
    const acc = (await this.account(key)) ?? this.fresh(name, member, now);
    this.dividends(acc, day, now); this.settle(acc, day, now);
    const today = twTime(now / 1000).date;
    if (acc.day !== today) { acc.day = today; acc.dn = 0; }
    if (now - acc.last < TRADE_GAP) return { error: '下單太快了，等一下下' };
    if (acc.dn >= TRADES_PER_DAY) return { error: '今天下單次數到上限了，明天再來' };
    const price = priceAt(day, code, now / 1000)!.price, cost = tradeCost(side, price, qty, def.etf);
    const h = acc.pos[code] ?? { q: 0, cost: 0 };
    if (side === 'buy') {
      if (cost.total > acc.cash) return { error: '啾幣不夠喔' };
      acc.cash -= cost.total; h.q += qty; h.cost += cost.total;
    } else {
      if (qty > h.q) return { error: '你沒有那麼多股' };
      const basis = Math.round(h.cost * (qty / h.q));
      acc.cash += cost.total; acc.pl += cost.total - basis; h.q -= qty; h.cost -= basis;
    }
    if (h.q > 0) acc.pos[code] = h; else delete acc.pos[code];
    acc.name = name || acc.name; acc.member = member; acc.n++; acc.dn++; acc.last = now;
    const fill: Fill = { t: now, code, side, qty, price, total: cost.total };
    acc.log = [fill, ...acc.log].slice(0, 20);
    await this.ctx.storage.put(`pf:${key}`, acc);
    await this.count(today, acc.n === 1);
    if (member) await this.place(key, acc, day, now);
    return { ok: true, fill, cost, acc };
  }

  // ---- reserved orders (預約單) ----
  /** place one, outside the session, for the next session's open */
  async order(key: string, name: string, member: boolean, code: string, side: 'buy' | 'sell', qty: number, limit: number | null, now = Date.now()) {
    const { day, sample } = await this.market(now);
    if (sample) return { error: '交易所還在準備資料，晚點再來喔' };
    const def = STOCK_BY_CODE[code], q = day.q[code];
    if (!def || !q) return { error: '沒有這支股票' };
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { error: '數量不對' };
    const ph = phaseOf(day, now / 1000), tw = twTime(now / 1000);
    // during the session: a bid (出價) at your own price, waiting for the market to come to it
    const live = ph === 'open';
    if (live && limit === null) return { error: '開盤中要出一個價格；想用現在的價格就直接買賣' };
    if (live && limit !== null) {
      const now$ = priceAt(day, code, now / 1000)!.price;
      // a price that's already there (or better) is just a trade at today's price
      if (side === 'buy' ? limit >= now$ : limit <= now$) return this.trade(key, name, member, code, side, qty, now);
    }
    // the next session: the one this day will be played in (before it opens), or the next weekday's; or today's, for a bid
    const forDate = live || ph === 'pre' ? day.plays : nextWeekday(tw.date);
    // a limit must be a real price within the session's limits (from the close it starts at)
    const ref = live || ph === 'pre' ? q.p : q.c;
    if (limit !== null) {
      if (!Number.isFinite(limit) || limit <= 0) return { error: '價格不對' };
      limit = roundTick(limit, def.etf);
      if (limit > limitUp(ref, def.etf) || limit < limitDown(ref, def.etf)) return { error: `價格要在跌停 ${limitDown(ref, def.etf)} 和漲停 ${limitUp(ref, def.etf)} 之間` };
    }
    const acc = (await this.account(key)) ?? this.fresh(name, member, now);
    this.dividends(acc, day, now); this.settle(acc, day, now);
    if (now - acc.last < TRADE_GAP) return { error: '下單太快了，等一下下' };
    const orders = acc.orders ?? [];
    if (orders.length >= MAX_ORDERS) return { error: `預約單最多 ${MAX_ORDERS} 筆，先取消一筆吧` };
    if (side === 'sell') { const pending = orders.filter((o) => o.code === code && o.side === 'sell').reduce((a, o) => a + o.qty, 0); if (qty + pending > (acc.pos[code]?.q ?? 0)) return { error: '你沒有那麼多股可以賣' }; }
    const o: Order = { id: crypto.randomUUID().slice(0, 8), code, side, qty, limit, for: forDate, at: now, ...(live ? { tick: tickOf(now / 1000) } : {}) };
    acc.orders = [...orders, o]; acc.name = name || acc.name; acc.member = member; acc.last = now;
    await this.ctx.storage.put(`pf:${key}`, acc);
    return { ok: true, order: o, acc };
  }
  /** take a reserved order back, before it's filled */
  async cancel(key: string, id: string, now = Date.now()) {
    const { day } = await this.market(now);
    const acc = await this.account(key);
    if (!acc) return { error: '沒有這筆預約單' };
    this.settle(acc, day, now);
    const before = acc.orders?.length ?? 0;
    acc.orders = (acc.orders ?? []).filter((o) => o.id !== id);
    if (acc.orders.length === before) return { error: '這筆已經成交或取消了' };
    await this.ctx.storage.put(`pf:${key}`, acc);
    return { ok: true, acc };
  }
  /** fill (or drop) the reserved orders whose session has opened: at its opening price, if the limit
   *  allows and there's the money or the shares for it then. Returns how many were filled. */
  private settle(acc: Account, day: MarketDay, now: number) {
    if (!acc.orders?.length) return 0;
    const ph = phaseOf(day, now / 1000), keep: Order[] = [], news: OrderNews[] = acc.news ?? [];
    let filled = 0;
    const done: NonNullable<Account['done']> = [];
    /** tell them once, and keep it in the list of results */
    const say = (o: Order, n: OrderNews) => { news.push(n); done.push({ ...n, for: o.for, t: now }); };
    for (const o of acc.orders) {
      const base = { code: o.code, side: o.side, qty: o.qty, ...(o.tick !== undefined ? { bid: true } : {}) };
      let price: number, at: number;
      if (o.tick !== undefined && o.limit !== null) {
        // a bid: look along the day's prices since it was put in for the first one at the price or better
        const d = o.for === day.plays ? day : this.prev?.plays === o.for ? this.prev : null;
        if (!d || !d.q[o.code]) { say(o, { ...base, ok: false, why: '那天的行情找不到了，已取消' }); continue; }
        const dph = phaseOf(d, now / 1000), upto = dph === 'open' ? tickOf(now / 1000) : dph === 'pre' ? -1 : 1080, path = dayPath(d, o.code);
        let hit = -1;
        for (let k = o.tick + 1; k <= Math.min(upto, path.length - 1); k++) if (o.side === 'buy' ? path[k] <= o.limit : path[k] >= o.limit) { hit = k; break; }
        if (hit < 0) {
          if (dph === 'open') { keep.push(o); continue; } // still waiting
          say(o, { ...base, ok: false, why: `收盤前價格都沒到你出的 ${o.limit}，沒有成交` }); continue;
        }
        price = o.side === 'buy' ? Math.min(o.limit, path[hit]) : Math.max(o.limit, path[hit]);
        at = Date.parse(`${o.for}T09:00:00+08:00`) + hit * TICK_SEC * 1000;
      } else {
        if (o.for > day.plays || (o.for === day.plays && ph === 'pre')) { keep.push(o); continue; } // not yet
        if (o.for < day.plays) { say(o, { ...base, ok: false, why: '那天沒有開盤，已取消' }); continue; }
        const q = day.q[o.code];
        if (!q) { say(o, { ...base, ok: false, why: '這支股票那天沒有交易' }); continue; }
        price = q.o; at = Date.parse(`${o.for}T09:00:00+08:00`);
        if (o.limit !== null && (o.side === 'buy' ? price > o.limit : price < o.limit)) { say(o, { ...base, ok: false, price, why: `開盤價 ${price} 不到你的限價 ${o.limit}，沒有成交` }); continue; }
      }
      const def = STOCK_BY_CODE[o.code];
      if (!def) { say(o, { ...base, ok: false, why: '這支股票那天沒有交易' }); continue; }
      const cost = tradeCost(o.side, price, o.qty, def.etf), h = acc.pos[o.code] ?? { q: 0, cost: 0 };
      if (o.side === 'buy') {
        if (cost.total > acc.cash) { say(o, { ...base, ok: false, price, why: '啾幣不夠，沒有成交' }); continue; }
        acc.cash -= cost.total; h.q += o.qty; h.cost += cost.total;
      } else {
        if (o.qty > h.q) { say(o, { ...base, ok: false, price, why: '持股不夠，沒有成交' }); continue; }
        const basis = Math.round(h.cost * (o.qty / h.q));
        acc.cash += cost.total; acc.pl += cost.total - basis; h.q -= o.qty; h.cost -= basis;
      }
      if (h.q > 0) acc.pos[o.code] = h; else delete acc.pos[o.code];
      acc.log = [{ t: at, code: o.code, side: o.side, qty: o.qty, price, total: cost.total, pre: true } as Fill, ...acc.log].slice(0, 20);
      acc.n++; filled++;
      say(o, { ...base, ok: true, price });
    }
    acc.orders = keep;
    if (done.length) acc.done = [...done.reverse(), ...(acc.done ?? [])].slice(0, 12);
    if (news.length) acc.news = news.slice(-10);
    return filled;
  }

  // ---- the leaderboard: signed-in players, by what they have (cash and shares at today's price) ----
  private worth(acc: Account, day: MarketDay, nowSec: number) {
    let v = acc.cash;
    for (const [code, h] of Object.entries(acc.pos)) v += h.q * (priceAt(day, code, nowSec)?.price ?? 0);
    return Math.round(v);
  }
  async board(): Promise<Board[]> { return (await this.ctx.storage.get<Board[]>('lb')) ?? []; }
  private async place(key: string, acc: Account, day: MarketDay, now: number) {
    const list = (await this.board()).filter((b) => b.k !== key);
    list.push({ k: key, name: acc.name, total: this.worth(acc, day, now / 1000), at: now });
    list.sort((a, b) => b.total - a.total);
    await this.ctx.storage.put('lb', list.slice(0, LB_SIZE));
  }
  /** a new day: everyone's worth at the new close */
  private async rebuildBoard(day: MarketDay) {
    const all = await this.ctx.storage.list<Account>({ prefix: 'pf:u:', limit: 2000 });
    const list: Board[] = [];
    const after = Date.parse(`${day.plays}T14:00:00+08:00`) / 1000; // valued at the close it'll end on
    for (const [k, acc] of all) list.push({ k: k.slice(3), name: acc.name, total: this.worth(acc, day, after), at: Date.now() });
    list.sort((a, b) => b.total - a.total);
    await this.ctx.storage.put('lb', list.slice(0, LB_SIZE));
  }
  /** the top of the board, without the keys */
  async top() { return (await this.board()).map((b, i) => ({ rank: i + 1, name: b.name, total: b.total })); }

  // ---- for the owner's dashboard ----
  private async count(day: string, first: boolean, what: 'trades' | 'gifts' | 'rescues' | 'jobs' | 'quests' = 'trades') {
    const c = (await this.ctx.storage.get<{ trades: number; players: number; gifts?: number; rescues?: number; jobs?: number; quests?: number }>(`cnt:${day}`)) ?? { trades: 0, players: 0 };
    c[what] = (c[what] ?? 0) + 1; if (first) c.players++;
    await this.ctx.storage.put(`cnt:${day}`, c);
  }
  async admin() {
    const { day, sample } = await this.market(), today = twTime(Date.now() / 1000).date;
    const cnt = (await this.ctx.storage.get<{ trades: number; players: number }>(`cnt:${today}`)) ?? { trades: 0, players: 0 };
    const accounts = (await this.ctx.storage.list({ prefix: 'pf:', limit: 5000 })).size;
    const lastRefresh = (await this.ctx.storage.get<{ at: number; result: string }>('lastRefresh')) ?? null;
    return { date: day.date, plays: day.plays, sample, stocks: Object.keys(day.q).length, today: cnt, accounts, top: (await this.top()).slice(0, 10), lastRefresh };
  }
}
