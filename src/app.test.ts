import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from './app';
import { makeSeed } from './config';

const SECRET = 's'.repeat(40);
const NOW = Date.parse('2026-12-10T08:15:00Z');
const mk = (lb: Record<string, string> = {}) => buildApp({ seedSecret: SECRET, monthlyLeaderboards: lb, clock: () => NOW });

test('GET /v1/tournaments: shape, headers, seeds', async () => {
  const app = mk({ '2026-12': 'CgkIdec' });
  const res = await app.inject({ method: 'GET', url: '/v1/tournaments' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.match(String(res.headers['content-type']), /application\/json/);
  const b = res.json();
  assert.equal(b.server_time, '2026-12-10T08:15:00Z');
  assert.deepEqual(Object.keys(b.tournaments), ['daily', 'weekly', 'monthly']);
  for (const k of ['daily', 'weekly', 'monthly'] as const) {
    const x = b.tournaments[k];
    assert.deepEqual(Object.keys(x), ['period_id', 'starts_at', 'ends_at', 'seed', 'leaderboard_id', 'closes_at', 'phase']);
    assert.match(x.seed, /^[0-9a-f]{64}$/);
    assert.equal(x.seed, makeSeed(SECRET, k, x.period_id));
    assert.match(x.starts_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    assert.match(x.ends_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  }
  assert.equal(b.tournaments.daily.period_id, '2026-12-10');
  assert.equal(b.tournaments.weekly.period_id, '2026-W50');
  assert.equal(b.tournaments.monthly.period_id, '2026-12');
  assert.equal(b.tournaments.daily.closes_at, '2026-12-11T06:00:00Z');
  assert.equal(b.tournaments.weekly.closes_at, '2026-12-13T06:00:00Z');
  assert.equal(b.tournaments.monthly.closes_at, '2027-01-01T06:00:00Z');
  for (const k of ['daily', 'weekly', 'monthly']) assert.equal(b.tournaments[k].phase, 'open');
  assert.equal(b.tournaments.daily.leaderboard_id, null);
  assert.equal(b.tournaments.weekly.leaderboard_id, null);
  assert.equal(b.tournaments.monthly.leaderboard_id, 'CgkIdec');
  await app.close();
});

test('monthly leaderboard_id is null when month missing', async () => {
  const app = mk({ '2026-11': 'old' });
  const b = (await app.inject({ method: 'GET', url: '/v1/tournaments' })).json();
  assert.equal(b.tournaments.monthly.leaderboard_id, null);
  await app.close();
});

test('time cannot be overridden by query string', async () => {
  const app = mk();
  const b = (await app.inject({ method: 'GET', url: '/v1/tournaments?at=2020-01-01T00:00:00Z' })).json();
  assert.equal(b.server_time, '2026-12-10T08:15:00Z');
  await app.close();
});

test('GET /health', async () => {
  const app = mk();
  const res = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { ok: true });
  await app.close();
});

test('unknown routes return 404 JSON; CORS header present', async () => {
  const app = mk();
  const res = await app.inject({ method: 'GET', url: '/nope' });
  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.json(), { error: 'not_found' });
  assert.equal(res.headers['access-control-allow-origin'], '*');
  const pre = await app.inject({ method: 'OPTIONS', url: '/v1/tournaments' });
  assert.equal(pre.statusCode, 204);
  await app.close();
});

test('results phase via the API keeps the same period and seed', async () => {
  const at = (iso: string) => buildApp({ seedSecret: SECRET, monthlyLeaderboards: {}, clock: () => Date.parse(iso) });
  const a1 = at('2026-12-11T06:30:00Z');
  const b = (await a1.inject({ method: 'GET', url: '/v1/tournaments' })).json();
  assert.equal(b.tournaments.daily.phase, 'results');
  assert.equal(b.tournaments.daily.period_id, '2026-12-10');
  assert.equal(b.tournaments.daily.seed, makeSeed(SECRET, 'daily', '2026-12-10'));
  assert.equal(b.tournaments.weekly.phase, 'open');
  await a1.close();
});
