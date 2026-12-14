import { test } from 'node:test';
import assert from 'node:assert/strict';

const S = await import('../src/shared/stocks.ts');
const { SAMPLE_DAY } = await import('../src/shared/stocks-sample.ts');

test('Taiwan price steps, limits and costs', () => {
  assert.equal(S.tickSize(9.99), 0.01); assert.equal(S.tickSize(49), 0.05); assert.equal(S.tickSize(99), 0.1);
  assert.equal(S.tickSize(499), 0.5); assert.equal(S.tickSize(999), 1); assert.equal(S.tickSize(2010), 5);
  assert.equal(S.tickSize(86, true), 0.05); assert.equal(S.tickSize(38, true), 0.01);
  assert.equal(S.roundTick(2012), 2010); assert.equal(S.roundTick(2013), 2015); assert.equal(S.roundTick(206.3), 206.5);
  // 10% either way, on a step: 台積電 at 2110 the day before → 2320 / 1900 (steps of 5)
  assert.equal(S.limitUp(2110), 2320); assert.equal(S.limitDown(2110), 1900);
  // a lot of 鴻海 at 206: 206,000, fee 293 (0.1425%), tax 618 when selling
  assert.deepEqual(S.tradeCost('buy', 206, 1000), { gross: 206000, fee: 293, tax: 0, total: 206293 });
  assert.deepEqual(S.tradeCost('sell', 206, 1000), { gross: 206000, fee: 293, tax: 618, total: 205089 });
  // a few odd shares: the 20 minimum fee
  assert.equal(S.tradeCost('buy', 50, 3).fee, 20);
  // an ETF pays 0.1% tax
  assert.equal(S.tradeCost('sell', 86, 1000, true).tax, 86);
});

test('the day path: real open, high, low and close, on the steps, inside the range', () => {
  for (const st of S.STOCKS) {
    const q = SAMPLE_DAY.q[st.code]; if (!q) continue;
    const p = S.dayPath(SAMPLE_DAY, st.code);
    assert.equal(p.length, 1081, st.code);
    assert.equal(p[0], q.o, `${st.code} opens at the real open`);
    assert.equal(p[p.length - 1], q.c, `${st.code} closes at the real close`);
    assert.ok(p.includes(q.h) && p.includes(q.l), `${st.code} touches its high and low`);
    for (const v of p) {
      assert.ok(v >= q.l - 1e-9 && v <= q.h + 1e-9, `${st.code} ${v} in [${q.l}, ${q.h}]`);
      const t = S.tickSize(v, st.etf), k = v / t;
      assert.ok(Math.abs(k - Math.round(k)) < 1e-6, `${st.code} ${v} on a ${t} step`);
    }
    assert.deepEqual(S.dayPath(SAMPLE_DAY, st.code), p, 'the same every time');
  }
});

test('market hours, Taiwan time, and the day after', () => {
  const day = { ...SAMPLE_DAY, plays: '2026-12-14' };
  const at = (hhmm) => Date.parse(`2026-12-14T${hhmm}:00+08:00`) / 1000;
  assert.equal(S.phaseOf(day, at('08:59')), 'pre');
  assert.equal(S.phaseOf(day, at('09:00')), 'open');
  assert.equal(S.phaseOf(day, at('13:29')), 'open');
  assert.equal(S.phaseOf(day, at('13:30')), 'closed');
  assert.equal(S.phaseOf(day, Date.parse('2026-12-13T12:00:00+08:00') / 1000), 'pre');
  const q = day.q['2330'];
  assert.equal(S.priceAt(day, '2330', at('08:00')).price, q.p);
  assert.equal(S.priceAt(day, '2330', at('09:00')).price, q.o);
  assert.equal(S.priceAt(day, '2330', at('14:00')).price, q.c);
  assert.equal(S.nextWeekday('2026-12-11'), '2026-12-14'); // Friday → Monday
  assert.equal(S.nextWeekday('2026-12-14'), '2026-12-15');
  assert.equal(S.twTime(Date.parse('2026-12-14T00:30:00+08:00') / 1000).date, '2026-12-14');
});
