import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./ts-resolve.mjs', import.meta.url);
const { SONGS, PARTS, DIFFS, bars, chart, songSteps, songLength, rankOf } = await import('../src/shared/songs.ts');

test('every song is whole: melody bars of eight, a sensible length', () => {
  for (const s of SONGS) {
    for (const sec of s.sections) for (const m of sec.melody ?? []) assert.equal(m.trim().split(/\s+/).length, 8, `${s.id}: "${m}"`);
    const len = songLength(s);
    assert.ok(len > 60 && len < 150, `${s.id} lasts ${len.toFixed(0)} s`);
    assert.ok(bars(s).some((b) => b.kind === 'chorus' && b.mel.some((x) => typeof x === 'number')), `${s.id} has a sung chorus`);
  }
});

test('charts: every part and difficulty has notes, inside the song, one per step, harder is busier', () => {
  for (const s of SONGS) for (const p of PARTS) {
    const counts = DIFFS.map((d) => {
      const c = chart(s, p, d), steps = songSteps(s);
      assert.ok(c.length > 20, `${s.id}/${p}/${d}: ${c.length} notes`);
      const seen = new Set<number>();
      for (const n of c) {
        assert.ok(n.s >= 0 && n.s < steps && (n.end ?? n.s) <= steps, `${s.id}/${p}/${d} note at ${n.s}`);
        assert.ok(!seen.has(n.s), `${s.id}/${p}/${d}: two notes on step ${n.s}`); seen.add(n.s);
      }
      assert.equal(c[c.length - 1].lane, 2, 'it ends on a big note, all together');
      return c.length;
    });
    assert.ok(counts[0] < counts[1] && counts[1] <= counts[2], `${s.id}/${p}: easy ${counts[0]} < normal ${counts[1]} <= hard ${counts[2]}`);
  }
});

test('ranks', () => {
  assert.equal(rankOf(100, 0, 100), 'S');
  assert.equal(rankOf(80, 20, 100), 'A');
  assert.equal(rankOf(60, 40, 100), 'B');
  assert.equal(rankOf(0, 0, 100), 'D');
});

test('seventh chords and swing', async () => {
  const { chordNotes, stepTime, stepOf, SONG_BY_ID } = await import('../src/shared/songs.ts');
  // Cmaj7: C E G B; Dm7: D F A C; G7: G B D F (above a low root)
  assert.deepEqual(chordNotes('Cmaj7').slice(1).map((m) => m % 12), [0, 4, 7, 11]);
  assert.deepEqual(chordNotes('Dm7').slice(1).map((m) => m % 12), [2, 5, 9, 0]);
  assert.deepEqual(chordNotes('G7').slice(1).map((m) => m % 12), [7, 11, 2, 5]);
  assert.deepEqual(chordNotes('Am').slice(1).map((m) => m % 12), [9, 0, 4]);
  // a swung song: the on-beat eighths stay put, the off-beats come a third of a step late
  const cafe = SONG_BY_ID.cafe, st = stepOf(cafe);
  assert.ok(Math.abs(stepTime(cafe, 4) - 4 * st) < 1e-9);
  assert.ok(Math.abs(stepTime(cafe, 5) - (5 + 1 / 3) * st) < 1e-9);
  // a straight one isn't touched
  assert.ok(Math.abs(stepTime(SONG_BY_ID.party, 5) - 5 * stepOf(SONG_BY_ID.party)) < 1e-9);
});
