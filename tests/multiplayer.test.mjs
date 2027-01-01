// Live test against a running server: BASE=http://127.0.0.1:8787 node --test tests/multiplayer.test.mjs
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { SWIM_RACE, swimAt, swimCheckpoint, swimSlot, CIRCUIT, TRACK, trackAt, RACE, reefEntry, HALL, MAT, VOLLEY, FISH_SPOTS, dockAt, GYM_FLOORS, GYM_LENDERS, gymFloor, HOOPS, hoopSpot, liftArrive, SPOT_BY_ID, TOWN, WALK_RADIUS, WHITEBOARD, BOARDS, matProblem, matSeats, SWAN_BERTHS, SWAN_JETTY, wfAt } from '../src/shared/constants.ts';

const BASE = process.env.BASE;
const skip = !BASE && 'set BASE to a running server (npm run dev) to run this test';
const ISLAND = `island-${900 + Math.floor(Math.random() * 99)}`;
// (fresh guests each run: each has its own 零用錢, which buying things in the tests spends)
const RUN = Date.now().toString(36);
// wake a freshly started dev server up before timing anything against it
if (BASE) {
  await fetch(`${BASE}/api/join?island=${ISLAND}`).catch(() => {});
  const w = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws/${ISLAND}`);
  await new Promise((r) => { w.onopen = r; w.onerror = r; setTimeout(r, 5000); });
  w.close();
}

// every connection a test opens, closed at the end even when a test fails part-way (an open
// socket would keep the test run from ever finishing)
const opened = [];
after(() => { for (const ws of opened) try { ws.close(); } catch { /* already gone */ } });

function client(name) {
  const ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws/${ISLAND}`);
  opened.push(ws);
  const msgs = [];
  const waiters = [];
  ws.onmessage = (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    msgs.push(m);
    for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); }
  };
  const c = {
    ws, msgs,
    send: (m) => ws.send(JSON.stringify(m)),
    wait: (pred, ms = 6000) => { // generous: a freshly started dev server can be slow
      const found = msgs.find(pred);
      if (found) { msgs.splice(msgs.indexOf(found), 1); return Promise.resolve(found); }
      return new Promise((resolve, reject) => {
        const w = { pred, resolve: (m) => { clearTimeout(timer); msgs.splice(msgs.indexOf(m), 1); resolve(m); } };
        const timer = setTimeout(() => reject(new Error(`${name}: timed out waiting for ${String(pred).slice(0, 90)}`)), ms);
        waiters.push(w);
      });
    },
    open: new Promise((r) => (ws.onopen = r)),
  };
  return c;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('two chicks see each other, move, use spots, chat and report', { skip }, async () => {
  const a = client('a'), b = client('b'), c = client('c'), d = client('d');
  await Promise.all([a.open, b.open, c.open, d.open]);

  a.send({ t: 'hello', name: '白癡', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `ga-${RUN}` });
  await a.wait((m) => m.t === 'err' && m.code === 'name');

  a.send({ t: 'hello', name: '小黃', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'bow', guest: `ga-${RUN}` });
  const wa = await a.wait((m) => m.t === 'welcome');
  assert.equal(wa.players.length, 1);

  b.send({ t: 'hello', name: '小粉', species: 'chick', style: 'egg', color: '#ffc6d9', acc: 'hat', guest: `gb-${RUN}` });
  const wb = await b.wait((m) => m.t === 'welcome');
  assert.equal(wb.players.length, 2);
  const join = await a.wait((m) => m.t === 'join');
  assert.equal(join.p.name, '小粉');
  assert.equal(join.p.style, 'egg');

  // movement is relayed and clamped to the island
  a.send({ t: 'move', x: 99, z: 0, ry: 1 });
  const mv = await b.wait((m) => m.t === 'm' && m.id === wa.id);
  assert.ok(mv.x <= WALK_RADIUS + 1e-9);

  // scooters: riding keeps going when you move, and the scooter is yours until you get off
  // (an earlier run on the same island may have left it parked somewhere else)
  const sc = { ...SPOT_BY_ID.scooter0, ...(wa.parked?.scooter0 ?? {}) };
  a.send({ t: 'move', x: sc.x + 1, z: sc.z, ry: 0 });
  await sleep(60);
  a.send({ t: 'act', a: 'drive', spot: 'scooter0' });
  await b.wait((m) => m.t === 'a' && m.id === wa.id && m.a === 'drive');
  a.send({ t: 'move', x: sc.x + 8, z: sc.z, ry: 0 });
  await b.wait((m) => m.t === 'm' && m.id === wa.id && m.x > sc.x + 7);
  b.send({ t: 'move', x: sc.x, z: sc.z, ry: 0 });
  await sleep(60);
  b.send({ t: 'act', a: 'drive', spot: 'scooter0' });
  await b.wait((m) => m.t === 'deny');
  a.send({ t: 'act', a: 'idle' });
  const parked = await b.wait((m) => m.t === 'park' && m.id === 'scooter0');
  assert.ok(parked.x > sc.x + 7); // left where it was ridden to
  await b.wait((m) => m.t === 'a' && m.id === wa.id && m.a === 'idle');
  b.send({ t: 'move', x: parked.x + 1, z: parked.z, ry: 0 });
  await sleep(60);
  b.send({ t: 'act', a: 'drive', spot: 'scooter0' });
  await b.wait((m) => m.t === 'a' && m.id === wb.id && m.a === 'drive');
  b.send({ t: 'act', a: 'idle' });
  await b.wait((m) => m.t === 'park');

  // far corners of the bigger island and the castle hall keep their coordinates
  a.send({ t: 'move', x: TOWN.x1 + 2, z: 0, ry: 0 });
  const far = await b.wait((m) => m.t === 'm' && m.id === wa.id && m.x < -60);
  assert.equal(far.x, TOWN.x1 + 2);
  a.send({ t: 'move', x: HALL.x, z: HALL.z, ry: 0 });
  const hall = await b.wait((m) => m.t === 'm' && m.id === wa.id && m.z < -100);
  assert.equal(hall.z, HALL.z);

  // spots: too far is denied, then one chick at a time
  a.send({ t: 'act', a: 'drum', spot: 'drum' });
  await a.wait((m) => m.t === 'deny');
  const drum = SPOT_BY_ID.drum, shop = SPOT_BY_ID.drink, wheel = SPOT_BY_ID.wheel;
  a.send({ t: 'move', x: drum.x + 1.5, z: drum.z, ry: 0 });
  b.send({ t: 'move', x: drum.x + 1.5, z: drum.z + 0.5, ry: 0 });
  await sleep(100);
  a.send({ t: 'act', a: 'drum', spot: 'drum' });
  await b.wait((m) => m.t === 'a' && m.id === wa.id && m.a === 'drum');
  b.send({ t: 'act', a: 'drum', spot: 'drum' });
  const deny = await b.wait((m) => m.t === 'deny');
  assert.match(deny.msg, /有小雞/);

  // band: anyone can pick up a free instrument, but only as that instrument
  const guitar = SPOT_BY_ID.guitar;
  b.send({ t: 'move', x: guitar.x + 1, z: guitar.z, ry: 0 });
  await sleep(60);
  b.send({ t: 'act', a: 'drum', spot: 'guitar' }); // wrong kind: ignored
  b.send({ t: 'act', a: 'play', spot: 'guitar' });
  const played = await a.wait((m) => m.t === 'a' && m.id === wb.id && (m.spot === 'guitar' || m.a === 'drum'));
  assert.equal(played.a, 'play'); assert.equal(played.spot, 'guitar');
  // the rhythm game: a bar of hits is passed on from the stage, once a bar at most, and only from the stage
  b.send({ t: 'rh', bar: 1000, m: 0b10101 });
  const rh = await a.wait((m) => m.t === 'rh' && m.id === wb.id);
  assert.equal(rh.m, 0b10101); assert.equal(rh.bar, 1000);
  b.send({ t: 'rh', bar: 1001, m: 1 }); // too soon: dropped
  b.send({ t: 'rh', bar: 1002, m: 999 }); // nonsense: dropped
  b.send({ t: 'act', a: 'idle' });
  await a.wait((m) => m.t === 'a' && m.id === wb.id && m.a === 'idle');
  await sleep(1600);
  b.send({ t: 'rh', bar: 1003, m: 3 }); // off the stage: dropped
  a.send({ t: 'rh', bar: 1003, m: 7 }); // the drummer: passed on
  const rh2 = await b.wait((m) => m.t === 'rh' && m.bar === 1003);
  assert.equal(rh2.id, wa.id); assert.equal(rh2.m, 7);
  // songs: the drummer picks one; it starts after a count-in for everyone; one at a time
  a.send({ t: 'rhs', song: 'no-such-song' });
  a.send({ t: 'rhs', song: 'walk' });
  const song = await b.wait((m) => m.t === 'rhs');
  assert.equal(song.song, 'walk'); assert.equal(song.by, wa.id);
  assert.ok(song.start - Date.now() > 2000 && song.start - Date.now() < 5000, 'a count-in of a few seconds');
  a.send({ t: 'rhs', song: 'market' }); // a song is already on: you're told which
  const same = await a.wait((m) => m.t === 'rhs' && m.song === 'walk' && !m.by);
  assert.equal(same.start, song.start);
  a.send({ t: 'rhr', score: 99999999, combo: 5, rank: 'S' }); // made-up: dropped
  a.send({ t: 'rhr', score: 12345, combo: 40, rank: 'A' });
  const res = await b.wait((m) => m.t === 'rhr');
  assert.equal(res.score, 12345); assert.equal(res.rank, 'A'); assert.equal(res.part, 'drum');
  // ending a song early: not from off the stage; the one who picked it can; then a new one can start
  b.send({ t: 'rhx' }); // b isn't on the stage: dropped
  await sleep(2100);
  a.send({ t: 'rhx' });
  const stop = await b.wait((m) => m.t === 'rhx');
  assert.equal(stop.by, wa.id);
  assert.ok(!b.msgs.some((m) => m.t === 'rhx' && m.by !== wa.id), 'only the stage can end it');
  await sleep(5100);
  a.send({ t: 'rhs', song: 'market' });
  const next = await b.wait((m) => m.t === 'rhs' && m.song === 'market');
  assert.equal(next.by, wa.id);
  // mini-game scores: checked, one per player every few seconds, passed on to the others
  a.send({ t: 'mgr', game: 'no-such-game', score: 10, rank: 'A' });
  a.send({ t: 'mgr', game: 'hoop', score: 5000000, rank: 'S' });
  a.send({ t: 'mgr', game: 'hoop', score: 48, rank: 'A' });
  a.send({ t: 'mgr', game: 'hoop', score: 60, rank: 'S' }); // too soon: dropped
  const mgr = await b.wait((m) => m.t === 'mgr');
  assert.equal(mgr.game, 'hoop'); assert.equal(mgr.score, 48); assert.equal(mgr.id, wa.id);
  await sleep(400);
  assert.ok(!b.msgs.some((m) => m.t === 'mgr' && m.score !== 48), 'only the one real score');

  // vending machines sell snacks and drinks
  const vend = SPOT_BY_ID.vend0;
  b.send({ t: 'move', x: vend.x, z: vend.z, ry: 0 });
  await sleep(50);
  b.send({ t: 'item', item: 'chips' });
  await a.wait((m) => m.t === 'i' && m.item === 'chips');
  b.send({ t: 'item', item: null });
  await a.wait((m) => m.t === 'i' && m.item === null);

  // drinks only at the shop
  b.send({ t: 'item', item: 'boba' });
  await b.wait((m) => m.t === 'deny' && m.what === 'item');
  b.send({ t: 'move', x: shop.x, z: shop.z, ry: 0 });
  await sleep(700); // (one purchase at a time: the island takes one every 0.6 s)
  b.send({ t: 'item', item: 'boba' });
  await a.wait((m) => m.t === 'i' && m.item === 'boba');

  // rides hand out one seat per chick
  c.send({ t: 'hello', name: '小藍', species: 'cat', style: 'fluffy', color: '#c4e4ff', acc: 'none', guest: `gc-${RUN}` });
  d.send({ t: 'hello', name: '小可', species: 'chick', style: 'mochi', color: '#e2bf98', acc: 'none', guest: `gd-${RUN}` });
  await c.wait((m) => m.t === 'welcome');
  await d.wait((m) => m.t === 'welcome');
  for (const x of [c, d]) x.send({ t: 'move', x: wheel.x, z: wheel.z, ry: 0 });
  await sleep(80);
  c.send({ t: 'act', a: 'ride', spot: 'wheel' });
  const rc = await c.wait((m) => m.t === 'a' && m.a === 'ride');
  d.send({ t: 'act', a: 'ride', spot: 'wheel' });
  const rd = await d.wait((m) => m.t === 'a' && m.a === 'ride' && m.spot !== rc.spot);
  assert.match(rc.spot, /^wheel-\d$/);
  assert.notEqual(rc.spot, rd.spot);

  // chat is filtered and relayed; spam is slowed down
  a.send({ t: 'chat', text: '靠北 打 0912345678' });
  const chat = await b.wait((m) => m.t === 'c');
  assert.ok(!chat.text.includes('靠北') && !chat.text.includes('0912'));
  a.send({ t: 'chat', text: 'again' });
  await a.wait((m) => m.t === 'sys' && /慢/.test(m.text));

  // three different reporters mute the chick
  for (const r of [b, c, d]) r.send({ t: 'report', id: wa.id, reason: 0 });
  await a.wait((m) => m.t === 'sys' && /禁言/.test(m.text));
  await sleep(1300);
  a.send({ t: 'quick', q: 0 });
  await a.wait((m) => m.t === 'sys' && /禁言/.test(m.text));

  // whiteboard: strokes are shared and kept for whoever asks later
  c.send({ t: 'stroke', c: 1, w: 1, p: [10, 10, 500, 500] });
  c.send({ t: 'move', x: WHITEBOARD.x + 1, z: WHITEBOARD.z, ry: 0 });
  await sleep(80);
  c.send({ t: 'stroke', c: 1, w: 1, p: [10, 10, 500, 500] });
  const st = await d.wait((m) => m.t === 'stroke');
  assert.deepEqual(st.st.p, [10, 10, 500, 500]);
  d.send({ t: 'board' });
  const bd = await d.wait((m) => m.t === 'board');
  assert.equal(bd.strokes.length, 1); // the far-away stroke was ignored
  c.send({ t: 'clearboard' });
  const cleared = await d.wait((m) => m.t === 'board');
  assert.equal(cleared.strokes.length, 0);

  // leaving is announced
  b.ws.close();
  await a.wait((m) => m.t === 'leave' && m.id === wb.id);
  for (const x of [a, c, d]) x.ws.close();
});

test('picnic mats: spread one, friends sit and share the basket, fold it away', { skip }, async () => {
  const a = client('ma'), b = client('mb');
  await Promise.all([a.open, b.open]);
  a.send({ t: 'hello', name: '野餐雞', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `pa-${RUN}` });
  const wa = await a.wait((m) => m.t === 'welcome');
  b.send({ t: 'hello', name: '朋友雞', species: 'panda', style: 'mochi', color: '#ffffff', acc: 'none', guest: `pb-${RUN}` });
  await b.wait((m) => m.t === 'welcome');

  // not on the main street
  a.send({ t: 'move', x: 0, z: 22, ry: 0 });
  await sleep(60);
  a.send({ t: 'mat', on: true, c: 1 });
  const no = await a.wait((m) => m.t === 'deny' && m.what === 'mat');
  assert.ok(no.msg.length > 0);

  // find a grassy place the rules allow
  let spot = null;
  for (let r = 30; r < 70 && !spot; r += 3) for (let k = 0; k < 24 && !spot; k++) {
    const x = Math.round(Math.sin(k / 24 * Math.PI * 2) * r * 10) / 10, z = Math.round(Math.cos(k / 24 * Math.PI * 2) * r * 10) / 10;
    if (!matProblem(x, z, [])) spot = { x, z };
  }
  assert.ok(spot, 'some grass for a mat');
  await sleep(2600); // mat requests are rate limited
  a.send({ t: 'move', x: spot.x, z: spot.z - MAT.ahead, ry: 0 });
  await sleep(60);
  a.send({ t: 'mat', on: true, c: 1 });
  const laid = await b.wait((m) => m.t === 'mat' && m.id === wa.id && m.mat);
  assert.ok(Math.abs(laid.mat.x - spot.x) < 0.05 && Math.abs(laid.mat.z - spot.z) < 0.05);

  // no snacks far from a mat
  b.send({ t: 'item', item: 'sandwich' });
  await b.wait((m) => m.t === 'deny' && m.what === 'item');
  // sit on it and open the basket
  const seat = matSeats(laid.mat)[2];
  b.send({ t: 'move', x: seat.x, z: seat.z, ry: 0 });
  await sleep(60);
  b.send({ t: 'act', a: 'sit', spot: `mat:${wa.id}:2` });
  const sat = await a.wait((m) => m.t === 'a' && m.a === 'sit');
  assert.equal(sat.spot, `mat:${wa.id}:2`);
  b.send({ t: 'item', item: 'sandwich' });
  await a.wait((m) => m.t === 'i' && m.item === 'sandwich');
  // a made-up mat seat is refused
  b.send({ t: 'act', a: 'sit', spot: 'mat:nobody123:0' });
  await b.wait((m) => m.t === 'deny' && m.what === 'act');

  // folding the mat stands everyone up
  await sleep(2600);
  a.send({ t: 'mat', on: false });
  await b.wait((m) => m.t === 'mat' && m.id === wa.id && m.mat === null);
  // leaving folds it too
  await sleep(2600);
  a.send({ t: 'mat', on: true, c: 0 });
  await b.wait((m) => m.t === 'mat' && m.id === wa.id && m.mat);
  a.ws.close();
  await b.wait((m) => m.t === 'mat' && m.id === wa.id && m.mat === null);
  b.ws.close();
});

test('beach volleyball: join a side, the penguins serve, hit it back, leave', { skip }, async () => {
  const a = client('va'), b = client('vb');
  await Promise.all([a.open, b.open]);
  a.send({ t: 'hello', name: '排球雞', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `va-${RUN}` });
  const wa = await a.wait((m) => m.t === 'welcome');
  b.send({ t: 'hello', name: '觀眾雞', species: 'cat', style: 'mochi', color: '#c9ccd6', acc: 'none', guest: `vb-${RUN}` });
  await b.wait((m) => m.t === 'welcome');

  // too far away to join
  b.send({ t: 'vb', k: 'join', c: 'volley', side: 1 });
  await b.wait((m) => m.t === 'deny' && m.what === 'vb');

  a.send({ t: 'move', x: VOLLEY.x - 3, z: VOLLEY.z, ry: 0 });
  await sleep(60);
  a.send({ t: 'vb', k: 'join', c: 'volley', side: 0 });
  const st = await b.wait((m) => m.t === 'vb' && m.s.teams[0].includes(wa.id));
  assert.equal(st.s.cur.to, 0, 'the penguins serve to us');
  assert.equal(st.s.cur.by, 'npc');
  assert.ok(st.s.cur.x1 < VOLLEY.x, 'it lands on our half');

  // playing alone you get a computer partner, who takes the balls that land nearer to them.
  // Wait for a ball that is ours to hit, run under it and hit it back (a few tries: timing on a
  // busy test machine can be loose).
  let s = st.s, hit = null;
  for (let tries = 0; tries < 6 && !hit; tries++) {
    const last = s.next ?? s.cur;
    const ours = last && last.to === 0 && !(s.next && s.cur.to === 0) && !s.pointAt;
    if (ours) {
      // a ball can only be played as it comes down within reach (see canReach): a volleyball's
      // arc is still overhead (above 2.6 m) until about 0.15 s before it lands, so go for it then
      await sleep(Math.max(0, (last.t1 - 0.05) * 1000 - Date.now()));
      a.send({ t: 'move', x: last.x1, z: last.z1, ry: 0 });
      a.send({ t: 'vb', k: 'hit', c: 'volley' });
      hit = await b.wait((m) => m.t === 'vb' && m.s.cur && m.s.cur.by === wa.id, 2500).catch(() => null);
      if (hit) break;
    }
    // like a client: once every flight we know of has landed, nudge the server on
    let next = null;
    for (let k = 0; k < 30 && !next; k++) {
      const known = s.next ?? s.cur;
      if (known && Date.now() / 1000 > known.t1 + 0.6) a.send({ t: 'vb', k: 'land', c: 'volley' });
      next = await b.wait((m) => m.t === 'vb' && m.c === 'volley', 700).catch(() => null);
    }
    assert.ok(next, 'the game moved on');
    s = next.s;
  }
  assert.ok(hit, 'we hit a ball back');
  assert.equal(hit.s.cur.to, 1);
  assert.ok(hit.s.cur.x1 > VOLLEY.x, 'aimed at the other half');

  // walking away leaves the court and the game stops
  a.send({ t: 'move', x: 0, z: 40, ry: 0 });
  const done = await b.wait((m) => m.t === 'vb' && !m.s.cur, 4000);
  assert.equal(done.s.teams[0].length, 0);
  a.ws.close(); b.ws.close();
});

test('sports centre: walk between floors, play badminton with the foxes, shoot hoops', { skip }, async () => {
  const a = client('ga'), b = client('gb');
  await Promise.all([a.open, b.open]);
  a.send({ t: 'hello', name: '球員雞', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `gya-${RUN}` });
  const wa = await a.wait((m) => m.t === 'welcome');
  b.send({ t: 'hello', name: '看球雞', species: 'dog', style: 'mochi', color: '#e9a15b', acc: 'none', guest: `gyb-${RUN}` });
  await b.wait((m) => m.t === 'welcome');

  // inside a gym floor the server keeps your position (it's far off the island)
  const f1 = liftArrive(GYM_FLOORS[0]);
  a.send({ t: 'move', x: f1.x, z: f1.z, ry: 0 });
  const mv = await b.wait((m) => m.t === 'm' && m.id === wa.id);
  assert.equal(mv.z, f1.z);

  // badminton: join, and the foxes serve to us
  const bd = { x: gymFloor('gym1').x, z: gymFloor('gym1').z - 1 }; // the badminton court (see shared/volley.ts)
  a.send({ t: 'move', x: bd.x + 3, z: bd.z, ry: 0 });
  await sleep(60);
  // no racket, no game
  a.send({ t: 'vb', k: 'join', c: 'badminton', side: 1 });
  const no = await a.wait((m) => m.t === 'deny' && m.what === 'vb');
  assert.match(no.msg, /球拍/);
  // borrow one from the fox coach by the court
  const fox = GYM_LENDERS.find((l) => l.id === 'coachfox');
  a.send({ t: 'move', x: fox.x, z: fox.z, ry: 0 });
  await sleep(60);
  a.send({ t: 'item', item: 'racket' });
  await b.wait((m) => m.t === 'i' && m.item === 'racket');
  a.send({ t: 'move', x: bd.x + 3, z: bd.z, ry: 0 });
  await sleep(300);
  a.send({ t: 'vb', k: 'join', c: 'badminton', side: 1 });
  const st = await b.wait((m) => m.t === 'vb' && m.c === 'badminton' && m.s.teams[1].includes(wa.id));
  assert.equal(st.s.cur.to, 1);
  assert.equal(st.s.cur.by, 'npc');
  await sleep(300); // court messages are rate limited
  a.send({ t: 'vb', k: 'leave' });
  await b.wait((m) => m.t === 'vb' && m.c === 'badminton' && !m.s.cur);

  // the lobby's drinks machine sells sports drinks
  const gv = SPOT_BY_ID.gymvend;
  a.send({ t: 'move', x: gv.x, z: gv.z, ry: 0 });
  await sleep(60);
  a.send({ t: 'item', item: 'sportsdrink' });
  await b.wait((m) => m.t === 'i' && m.item === 'sportsdrink');

  // 4F: stand on a throwing spot and shoot; only allowed there
  a.send({ t: 'emote', e: 'shoot' });
  const hs = hoopSpot(HOOPS[1]);
  await sleep(800);
  a.send({ t: 'move', x: hs.x, z: hs.z + 0.5, ry: 0 });
  await sleep(60);
  a.send({ t: 'act', a: 'play', spot: HOOPS[1].id });
  await b.wait((m) => m.t === 'a' && m.id === wa.id && m.spot === HOOPS[1].id);
  a.send({ t: 'emote', e: 'shoot' });
  const e = await b.wait((m) => m.t === 'e' && m.id === wa.id);
  assert.equal(e.e, 'shoot');
  assert.ok(!b.msgs.some((m) => m.t === 'e' && m.e === 'shoot' && m.id === wa.id), 'the shot from the street was not relayed');
  a.ws.close(); b.ws.close();
});

test('each meeting room has its own whiteboard, and a reconnect keeps your place', { skip }, async () => {
  const a = client('wa'), b = client('wb');
  await Promise.all([a.open, b.open]);
  a.send({ t: 'hello', name: '畫畫雞', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `wba-${RUN}` });
  await a.wait((m) => m.t === 'welcome');
  b.send({ t: 'hello', name: '看畫雞', species: 'cat', style: 'mochi', color: '#c9ccd6', acc: 'none', guest: `wbb-${RUN}` });
  await b.wait((m) => m.t === 'welcome');
  const beach = BOARDS.find((x) => x.id === 'm1');
  a.send({ t: 'move', x: beach.x + 1, z: beach.z, ry: 0 });
  await sleep(60);
  a.send({ t: 'clearboard', b: 'm1' });
  await b.wait((m) => m.t === 'board' && m.b === 'm1');
  a.send({ t: 'stroke', b: 'm1', c: 2, w: 0, p: [100, 100, 200, 200] });
  const st = await b.wait((m) => m.t === 'stroke');
  assert.equal(st.b, 'm1');
  b.send({ t: 'board', b: 'm1' });
  const m1 = await b.wait((m) => m.t === 'board' && m.b === 'm1' && m.strokes.length === 1);
  assert.deepEqual(m1.strokes[0].p, [100, 100, 200, 200]);
  await sleep(1600); // board reads are rate limited
  b.send({ t: 'board', b: 'm2' });
  const m2 = await b.wait((m) => m.t === 'board' && m.b === 'm2');
  assert.ok(!m2.strokes.some((x) => x.c === 2 && x.p[0] === 100), 'the beach drawing is not on the forest board');

  // the conference: step up to the podium and draw on the slide screen
  const pod = SPOT_BY_ID.podium;
  a.send({ t: 'move', x: pod.x, z: pod.z + 0.5, ry: 0 });
  await sleep(60);
  a.send({ t: 'act', a: 'play', spot: 'podium' });
  await b.wait((m) => m.t === 'a' && m.spot === 'podium');
  a.send({ t: 'stroke', b: 'conf', c: 0, w: 1, p: [10, 10, 900, 500] });
  const slide = await b.wait((m) => m.t === 'stroke' && m.b === 'conf');
  assert.deepEqual(slide.st.p, [10, 10, 900, 500]);

  // the pier sticks out past the island's edge, and you can still walk out on it and fish
  const end = dockAt(18);
  a.send({ t: 'act', a: 'idle' });
  a.send({ t: 'move', x: end.x, z: end.z, ry: 0 });
  const onPier = await b.wait((m) => m.t === 'm' && Math.abs(m.x - end.x) < 0.01 && Math.abs(m.z - end.z) < 0.01);
  assert.ok(Math.hypot(onPier.x, onPier.z) > WALK_RADIUS, 'out past the edge, on the planks');
  const fs = FISH_SPOTS[6];
  a.send({ t: 'move', x: fs.x, z: fs.z, ry: 0 });
  await sleep(60);
  a.send({ t: 'act', a: 'fish', spot: fs.id });
  await b.wait((m) => m.t === 'a' && m.a === 'fish' && m.spot === fs.id);
  a.send({ t: 'emote', e: 'catch' });
  await b.wait((m) => m.t === 'e' && m.e === 'catch');

  // a reconnecting client says where it was and carries on from there
  const c = client('wc');
  await c.open;
  c.send({ t: 'hello', name: '回來雞', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `wbc-${RUN}`, x: 40.5, z: -30.25, ry: 1 });
  const wc = await c.wait((m) => m.t === 'welcome');
  const me = wc.players.find((p) => p.id === wc.id);
  assert.equal(me.x, 40.5); assert.equal(me.z, -30.25);
  // ...but not somewhere it can't be
  const d = client('wd');
  await d.open;
  d.send({ t: 'hello', name: '亂跑雞', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `wbd-${RUN}`, x: 300, z: 300, ry: 0 });
  const wd = await d.wait((m) => m.t === 'welcome');
  const p = wd.players.find((q) => q.id === wd.id);
  assert.ok(Math.hypot(p.x, p.z) < 60, 'sent back to the gate');
  for (const x of [a, b, c, d]) x.ws.close();
});

test('5F pool: swimwear only at the swim shop, and everyone sees it', { skip }, async () => {
  const a = client('pa'), b = client('pb');
  await Promise.all([a.open, b.open]);
  a.send({ t: 'hello', name: '泳客雞', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `pla-${RUN}` });
  const wa = await a.wait((m) => m.t === 'welcome');
  b.send({ t: 'hello', name: '看泳雞', species: 'cat', style: 'mochi', color: '#c9ccd6', acc: 'none', guest: `plb-${RUN}` });
  await b.wait((m) => m.t === 'welcome');
  // far from the shop: no
  a.send({ t: 'wear', wear: 'ring-duck' });
  const no = await a.wait((m) => m.t === 'deny');
  assert.match(no.msg, /泳衣店/);
  // at the shop on 5F: yes, and the friend sees it
  const shop = SPOT_BY_ID.swimshop;
  a.send({ t: 'move', x: shop.x, z: shop.z, ry: 0 });
  await b.wait((m) => m.t === 'm' && m.id === wa.id);
  await sleep(900);
  a.send({ t: 'wear', wear: 'ring-duck' });
  const w = await b.wait((m) => m.t === 'w' && m.id === wa.id);
  assert.equal(w.wear, 'ring-duck');
  // made-up swimwear is ignored; taking it off works anywhere
  await sleep(900);
  a.send({ t: 'wear', wear: 'gold-armor' });
  await sleep(900);
  a.send({ t: 'wear', wear: null });
  const off = await b.wait((m) => m.t === 'w' && m.id === wa.id && m.wear === null);
  assert.equal(off.wear, null);
  // the dive shop by the pier sells swimwear too, and the reef under the sea is somewhere you can be
  const dive = SPOT_BY_ID.diveshop;
  a.send({ t: 'move', x: dive.x, z: dive.z, ry: 0 });
  await b.wait((m) => m.t === 'm' && m.id === wa.id && Math.abs(m.x - dive.x) < 0.01);
  await sleep(900);
  a.send({ t: 'wear', wear: 'ring-blue' });
  assert.equal((await b.wait((m) => m.t === 'w' && m.id === wa.id && m.wear)).wear, 'ring-blue');
  // in swimwear you can walk on into the sea and swim; a friend without it stops at the beach
  const sea = { x: Math.sin(-0.6) * 112, z: Math.cos(-0.6) * 112 };
  a.send({ t: 'move', x: sea.x, z: sea.z, ry: 0.5 });
  const swum = await b.wait((m) => m.t === 'm' && m.id === wa.id && m.ry === 0.5);
  assert.ok(Math.abs(swum.x - sea.x) < 0.05, 'swimming in the sea');
  b.send({ t: 'move', x: sea.x, z: sea.z, ry: 0.5 });
  const dry = await a.wait((m) => m.t === 'm' && m.id !== wa.id && m.ry === 0.5);
  assert.ok(Math.hypot(dry.x, dry.z) <= 101.01, 'no swimwear: kept on the beach');
  a.send({ t: 'move', x: reefEntry.x, z: reefEntry.z, ry: 0 });
  const under = await b.wait((m) => m.t === 'm' && m.id === wa.id && m.z > 300);
  assert.equal(under.z, reefEntry.z);
  // the library lends picture books at its desk (and only there)
  a.send({ t: 'item', item: 'book' });
  assert.match((await a.wait((m) => m.t === 'deny' && m.what === 'item')).msg, /店裡/);
  const desk = SPOT_BY_ID.libdesk;
  a.send({ t: 'move', x: desk.x, z: desk.z, ry: 0 });
  await b.wait((m) => m.t === 'm' && m.id === wa.id && Math.abs(m.x - desk.x) < 0.01);
  a.send({ t: 'item', item: 'book' });
  await b.wait((m) => m.t === 'i' && m.id === wa.id && m.item === 'book');
  a.ws.close(); b.ws.close();
});

test('swan boats: steer one round its stretch of sea, a friend sits beside, back to the jetty', { skip }, async () => {
  const a = client('sa'), b = client('sb');
  await Promise.all([a.open, b.open]);
  a.send({ t: 'hello', name: '船長雞', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `sa-${RUN}` });
  const wa = await a.wait((m) => m.t === 'welcome');
  b.send({ t: 'hello', name: '乘客雞', species: 'panda', style: 'mochi', color: '#ffffff', acc: 'none', guest: `sb-${RUN}` });
  const wb = await b.wait((m) => m.t === 'welcome');
  // walk out along the jetty (past the usual edge of the island)
  const jet = wfAt(106.7, SWAN_JETTY.l + 0.8);
  a.send({ t: 'move', x: jet.x, z: jet.z, ry: 0 });
  const onJetty = await b.wait((m) => m.t === 'm' && m.id === wa.id);
  assert.ok(Math.abs(onJetty.x - jet.x) < 0.05, 'the jetty is walkable');
  // the passenger seat waits for someone at the stick
  b.send({ t: 'move', x: jet.x, z: jet.z, ry: 0 });
  await sleep(80);
  a.send({ t: 'act', a: 'drive', spot: 'swan0' });
  await b.wait((m) => m.t === 'a' && m.id === wa.id && m.spot === 'swan0');
  b.send({ t: 'act', a: 'sit', spot: 'swan0p' });
  const sat = await a.wait((m) => m.t === 'a' && m.id === wb.id && m.spot === 'swan0p');
  assert.equal(sat.a, 'sit');
  const c = client('sc'); await c.open;
  c.send({ t: 'hello', name: '第三雞', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `sc-${RUN}` });
  await c.wait((m) => m.t === 'welcome');
  c.send({ t: 'move', x: jet.x, z: jet.z, ry: 0 }); await sleep(80);
  c.send({ t: 'act', a: 'sit', spot: 'swan0p' });
  assert.match((await c.wait((m) => m.t === 'deny')).msg, /坐滿/);
  // out on the water: inside the ropes is fine, past them is not
  const lake = wfAt(118, 10);
  a.send({ t: 'move', x: lake.x, z: lake.z, ry: 1 });
  const m1 = await b.wait((m) => m.t === 'm' && m.id === wa.id && m.ry === 1);
  assert.ok(Math.abs(m1.x - lake.x) < 0.05);
  const past = wfAt(140, 10);
  a.send({ t: 'move', x: past.x, z: past.z, ry: 2 });
  await sleep(200);
  assert.ok(!b.msgs.some((m) => m.t === 'm' && m.id === wa.id && m.ry === 2), 'no swan past the ropes');
  // back at the jetty: off, and nothing is left parked anywhere
  a.send({ t: 'move', x: SWAN_BERTHS[0].x, z: SWAN_BERTHS[0].z, ry: 0 });
  a.send({ t: 'act', a: 'idle' });
  await b.wait((m) => m.t === 'a' && m.id === wa.id && m.a === 'idle');
  await sleep(150);
  assert.ok(!b.msgs.some((m) => m.t === 'park'), 'swans are tied up again, not parked');
  a.ws.close(); b.ws.close(); c.ws.close();
});

test('blocking is both ways: neither sees the other, nothing passes between them, until unblocked', { skip }, async () => {
  const run = Date.now().toString(36); // fresh devices each run (block lists are kept)
  const a = client('ba'), b = client('bb'), c = client('bc');
  await Promise.all([a.open, b.open, c.open]);
  a.send({ t: 'hello', name: '封鎖者', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `ba${run}`, x: 10, z: 30, ry: 0 });
  const wa = await a.wait((m) => m.t === 'welcome');
  b.send({ t: 'hello', name: '被封鎖', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `bb${run}`, x: 11, z: 30, ry: 0 });
  const wb = await b.wait((m) => m.t === 'welcome');
  c.send({ t: 'hello', name: '路人', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `bc${run}`, x: 12, z: 30, ry: 0 });
  await c.wait((m) => m.t === 'welcome');
  await a.wait((m) => m.t === 'join' && m.p.id === wb.id);

  a.send({ t: 'block', id: wb.id });
  const list = await a.wait((m) => m.t === 'blocks');
  assert.equal(list.list.length, 1); assert.equal(list.list[0].n, '被封鎖');
  await a.wait((m) => m.t === 'leave' && m.id === wb.id);
  await b.wait((m) => m.t === 'leave' && m.id === wa.id);
  // nothing between them; the others still see both
  b.send({ t: 'chat', text: '你好嗎' });
  await c.wait((m) => m.t === 'c' && m.id === wb.id);
  a.send({ t: 'move', x: 10.5, z: 30, ry: 0 });
  await c.wait((m) => m.t === 'm' && m.id === wa.id);
  await sleep(300);
  assert.ok(!a.msgs.some((m) => (m.t === 'c' || m.t === 'm') && m.id === wb.id), 'a hears nothing from b');
  assert.ok(!b.msgs.some((m) => m.t === 'm' && m.id === wa.id), 'b sees nothing of a');
  // coming back in: still apart
  const b2 = client('bb2'); await b2.open; b.ws.close(); await sleep(200);
  b2.send({ t: 'hello', name: '被封鎖', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `bb${run}`, x: 11, z: 30, ry: 0 });
  const wb2 = await b2.wait((m) => m.t === 'welcome');
  assert.ok(!wb2.players.some((p) => p.id === wa.id), 'a not in b\'s list on arrival');
  await sleep(300);
  assert.ok(!a.msgs.some((m) => m.t === 'join' && m.p.id === wb2.id), 'nor b announced to a');
  // unblock: they see each other again at once
  await sleep(1600);
  a.send({ t: 'unblock', k: list.list[0].k });
  const after = await a.wait((m) => m.t === 'blocks');
  assert.equal(after.list.length, 0);
  await a.wait((m) => m.t === 'join' && m.p.id === wb2.id);
  await b2.wait((m) => m.t === 'join' && m.p.id === wa.id);
});

test('friends: asked face to face, private messages only between friends, slowed down, ended by a block', { skip }, async () => {
  const run = Date.now().toString(36);
  const a = client('fa'), b = client('fb'), c = client('fc');
  await Promise.all([a.open, b.open, c.open]);
  const hi = (x, name, g) => x.send({ t: 'hello', name, species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `${g}${run}`, x: 14, z: 30, ry: 0 });
  hi(a, '好友甲', 'fa'); const wa = await a.wait((m) => m.t === 'welcome');
  hi(b, '好友乙', 'fb'); const wb = await b.wait((m) => m.t === 'welcome');
  hi(c, '路人丙', 'fc'); await c.wait((m) => m.t === 'welcome');
  await a.wait((m) => m.t === 'join' && m.p.id === wb.id);
  // not friends yet: no private messages
  a.send({ t: 'frList' });
  assert.equal((await a.wait((m) => m.t === 'frList')).list.length, 0);
  // asked, said no, asked again, said yes
  await sleep(1600); a.send({ t: 'fr', to: wb.id });
  const ask = await b.wait((m) => m.t === 'frAsk');
  assert.equal(ask.name, '好友甲');
  b.send({ t: 'frAns', from: wa.id, yes: false });
  await a.wait((m) => m.t === 'frNo');
  await sleep(1600); a.send({ t: 'fr', to: wb.id }); await b.wait((m) => m.t === 'frAsk');
  // someone else can't answer for b
  c.send({ t: 'frAns', from: wa.id, yes: true }); await sleep(300);
  assert.ok(!c.msgs.some((m) => m.t === 'frNew'));
  await sleep(1600); b.send({ t: 'frAns', from: wa.id, yes: true });
  const na = await a.wait((m) => m.t === 'frNew'), nb = await b.wait((m) => m.t === 'frNew');
  assert.equal(na.n, '好友乙'); assert.equal(nb.n, '好友甲');
  // a private message: only b gets it, and it's kept
  a.send({ t: 'dm', k: na.k, text: '晚上一起去夜市' });
  assert.equal((await a.wait((m) => m.t === 'dm' && m.me)).text, '晚上一起去夜市');
  const got = await b.wait((m) => m.t === 'dm' && !m.me);
  assert.equal(got.k, nb.k); assert.equal(got.n, '好友甲');
  await sleep(300); assert.ok(!c.msgs.some((m) => m.t === 'dm'), 'nobody else hears it');
  await sleep(600); b.send({ t: 'dmLoad', k: nb.k });
  assert.deepEqual((await b.wait((m) => m.t === 'dmHist')).list.map((d) => [d.me, d.text]), [[false, '晚上一起去夜市']]);
  // too fast: slowed down
  await sleep(1100); a.send({ t: 'dm', k: na.k, text: '一' }); a.send({ t: 'dm', k: na.k, text: '二' });
  await a.wait((m) => m.t === 'deny' && m.what === 'dm');
  // to a stranger's code: refused
  await sleep(1100); c.send({ t: 'dm', k: na.k, text: '你好' });
  assert.match((await c.wait((m) => m.t === 'deny' && m.what === 'dm')).msg, /好友/);
  // a block ends the friendship
  await sleep(1600); a.send({ t: 'block', id: wb.id }); const bl = await a.wait((m) => m.t === 'blocks');
  await sleep(900); a.send({ t: 'frList' });
  assert.equal((await a.wait((m) => m.t === 'frList')).list.length, 0);
  await sleep(1600); a.send({ t: 'unblock', k: bl.list[0].k }); await a.wait((m) => m.t === 'blocks');
});

test('group chats: made with friends, everyone in it hears, someone brought in, someone leaves', { skip }, async () => {
  const run = Date.now().toString(36);
  const cs = ['ga', 'gb', 'gc', 'gd'].map((n) => client(n));
  await Promise.all(cs.map((c) => c.open));
  const [a, b, c, d] = cs, names = ['群主甲', '成員乙', '成員丙', '路人丁'];
  const w = [];
  for (let i = 0; i < 4; i++) { cs[i].send({ t: 'hello', name: names[i], species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `g${i}${run}`, x: 16 + i, z: 30, ry: 0 }); w.push(await cs[i].wait((m) => m.t === 'welcome')); }
  await a.wait((m) => m.t === 'join' && m.p.id === w[3].id);
  // a befriends b and c
  const keys = {};
  for (const [x, i] of [[b, 1], [c, 2]]) {
    await sleep(1600); a.send({ t: 'fr', to: w[i].id }); await x.wait((m) => m.t === 'frAsk');
    x.send({ t: 'frAns', from: w[0].id, yes: true });
    keys[i] = (await a.wait((m) => m.t === 'frNew')).k; keys[0] = (await x.wait((m) => m.t === 'frNew')).k;
  }
  // a group with b only (d isn't a friend: left out even if asked for)
  await sleep(1600); a.send({ t: 'gpNew', name: '夜市吃貨團', ks: [keys[1], 'zzzzzzzzzz'] });
  const up = await b.wait((m) => m.t === 'gpUp'); await a.wait((m) => m.t === 'gpUp');
  assert.equal(up.n, '夜市吃貨團');
  b.send({ t: 'gm', g: up.g, text: '大家好' });
  assert.equal((await a.wait((m) => m.t === 'gm')).text, '大家好');
  await sleep(200); assert.ok(!c.msgs.some((m) => m.t === 'gm') && !d.msgs.some((m) => m.t === 'gm'), 'not in it: hears nothing');
  // d can't post or read
  d.send({ t: 'gm', g: up.g, text: '我也要' }); await d.wait((m) => m.t === 'deny' && m.what === 'gp');
  // a brings c in; then c hears and sees the history
  await sleep(1600); a.send({ t: 'gpAdd', g: up.g, k: keys[2] }); await c.wait((m) => m.t === 'gpUp');
  await sleep(1100); a.send({ t: 'gm', g: up.g, text: '丙來了' });
  await b.wait((m) => m.t === 'gm' && m.text === '丙來了'); await c.wait((m) => m.t === 'gm' && m.text === '丙來了');
  c.send({ t: 'gmLoad', g: up.g });
  const h = await c.wait((m) => m.t === 'gmHist');
  assert.deepEqual(h.list.map((x) => x.text), ['大家好', '丙來了']); assert.equal(h.members.length, 3); assert.equal(h.owner, false);
  // b leaves: no longer hears; the list says so
  await sleep(1600); b.send({ t: 'gpLeave', g: up.g }); await b.wait((m) => m.t === 'gpUp' && m.gone);
  await sleep(1100); c.send({ t: 'gm', g: up.g, text: '乙走了' }); await a.wait((m) => m.t === 'gm' && m.text === '乙走了');
  await sleep(300); assert.ok(!b.msgs.some((m) => m.t === 'gm' && m.text === '乙走了'));
  await sleep(900); b.send({ t: 'frList' }); assert.equal(((await b.wait((m) => m.t === 'frList')).groups ?? []).length, 0);
  // only the one who made it takes people out
  await sleep(1600); c.send({ t: 'gpLeave', g: up.g, k: keys[0] }); await c.wait((m) => m.t === 'deny' && m.what === 'gp');
});

test('a race at the circuit: laps count only round the track, a shortcut or a jump does not, and it ends with times', { skip, timeout: 120_000 }, async () => {
  const run = Date.now().toString(36);
  const a = client('ra'), b = client('rb');
  await Promise.all([a.open, b.open]);
  const at = (s, off = 0) => trackAt(s, off);
  const p0 = at(-12);
  a.send({ t: 'hello', name: '車手甲', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `ra${run}`, x: p0.x, z: p0.z, ry: 0 });
  await a.wait((m) => m.t === 'welcome');
  b.send({ t: 'hello', name: '車手乙', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `rb${run}`, x: 0, z: 30, ry: 0 });
  await b.wait((m) => m.t === 'welcome');
  // away from the circuit: refused
  b.send({ t: 'race', k: 'join', car: 'blue' });
  await b.wait((m) => m.t === 'deny' && m.what === 'race');
  a.send({ t: 'race', k: 'join', car: 'red' });
  const st = await a.wait((m) => m.t === 'race' && m.r.racers.length === 1);
  assert.equal(st.r.racers[0].car, 'red'); assert.equal(st.r.ai, RACE.cars - 1);
  await a.wait((m) => m.t === 'a' && m.spot === 'car:red').catch(() => {});
  // wait for the lights
  await sleep(Math.max(0, st.r.start - st.r.now) + 300);
  const drive = async (from, to, step = 3) => { for (let s2 = from; s2 <= to; s2 += step) { const q = at(s2); a.send({ t: 'move', x: q.x, z: q.z, ry: q.ry }); await sleep(100); } };
  // a teleport to the far side of the track gives nothing
  const far = at(TRACK.L / 2); a.send({ t: 'move', x: far.x, z: far.z, ry: 0 }); await sleep(150);
  const back = at(-12); a.send({ t: 'move', x: back.x, z: back.z, ry: 0 }); await sleep(1200);
  // three laps (and the run-up from the grid) at 30 m/s
  await drive(-12, RACE.laps * TRACK.L + 8);
  const end = await a.wait((m) => m.t === 'raceEnd', 15000);
  assert.equal(end.results.length, 1);
  const ms = end.results[0].ms;
  assert.ok(ms !== null && ms > 40_000 && ms < 80_000, `a plausible time: ${ms}`);
  assert.ok(end.best.some((x) => x.name === '車手甲'));
});

test('a sea swim race: swimwear needed, buoys in order, a skipped buoy counts for nothing, and it ends with times', { skip, timeout: 120_000 }, async () => {
  const run = Date.now().toString(36);
  const a = client('sa');
  await a.open;
  const shop = SPOT_BY_ID.diveshop, tent = swimAt(SWIM_RACE.tent.r, SWIM_RACE.tent.l);
  a.send({ t: 'hello', name: '泳將甲', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: `sa${run}`, x: tent.x, z: tent.z, ry: 0 });
  await a.wait((m) => m.t === 'welcome');
  // no swimwear: refused
  a.send({ t: 'swim', k: 'join' });
  const no = await a.wait((m) => m.t === 'deny' && m.what === 'swim');
  assert.match(no.msg, /泳衣/);
  // to the dive shop for a suit, and back to the tent
  const walk = async (from, to, step = 1.2) => { const n = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / step); for (let i = 1; i <= n; i++) { a.send({ t: 'move', x: from.x + ((to.x - from.x) * i) / n, z: from.z + ((to.z - from.z) * i) / n, ry: 0 }); await sleep(160); } };
  a.send({ t: 'move', x: shop.x, z: shop.z, ry: 0 }); await sleep(900);
  a.send({ t: 'wear', wear: 'ring-blue' }); await sleep(400);
  a.send({ t: 'move', x: tent.x, z: tent.z, ry: 0 }); await sleep(900);
  a.send({ t: 'swim', k: 'join' });
  const st = await a.wait((m) => m.t === 'swim' && m.r.racers.length === 1);
  assert.equal(st.r.ai, SWIM_RACE.swimmers - 1);
  const s0 = swimSlot(st.r.racers[0].slot);
  await walk(tent, s0, 1.0);
  await sleep(Math.max(0, st.r.start - Date.now()) + 300);
  // straight past buoy 1 to buoy 2 and in under the arch: nothing counts
  const b1 = swimCheckpoint(0), b2 = swimCheckpoint(1), arch = swimCheckpoint(2);
  const far = swimAt(119, 0);
  await walk(s0, far); await walk(far, b2); await walk(b2, arch);
  a.send({ t: 'swim', k: 'join' }); // (already in: ignored)
  await sleep(300);
  // then properly, twice round
  let at = arch;
  for (let lap = 0; lap < SWIM_RACE.laps; lap++) { await walk(at, b1); await walk(b1, b2); await walk(b2, arch); at = arch; }
  const end = await a.wait((m) => m.t === 'swimEnd', 15000);
  assert.equal(end.results.length, 1);
  const ms = end.results[0].ms;
  assert.ok(ms !== null && ms > 20_000, `a plausible time: ${ms}`);
  assert.ok(end.best.some((x) => x.name === '泳將甲'));
});

test('the server refuses made-up islands and too many connections from one address', { skip }, async () => {
  const bad = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws/anything-goes`);
  assert.equal(await new Promise((res) => { bad.onopen = () => res('open'); bad.onerror = () => res('refused'); }), 'refused');
  const join = await (await fetch(`${BASE}/api/join?island=hacker-island`)).json();
  assert.match(join.island, /^island-\d+$/);
  const name = `island-${800 + Math.floor(Math.random() * 99)}`;
  const socks = [];
  for (let i = 0; i < 21; i++) {
    const ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws/${name}`);
    socks.push(await new Promise((res) => { ws.onopen = () => res('open'); ws.onerror = () => res('refused'); }));
    if (socks.at(-1) === 'open') socks[socks.length - 1] = ws;
  }
  assert.equal(socks.filter((s) => s === 'refused').length, 1);
  for (const s of socks) if (s !== 'refused') s.close();
});

test('today\'s quests: listed on joining, paid once each, never for one not on your list', { skip }, async () => {
  const { questsFor, QUEST, SHOPS, SPOTS } = await import('../src/shared/constants.ts');
  const { twTime } = await import('../src/shared/stocks.ts');
  const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`chick:${s}`)))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  const day = twTime(Date.now() / 1000).date;
  // a guest whose three include buying a snack, and one whose don't
  let yes = null, no = null;
  for (let i = 0; i < 400 && (!yes || !no); i++) { const g = `qt-${Date.now()}-${i}`, l = questsFor(`g:${await hash(g)}`, day); if (l.includes('snack')) yes ??= g; else no ??= g; }
  const shop = SPOTS.find((s) => s.kind === 'shop' && SHOPS[s.id]?.items.includes('boba'));
  for (const [g, onList] of [[yes, true], [no, false]]) {
    const c = client(g); await c.open;
    c.send({ t: 'hello', name: '任務雞', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: g });
    await c.wait((m) => m.t === 'welcome');
    const q = await c.wait((m) => m.t === 'quests');
    assert.equal(q.list.length, QUEST.perDay); assert.deepEqual(q.done, []); assert.equal(q.list.includes('snack'), onList);
    c.send({ t: 'move', x: shop.x, z: shop.z, ry: 0 }); await sleep(150);
    c.send({ t: 'item', item: 'boba' });
    if (onList) {
      const d = await c.wait((m) => m.t === 'quests' && !!m.just);
      assert.equal(d.just.q, 'snack'); assert.equal(d.just.pay, QUEST.pay); assert.deepEqual(d.done, ['snack']);
      // paid into 零用錢 (which starts small), not the stock account
      const { POCKET } = await import('../src/shared/constants.ts');
      const { ITEM_PRICE } = await import('../src/shared/constants.ts');
      assert.equal(d.just.life, POCKET.start - ITEM_PRICE.boba + QUEST.pay); // (the boba paid for, then the quest)
      // the same again: nothing more
      c.send({ t: 'item', item: null }); await sleep(100); c.send({ t: 'item', item: 'boba' });
      await assert.rejects(c.wait((m) => m.t === 'quests' && !!m.just, 1500));
    } else {
      await assert.rejects(c.wait((m) => m.t === 'quests' && !!m.just, 1500));
    }
    c.ws.close();
  }
});

test('food costs 零用錢: paid at a stall, at the store\'s counter, and for a go at a night-market game', { skip }, async () => {
  const { ITEM_PRICE, GAME_FEE, POCKET, SPOT_BY_ID: S } = await import('../src/shared/constants.ts');
  const g = crypto.randomUUID(), c = client('buyer'); await c.open;
  c.send({ t: 'hello', name: '買東西', species: 'chick', style: 'mochi', color: '#ffe066', acc: 'none', guest: g });
  await c.wait((m) => m.t === 'welcome'); await sleep(300);
  const go = async (id) => { const s = S[id]; c.send({ t: 'move', x: s.x, z: s.z, ry: 0 }); await sleep(200); };
  // a stall: paid on the spot
  const { SHOPS } = await import('../src/shared/constants.ts');
  const bobaAt = Object.values(S).find((s) => s.kind === 'shop' && SHOPS[s.id]?.items.includes('boba'));
  await go(bobaAt.id); c.send({ t: 'item', item: 'boba' });
  const l1 = await c.wait((m) => m.t === 'life');
  assert.equal(l1.life, POCKET.start - ITEM_PRICE.boba);
  // the store: taken off the fridge for nothing, paid at the counter
  await sleep(700); await go('storefridge'); c.send({ t: 'item', item: 'milk' });
  await assert.rejects(c.wait((m) => m.t === 'life', 1200));
  await go('store'); c.send({ t: 'pay', k: 'store' });
  const p1 = await c.wait((m) => m.t === 'paid' && m.k === 'store');
  assert.equal(p1.life, l1.life - ITEM_PRICE.milk);
  // a night-market game: no prize without paying for a go, and one prize a go
  await sleep(700); await go('nm-balloon'); c.send({ t: 'item', item: 'balloon' });
  await c.wait((m) => m.t === 'deny' && m.what === 'item');
  c.send({ t: 'pay', k: 'nm-balloon' });
  const p2 = await c.wait((m) => m.t === 'paid' && m.k === 'nm-balloon');
  assert.equal(p2.life, p1.life - GAME_FEE['nm-balloon']);
  c.send({ t: 'item', item: 'balloon' }); await sleep(300);
  c.send({ t: 'item', item: null }); await sleep(100); c.send({ t: 'item', item: 'balloon' });
  await c.wait((m) => m.t === 'deny' && m.what === 'item');
  c.ws.close();
});
