import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanChat, cleanName } from '../src/shared/filter.ts';

test('masks bad words, links and phone numbers', () => {
  assert.equal(cleanChat('你好'), '你好');
  assert.equal(cleanChat('靠北喔'), '＊＊喔');
  assert.ok(!cleanChat('打 0912-345-678 給我').includes('0912'));
  assert.ok(!cleanChat('來 https://evil.example 玩').includes('evil'));
  assert.ok(!cleanChat('加我 line: chick123').includes('chick123'));
  assert.equal(cleanChat('f u c k'), '（訊息已被過濾）');
  assert.equal(cleanChat('   '), '');
  assert.equal([...cleanChat('哈'.repeat(100))].length <= 60, true);
});

test('names', () => {
  assert.equal(cleanName('  小黃  '), '小黃');
  assert.equal(cleanName(''), null);
  assert.equal(cleanName('一二三四五六七八九十一二三'), null);
  assert.equal(cleanName('白癡雞'), null);
  assert.equal(cleanName('管理員'), null);
});
