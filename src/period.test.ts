import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyPeriod, weeklyPeriod, monthlyPeriod, closesAt, phaseAt, periodFor, RESULTS_WINDOW_MINUTES, TournamentKind } from './period';

const t = (s: string) => Date.parse(s);
const len = (p: { starts_at: string; ends_at: string }) => (Date.parse(p.ends_at) - Date.parse(p.starts_at)) / 3600_000;

test('daily: mid-day inside the period (winter)', () => {
  const p = dailyPeriod(t('2026-12-10T08:15:00Z'));
  assert.deepEqual(p, { period_id: '2026-12-10', starts_at: '2026-12-10T07:00:00Z', ends_at: '2026-12-11T07:00:00Z' });
});

test('daily: before the reset still belongs to the previous day', () => {
  assert.equal(dailyPeriod(t('2026-12-10T06:59:59Z')).period_id, '2026-12-09');
});

test('daily: instant exactly at boundary belongs to the new period', () => {
  const p = dailyPeriod(t('2026-12-10T07:00:00Z'));
  assert.equal(p.period_id, '2026-12-10');
  assert.equal(p.starts_at, '2026-12-10T07:00:00Z');
});

test('daily: summer uses the same UTC-7 reset', () => {
  const p = dailyPeriod(t('2026-07-04T12:00:00Z'));
  assert.deepEqual(p, { period_id: '2026-07-04', starts_at: '2026-07-04T07:00:00Z', ends_at: '2026-07-05T07:00:00Z' });
});

for (const day of ['2026-03-08', '2026-11-01', '2027-03-14', '2027-11-07']) {
  test(`daily: US DST transition day ${day} is a plain 24h day at UTC-7 (Google's fixed reset)`, () => {
    const p = dailyPeriod(t(`${day}T20:00:00Z`));
    assert.equal(p.period_id, day);
    assert.equal(p.starts_at, `${day}T07:00:00Z`);
    assert.equal(len(p), 24);
    const next = dailyPeriod(Date.parse(p.ends_at));
    assert.equal(next.starts_at, p.ends_at);
    assert.equal(len(next), 24);
  });
}

test('weekly: 2026-12-10 (Thu) is in week starting Sun 2026-12-06, id 2026-W50', () => {
  const p = weeklyPeriod(t('2026-12-10T08:15:00Z'));
  assert.deepEqual(p, { period_id: '2026-W50', starts_at: '2026-12-06T07:00:00Z', ends_at: '2026-12-13T07:00:00Z' });
});

test('weekly: Saturday -> Sunday boundary', () => {
  const before = weeklyPeriod(t('2026-12-13T06:59:59Z'));
  const at = weeklyPeriod(t('2026-12-13T07:00:00Z'));
  assert.equal(before.period_id, '2026-W50');
  assert.equal(at.period_id, '2026-W51');
  assert.equal(at.starts_at, '2026-12-13T07:00:00Z');
  assert.equal(before.ends_at, at.starts_at);
});

test('weekly: DST weeks are still 168h', () => {
  assert.equal(len(weeklyPeriod(t('2026-03-08T20:00:00Z'))), 168);
  assert.equal(len(weeklyPeriod(t('2026-11-01T20:00:00Z'))), 168);
});

test('weekly: year boundary — week containing Jan 1 is week 1 of the new year', () => {
  // Jan 1 2026 is a Thursday; its week starts Sun 2025-12-28.
  assert.equal(weeklyPeriod(t('2025-12-28T07:00:00Z')).period_id, '2026-W01');
  assert.equal(weeklyPeriod(t('2026-01-01T12:00:00Z')).period_id, '2026-W01');
  assert.equal(weeklyPeriod(t('2025-12-28T06:59:59Z')).period_id, '2025-W52');
  assert.equal(weeklyPeriod(t('2026-01-04T07:00:00Z')).period_id, '2026-W02');
});

test('weekly: 53-week year handled (2028 starts on Saturday)', () => {
  // Jan 1 2028 is Saturday -> week 1 starts Sun 2027-12-26.
  assert.equal(weeklyPeriod(t('2027-12-26T08:00:00Z')).period_id, '2028-W01');
  assert.equal(weeklyPeriod(t('2027-12-19T08:00:00Z')).period_id, '2027-W52');
});

test('weekly: ids are unique, increasing and contiguous over 2020-2035', () => {
  let ms = t('2020-01-01T12:00:00Z');
  const end = t('2035-12-31T12:00:00Z');
  let prev = weeklyPeriod(ms);
  const seen = new Set([prev.period_id]);
  while (true) {
    ms = Date.parse(prev.ends_at) + 3600_000; // one hour into the next week
    if (ms > end) break;
    const cur = weeklyPeriod(ms);
    assert.equal(cur.starts_at, prev.ends_at, 'contiguous');
    assert.ok(!seen.has(cur.period_id), `duplicate ${cur.period_id}`);
    assert.ok(cur.period_id > prev.period_id, `${cur.period_id} should sort after ${prev.period_id}`);
    seen.add(cur.period_id);
    prev = cur;
  }
  assert.ok(seen.size > 800);
});

test('monthly: mid month', () => {
  assert.deepEqual(monthlyPeriod(t('2026-12-10T08:15:00Z')), {
    period_id: '2026-12', starts_at: '2026-12-01T07:00:00Z', ends_at: '2027-01-01T07:00:00Z',
  });
});

test('monthly: boundary belongs to the new month; month before still old', () => {
  assert.equal(monthlyPeriod(t('2026-12-01T06:59:59Z')).period_id, '2026-11');
  assert.equal(monthlyPeriod(t('2026-12-01T07:00:00Z')).period_id, '2026-12');
});

test('monthly: year rollover and leap February', () => {
  assert.equal(monthlyPeriod(t('2027-01-01T06:59:59Z')).period_id, '2026-12');
  assert.equal(monthlyPeriod(t('2027-01-01T07:00:00Z')).period_id, '2027-01');
  const feb = monthlyPeriod(t('2028-02-15T00:00:00Z'));
  assert.equal(feb.ends_at, '2028-03-01T07:00:00Z');
  assert.equal(len(feb), 29 * 24);
});

test('RESULTS_WINDOW_MINUTES is 60', () => assert.equal(RESULTS_WINDOW_MINUTES, 60));

// Each case: an end boundary (07:00Z) for the period kind; checks phase and period around it.
const ends: Record<TournamentKind, { end: string; id: string; nextId: string }> = {
  daily: { end: '2026-12-11', id: '2026-12-10', nextId: '2026-12-11' },
  weekly: { end: '2026-12-13', id: '2026-W50', nextId: '2026-W51' },
  monthly: { end: '2027-01-01', id: '2026-12', nextId: '2027-01' },
};
for (const kind of ['daily', 'weekly', 'monthly'] as TournamentKind[]) {
  const { end, id, nextId } = ends[kind];
  test(`${kind}: closes_at is ends_at - 1h and phase flips at 06:00Z`, () => {
    const cases: [string, string, string][] = [
      ['05:59:59', id, 'open'],
      ['06:00:00', id, 'results'],
      ['06:59:59', id, 'results'],
      ['07:00:00', nextId, 'open'],
    ];
    for (const [time, expectId, expectPhase] of cases) {
      const now = t(`${end}T${time}Z`);
      const p = periodFor(kind, now);
      assert.equal(p.period_id, expectId, `${kind} ${time} id`);
      assert.equal(phaseAt(p, now), expectPhase, `${kind} ${time} phase`);
      assert.equal(closesAt(p), new Date(Date.parse(p.ends_at) - 3600_000).toISOString().replace('.000', ''));
    }
    assert.equal(closesAt(periodFor(kind, t(`${end}T06:30:00Z`))), `${end}T06:00:00Z`);
  });
}
