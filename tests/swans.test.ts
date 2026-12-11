import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./ts-resolve.mjs', import.meta.url);
const { SwanFleet } = await import('../src/client/swans.ts');
const { SWAN_BERTHS, SWAN_R, WATERFUN, inSwanLake, onSwanJetty, shoreLocal, swanSpot } = await import('../src/shared/constants.ts');
type SwanFleet = InstanceType<typeof SwanFleet>;

const out = WATERFUN.out, side = WATERFUN.side;
/** pedal boat k for `secs` with the stick pointing along d */
let maxRoll = 0;
function run(f: SwanFleet, k: number, secs: number, d: { x: number; z: number }, t0 = 0) {
  let p = { ...f.pose(k), pedal: 0 }, t = t0;
  maxRoll = 0;
  for (let i = 0; i < secs * 60; i++) {
    t += 1 / 60;
    p = f.steer(k, 1 / 60, d, t);
    f.update(1 / 60, t, SWAN_BERTHS.map((_, j) => (j === k ? p : null)));
    for (const v of f.views) maxRoll = Math.max(maxRoll, Math.abs(v.roll));
  }
  return { p, t };
}

test('swan spots and the jetty', () => {
  assert.deepEqual(swanSpot('swan1'), { k: 1, passenger: false });
  assert.deepEqual(swanSpot('swan2p'), { k: 2, passenger: true });
  assert.equal(swanSpot('swan9'), null);
  assert.equal(swanSpot('swanp'), null);
  for (const b of SWAN_BERTHS) { assert.ok(inSwanLake(b.x, b.z), 'berths are inside the ropes'); assert.ok(!onSwanJetty(b.x, b.z, 0.2), 'and off the planks'); }
});

test('a swan pedals out, turns, and never leaves the ropes or crosses the jetty', () => {
  const f = new SwanFleet(); f.board();
  // out along the shore side away from the jetty first (berth 0 is along +l of the jetty)
  let { p, t } = run(f, 0, 6, { x: side.x, z: side.z });
  const a = shoreLocal(p.x, p.z), b0 = shoreLocal(SWAN_BERTHS[0].x, SWAN_BERTHS[0].z);
  assert.ok(a.l > b0.l + 3, `moved along the shore: ${a.l.toFixed(2)} from ${b0.l.toFixed(2)}`);
  // full ahead out to sea for a long time: stopped by the rope, inside
  ({ p, t } = run(f, 0, 60, { x: out.x, z: out.z }, t));
  assert.ok(inSwanLake(p.x, p.z), 'still inside');
  assert.ok(shoreLocal(p.x, p.z).r > 120, `reached the far rope: ${shoreLocal(p.x, p.z).r.toFixed(1)}`);
  // steer hard toward the far side of the jetty: the jetty stops it
  ({ p, t } = run(f, 0, 60, { x: -side.x, z: -side.z }, t));
  ({ p, t } = run(f, 0, 60, { x: -out.x, z: -out.z }, t));
  const q = shoreLocal(p.x, p.z);
  assert.ok(inSwanLake(p.x, p.z));
  assert.ok(!(Math.abs(q.l - 7) < 1.2 + SWAN_R * 0.7 && q.r < 114), `not on top of the jetty: r ${q.r.toFixed(1)} l ${q.l.toFixed(1)}`);
});

test('boats bump: the steered one stops short and both rock', () => {
  const f = new SwanFleet(); f.board();
  let bumps = 0; f.onBump = () => bumps++;
  // berth 2 lies straight out to sea from berth 0
  const { p } = run(f, 0, 12, { x: out.x, z: out.z });
  const o = f.pose(2);
  assert.ok(Math.hypot(p.x - o.x, p.z - o.z) >= SWAN_R * 2 - 0.05, 'no boat goes through another');
  assert.ok(bumps > 0, 'a bump was felt');
  assert.ok(maxRoll > 0.06, `and the boats rock (${maxRoll.toFixed(3)})`);
});

test('a boat nobody steers glides back to its berth', () => {
  const f = new SwanFleet(); f.board();
  const { t } = run(f, 1, 8, { x: -side.x, z: -side.z });
  const away = Math.hypot(f.pose(1).x - SWAN_BERTHS[1].x, f.pose(1).z - SWAN_BERTHS[1].z);
  assert.ok(away > 2);
  let tt = t; for (let i = 0; i < 60 * 8; i++) { tt += 1 / 60; f.update(1 / 60, tt, [null, null, null]); }
  assert.ok(Math.hypot(f.pose(1).x - SWAN_BERTHS[1].x, f.pose(1).z - SWAN_BERTHS[1].z) < 0.1);
});
