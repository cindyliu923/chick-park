// The stock exchange, through the real server: trades only in session, at the shared path's price,
// with Taiwan's fees and tax, checked (money, shares, speed). Run against `wrangler dev` with BASE set.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
register('./ts-resolve.mjs', import.meta.url);
const S = await import('../src/shared/stocks.ts');
const { SAMPLE_DAY } = await import('../src/shared/stocks-sample.ts');

const BASE = process.env.BASE, skip = !BASE && 'set BASE to a running server';
const key = (() => { try { return fs.readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8').match(/^ADMIN_KEY=["']?([^"'\n]+)/m)?.[1]; } catch { return null; } })();
const post = (path, body, at) => fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(at ? { 'x-market-at': String(at) } : {}) }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));

test('the exchange: in session only, at the path price, fees and tax, and the checks', { skip }, async () => {
  // a real day in the exchange's own format (the sample, if nothing newer is loaded yet)
  const roc = (d) => `${Number(d.slice(0, 4)) - 1911}${d.slice(5, 7)}${d.slice(8, 10)}`;
  const rows = Object.entries(SAMPLE_DAY.q).map(([Code, q]) => ({ Date: roc(SAMPLE_DAY.date), Code, OpeningPrice: String(q.o), HighestPrice: String(q.h), LowestPrice: String(q.l), ClosingPrice: String(q.c), Change: String(Math.round((q.c - q.p) * 100) / 100), TradeVolume: String(q.v) }));
  if (key) await fetch(BASE + '/api/admin/market/ingest', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ all: rows, idx: [] }) });
  const m = await fetch(BASE + '/api/market', { headers: { 'x-market-at': String(Date.now()) } }).then((r) => r.json());
  assert.equal(m.sample, false, 'a real day is loaded');
  const day = m.day, at = (hhmm) => Date.parse(`${day.plays}T${hhmm}:00+08:00`);
  const guest = crypto.randomUUID();
  // a new account: a million to start
  const me = await post('/api/stock/me', { guest, name: '股神雞' }, at('08:00'));
  assert.equal(me.acc.cash, S.START_CASH);
  // closed before nine
  const early = await post('/api/stock/trade', { guest, name: '股神雞', code: '2330', side: 'buy', qty: 10 }, at('08:59'));
  assert.match(early.error, /開盤/);
  // ten shares of 台積電 at 10:00: the path's price, plus the fee
  const t = at('10:00'), buy = await post('/api/stock/trade', { guest, name: '股神雞', code: '2330', side: 'buy', qty: 10 }, t);
  assert.ok(buy.ok, JSON.stringify(buy));
  const price = S.priceAt(day, '2330', t / 1000).price, cost = S.tradeCost('buy', price, 10);
  assert.equal(buy.fill.price, price);
  assert.equal(buy.acc.cash, S.START_CASH - cost.total);
  assert.equal(buy.acc.pos['2330'].q, 10);
  // too quick, too many, too much
  assert.match((await post('/api/stock/trade', { guest, name: '股神雞', code: '2330', side: 'buy', qty: 1 }, t + 300)).error, /太快/);
  assert.match((await post('/api/stock/trade', { guest, name: '股神雞', code: '2330', side: 'sell', qty: 11 }, t + 2000)).error, /沒有那麼多/);
  assert.match((await post('/api/stock/trade', { guest, name: '股神雞', code: '2330', side: 'buy', qty: 1000 }, t + 4000)).error, /不夠/);
  assert.match((await post('/api/stock/trade', { guest, name: '股神雞', code: '9999', side: 'buy', qty: 1 }, t + 6000)).error, /沒有這支/);
  // sell them at 13:00: the money back, less fee and tax
  const t2 = at('13:00'), sell = await post('/api/stock/trade', { guest, name: '股神雞', code: '2330', side: 'sell', qty: 10 }, t2);
  assert.ok(sell.ok, JSON.stringify(sell));
  const p2 = S.priceAt(day, '2330', t2 / 1000).price, back = S.tradeCost('sell', p2, 10);
  assert.equal(sell.acc.cash, S.START_CASH - cost.total + back.total);
  assert.equal(sell.acc.pos['2330'], undefined);
  assert.equal(sell.acc.pl, back.total - cost.total);
  // closed after half past one
  assert.match((await post('/api/stock/trade', { guest, name: '股神雞', code: '2330', side: 'buy', qty: 1 }, at('13:31'))).error, /開盤/);
  // nobody else's account, and no made-up identity
  assert.equal((await post('/api/stock/me', { guest: crypto.randomUUID() }, t)).acc.cash, S.START_CASH);
  assert.equal((await post('/api/stock/me', { guest: 'x' }, t)).status, 400);

  // the day's gift: once a day
  const g1 = await post('/api/stock/checkin', { guest, name: '股神雞' }, at('10:05'));
  assert.equal(g1.got, S.DAILY_GIFT);
  const g2 = await post('/api/stock/checkin', { guest, name: '股神雞' }, at('11:00'));
  assert.equal(g2.got, 0);
  // dividends: buy a lot of 0056, and a week on there's a week's share of its yield
  const t3 = at('13:10'), buy2 = await post('/api/stock/trade', { guest, name: '股神雞', code: '0056', side: 'buy', qty: 1000 }, t3);
  assert.ok(buy2.ok, JSON.stringify(buy2));
  const later = Date.parse(`${day.plays}T10:00:00+08:00`) + 7 * 86_400_000;
  const me2 = await post('/api/stock/me', { guest, name: '股神雞' }, later);
  const want = Math.floor(1000 * day.q['0056'].p * (S.STOCK_BY_CODE['0056'].yld / 52));
  assert.equal(me2.paid, want, 'a week of dividends');
  assert.equal(me2.acc.cash, buy2.acc.cash + want);
  assert.equal((await post('/api/stock/me', { guest, name: '股神雞' }, later + 60_000)).paid, 0, 'not twice the same week');
  // the rescue is only for those nearly out of money
  assert.match((await post('/api/stock/rescue', { guest, name: '股神雞' }, later)).error, /低於/);
});

test('reserved orders: placed before the open, filled at the opening price (at the limit or better)', { skip }, async () => {
  const m = await fetch(BASE + '/api/market', { headers: { 'x-market-at': String(Date.now()) } }).then((r) => r.json());
  const day = m.day, at = (hhmm) => Date.parse(`${day.plays}T${hhmm}:00+08:00`), guest = crypto.randomUUID(), who = { guest, name: '預約雞' };
  const q = day.q['2330'], open = q.o;
  // in session you just trade
  assert.match((await post('/api/stock/order', { ...who, code: '2330', side: 'buy', qty: 10, limit: null }, at('10:00'))).error, /開盤中/);
  // before the open: one at the opening price, one with a limit below it (won't fill), one to cancel
  const a = await post('/api/stock/order', { ...who, code: '2330', side: 'buy', qty: 10, limit: null }, at('08:00'));
  assert.ok(a.ok, JSON.stringify(a)); assert.equal(a.order.for, day.plays);
  const low = S.roundTick(Math.max(S.limitDown(q.p), open * 0.97), false, 'down');
  const b = await post('/api/stock/order', { ...who, code: '2330', side: 'buy', qty: 5, limit: low < open ? low : S.limitDown(q.p) }, at('08:01'));
  assert.ok(b.ok, JSON.stringify(b));
  assert.match((await post('/api/stock/order', { ...who, code: '2330', side: 'buy', qty: 1, limit: q.p * 2 }, at('08:02'))).error, /漲停/);
  assert.match((await post('/api/stock/order', { ...who, code: '2317', side: 'sell', qty: 1, limit: null }, at('08:03'))).error, /沒有那麼多/);
  const c = await post('/api/stock/order', { ...who, code: '0050', side: 'buy', qty: 1, limit: null }, at('08:04'));
  assert.ok((await post('/api/stock/cancel', { ...who, id: c.order.id }, at('08:05'))).ok);
  assert.equal((await post('/api/stock/me', who, at('08:30'))).acc.orders.length, 2, 'still waiting before nine');
  // after the open: the first filled at the open, the limit one not (if the open was above it)
  const me = await post('/api/stock/me', who, at('09:05'));
  assert.equal(me.acc.orders.length, 0);
  assert.equal(me.acc.pos['2330'].q, 10 + (b.order.limit >= open ? 5 : 0));
  const fill = me.news.find((n) => n.qty === 10);
  assert.ok(fill.ok); assert.equal(fill.price, open);
  if (b.order.limit < open) assert.equal(me.news.find((n) => n.qty === 5).ok, false);
  // told once, but kept in the list of results, each saying how it went
  const later = await post('/api/stock/me', who, at('09:10'));
  assert.equal(later.news.length, 0);
  assert.equal(later.acc.done.length, 2);
  assert.ok(later.acc.done.some((n) => n.qty === 10 && n.ok && n.price === open && n.for === day.plays));
});

test('bids in session (出價): filled when the price comes to them, cancelled at the close if it never does', { skip }, async () => {
  const m = await fetch(BASE + '/api/market', { headers: { 'x-market-at': String(Date.now()) } }).then((r) => r.json());
  const day = m.day, at = (hhmm) => Date.parse(`${day.plays}T${hhmm}:00+08:00`), guest = crypto.randomUUID(), who = { guest, name: '出價雞' };
  const q = day.q['2330'], path = S.dayPath(day, '2330'), t0 = (3600) / S.TICK_SEC; // 10:00
  // a price it really comes down to later today: the lowest after ten, which is under the price at ten
  let lowK = t0 + 1; for (let k = t0 + 1; k < path.length; k++) if (path[k] < path[lowK]) lowK = k;
  const bid = path[lowK];
  // a bid needs a price; one that's already there is just a trade at today's price
  assert.match((await post('/api/stock/order', { ...who, code: '2330', side: 'buy', qty: 1, limit: null }, at('10:00'))).error, /出一個價格/);
  const now$ = path[t0], quick = await post('/api/stock/order', { ...who, code: '2330', side: 'buy', qty: 1, limit: S.limitUp(q.p) }, at('10:00'));
  assert.ok(quick.ok && quick.fill, JSON.stringify(quick)); assert.equal(quick.fill.price, now$);
  if (bid < now$) {
    const b = await post('/api/stock/order', { ...who, code: '2330', side: 'buy', qty: 2, limit: bid }, at('10:01'));
    assert.ok(b.ok && b.order.tick !== undefined, JSON.stringify(b));
    // and one so low it never fills
    const never = await post('/api/stock/order', { ...who, code: '2330', side: 'buy', qty: 3, limit: S.limitDown(q.p) }, at('10:02'));
    assert.ok(never.ok, JSON.stringify(never));
    // after the low: the bid has filled, at its price or better; the other still waits
    const hitAt = Date.parse(`${day.plays}T09:00:00+08:00`) + (lowK + 1) * S.TICK_SEC * 1000;
    const mid = await post('/api/stock/me', who, hitAt);
    const got = mid.news.find((n) => n.qty === 2);
    assert.ok(got?.ok && got.bid && got.price <= bid, JSON.stringify(mid.news));
    assert.equal(mid.acc.pos['2330'].q, 3);
    assert.equal(mid.acc.orders.length, 1, 'the low one still waits');
    // at the close it never came down that far: cancelled, and said so
    const end = await post('/api/stock/me', who, at('13:31'));
    const gone = end.news.find((n) => n.qty === 3);
    assert.ok(gone && !gone.ok && /收盤前/.test(gone.why), JSON.stringify(end.news));
    assert.equal(end.acc.orders.length, 0);
  }
});

test('零用錢 is its own wallet: it starts small, and the stock account keeps its cash', { skip }, async () => {
  const { POCKET } = await import('../src/shared/constants.ts');
  const me = await post('/api/stock/me', { guest: crypto.randomUUID() });
  assert.equal(me.acc.life, POCKET.start);
  assert.equal(me.acc.cash, S.START_CASH);
});
