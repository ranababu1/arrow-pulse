import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { makeSeed, parseMonthlyLeaderboards, assertSeedSecret } from './config';

test('seed is deterministic lowercase hex and matches HMAC-SHA256', () => {
  const secret = 'a'.repeat(32);
  const s = makeSeed(secret, 'daily', '2026-12-10');
  assert.match(s, /^[0-9a-f]{64}$/);
  assert.equal(s, makeSeed(secret, 'daily', '2026-12-10'));
  assert.equal(s, createHmac('sha256', secret).update('daily:2026-12-10').digest('hex'));
  // known vector (computed independently with openssl)
  assert.equal(makeSeed('0123456789abcdef0123456789abcdef', 'monthly', '2026-12'),
    '883d8553567e5eedf9bbd5f4e2468abb2f260abd7620d44a50027a21c5ca3003');
});

test('seed differs by tournament, period and secret', () => {
  const k = 'k'.repeat(32);
  assert.notEqual(makeSeed(k, 'daily', 'x'), makeSeed(k, 'weekly', 'x'));
  assert.notEqual(makeSeed(k, 'daily', 'x'), makeSeed(k, 'daily', 'y'));
  assert.notEqual(makeSeed(k, 'daily', 'x'), makeSeed('j'.repeat(32), 'daily', 'x'));
});

test('MONTHLY_LEADERBOARDS: valid', () => {
  assert.deepEqual(parseMonthlyLeaderboards('{"2026-12":"CgkIabc"}'), { '2026-12': 'CgkIabc' });
});

test('MONTHLY_LEADERBOARDS: missing / empty', () => {
  assert.deepEqual(parseMonthlyLeaderboards(undefined), {});
  assert.deepEqual(parseMonthlyLeaderboards('  '), {});
});

test('MONTHLY_LEADERBOARDS: invalid JSON and wrong shapes never throw, warn', () => {
  const warns: string[] = [];
  assert.deepEqual(parseMonthlyLeaderboards('{nope', (m) => warns.push(m)), {});
  assert.deepEqual(parseMonthlyLeaderboards('[1,2]', (m) => warns.push(m)), {});
  assert.deepEqual(parseMonthlyLeaderboards('"x"', (m) => warns.push(m)), {});
  assert.equal(warns.length, 3);
});

test('MONTHLY_LEADERBOARDS: drops bad keys and non-string ids', () => {
  assert.deepEqual(parseMonthlyLeaderboards('{"2026-13":"a","bad":"b","2026-11":5,"2026-10":"ok"}'), { '2026-10': 'ok' });
});

test('SEED_SECRET validation', () => {
  assert.throws(() => assertSeedSecret(undefined), /SEED_SECRET/);
  assert.throws(() => assertSeedSecret('short'), /SEED_SECRET/);
  assert.equal(assertSeedSecret('z'.repeat(32)), 'z'.repeat(32));
});
