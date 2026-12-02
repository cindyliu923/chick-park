// Live test against a running server: BASE=http://127.0.0.1:8787 node --test tests/multiplayer.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BASE;
const skip = !BASE && 'set BASE to a running server (npm run dev) to run this test';
const ISLAND = `test-${Date.now() % 1e6}`;

function client(name) {
  const ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws/${ISLAND}`);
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
    wait: (pred, ms = 3000) => {
      const found = msgs.find(pred);
      if (found) { msgs.splice(msgs.indexOf(found), 1); return Promise.resolve(found); }
      return new Promise((resolve, reject) => {
        const w = { pred, resolve: (m) => { clearTimeout(timer); msgs.splice(msgs.indexOf(m), 1); resolve(m); } };
        const timer = setTimeout(() => reject(new Error(`${name}: timed out`)), ms);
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

  a.send({ t: 'hello', name: '白癡', look: 'mochi', color: '#ffe066', acc: 'none', guest: 'ga' });
  await a.wait((m) => m.t === 'err' && m.code === 'name');

  a.send({ t: 'hello', name: '小黃', look: 'mochi', color: '#ffe066', acc: 'bow', guest: 'ga' });
  const wa = await a.wait((m) => m.t === 'welcome');
  assert.equal(wa.players.length, 1);

  b.send({ t: 'hello', name: '小粉', look: 'egg', color: '#ffc6d9', acc: 'hat', guest: 'gb' });
  const wb = await b.wait((m) => m.t === 'welcome');
  assert.equal(wb.players.length, 2);
  const join = await a.wait((m) => m.t === 'join');
  assert.equal(join.p.name, '小粉');

  // movement is relayed and clamped to the island
  a.send({ t: 'move', x: 99, z: 0, ry: 1 });
  const mv = await b.wait((m) => m.t === 'm' && m.id === wa.id);
  assert.ok(mv.x <= 14.6 + 1e-9);

  // spots: too far is denied, then one chick at a time
  a.send({ t: 'act', a: 'drum', spot: 'drum' });
  await a.wait((m) => m.t === 'deny');
  a.send({ t: 'move', x: -9.0, z: -1.5, ry: 0 });
  b.send({ t: 'move', x: -9.2, z: -1.2, ry: 0 });
  await sleep(100);
  a.send({ t: 'act', a: 'drum', spot: 'drum' });
  await b.wait((m) => m.t === 'a' && m.id === wa.id && m.a === 'drum');
  b.send({ t: 'act', a: 'drum', spot: 'drum' });
  const deny = await b.wait((m) => m.t === 'deny');
  assert.match(deny.msg, /有小雞/);

  // drinks only at the shop
  b.send({ t: 'item', item: 'boba' });
  await b.wait((m) => m.t === 'deny' && m.what === 'item');
  b.send({ t: 'move', x: 8.0, z: -1.5, ry: 0 });
  await sleep(50);
  b.send({ t: 'item', item: 'boba' });
  await a.wait((m) => m.t === 'i' && m.item === 'boba');

  // chat is filtered and relayed; spam is slowed down
  a.send({ t: 'chat', text: '靠北 打 0912345678' });
  const chat = await b.wait((m) => m.t === 'c');
  assert.ok(!chat.text.includes('靠北') && !chat.text.includes('0912'));
  a.send({ t: 'chat', text: 'again' });
  await a.wait((m) => m.t === 'sys' && /慢/.test(m.text));

  // three different reporters mute the chick
  c.send({ t: 'hello', name: '小藍', look: 'fluffy', color: '#c4e4ff', acc: 'none', guest: 'gc' });
  d.send({ t: 'hello', name: '小可', look: 'mochi', color: '#e2bf98', acc: 'none', guest: 'gd' });
  await c.wait((m) => m.t === 'welcome');
  await d.wait((m) => m.t === 'welcome');
  for (const r of [b, c, d]) r.send({ t: 'report', id: wa.id, reason: 0 });
  await a.wait((m) => m.t === 'sys' && /禁言/.test(m.text));
  await sleep(1300);
  a.send({ t: 'quick', q: 0 });
  await a.wait((m) => m.t === 'sys' && /禁言/.test(m.text));

  // leaving is announced
  b.ws.close();
  await a.wait((m) => m.t === 'leave' && m.id === wb.id);
  for (const x of [a, c, d]) x.ws.close();
});
