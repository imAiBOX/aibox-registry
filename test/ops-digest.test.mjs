#!/usr/bin/env node
// Pure-helper tests for scripts/ops-digest.mjs (no network, no gh).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  windowStart, dayString, sumTotals, sumRestoreDays, digestVerdict, mdTable, renderDigest,
} from '../scripts/ops-digest.mjs';

test('windowStart: rolling window timestamp is `days` before now', () => {
  const now = new Date('2026-12-06T12:00:00.000Z');
  assert.equal(windowStart(7, now), '2026-11-29T12:00:00Z');
  assert.equal(windowStart(1, now), '2026-12-05T12:00:00Z');
});

test('dayString: UTC calendar day, used for /api/restore-events?date=', () => {
  assert.equal(dayString(new Date('2026-12-06T23:59:59Z')), '2026-12-06');
  assert.equal(dayString(new Date('2026-12-07T00:00:00Z')), '2026-12-07');
});

test('sumTotals: sums the per-app counter map, tolerates junk', () => {
  assert.equal(sumTotals({ a: 1, b: 2, c: 3 }), 6);
  assert.equal(sumTotals({}), 0);
  assert.equal(sumTotals(null), 0);
  assert.equal(sumTotals({ a: '4' }), 4);
});

test('sumRestoreDays: adds the per-day totals', () => {
  assert.equal(sumRestoreDays([{ total: 2 }, { total: 0 }, { total: 5 }]), 7);
  assert.equal(sumRestoreDays([]), 0);
  assert.equal(sumRestoreDays(null), 0);
});

test('digestVerdict: all-clear when every signal is inside normal range', () => {
  const v = digestVerdict({
    freshness: { rows: [{ current: true, auto: true }] },
    openDrift: { count: 0, items: [] },
    actions: { repos: [{ failed: 0 }] },
    stats: { views: 1 },
    restore: { total: 0 },
    schedule: { hoursAgo: 3 },
  });
  assert.deepEqual(v, { ok: true, items: [] });
});

test('digestVerdict: a stale app with auto-bump is NOT double-counted', () => {
  // The drift issue carries it; the digest must not count it again.
  const v = digestVerdict({
    freshness: { rows: [{ current: false, auto: true }] },
    openDrift: { count: 1, items: [] },
    actions: { repos: [{ failed: 0 }] },
    stats: {}, restore: {}, schedule: { hoursAgo: 3 },
  });
  assert.equal(v.ok, false);
  assert.deepEqual(v.items, ['1 open drift issue(s)']);
});

test('digestVerdict: manual-only stale apps, failed runs and a stalled schedule are work items', () => {
  const v = digestVerdict({
    freshness: { rows: [{ current: false, auto: false }] },
    openDrift: { count: 0, items: [] },
    actions: { repos: [{ failed: 2 }, { failed: 0 }] },
    stats: {}, restore: {}, schedule: { hoursAgo: 96, stale: true },
  });
  assert.equal(v.ok, false);
  assert.deepEqual(v.items, [
    '1 stale app(s) with no auto-bump (manual bump)',
    '2 scheduled run(s) failed in the window',
    'daily schedule looks stalled (>48h without a run)',
  ]);
});

test('digestVerdict: unavailable sections are reported, not silently green', () => {
  const v = digestVerdict({
    freshness: { error: 'boom', rows: [] },
    openDrift: { error: 'gh unavailable' },
    actions: { error: 'gh unavailable' },
    stats: { error: 'HTTP 503' },
    restore: { error: 'HTTP 503' },
    schedule: { error: 'gh unavailable' },
  });
  assert.equal(v.ok, false);
  // 5 = freshness, drift list, Actions history, site stats, restore events.
  // The schedule canary fails for the same gh reason as Actions history, so it
  // is folded into that line instead of double-reporting.
  assert.equal(v.items.length, 5);
});

test('mdTable: escapes pipes so a title cannot break the table', () => {
  const md = mdTable(['a', 'b'], [['x|y', 'z']]);
  assert.equal(md, '| a | b |\n|---|---|\n| x\\|y | z |');
});

test('renderDigest: reports verdict, drift queue and failed runs; never throws on empty data', () => {
  const md = renderDigest({
    generatedAt: '2026-12-06T06:00:00.000Z',
    days: 7,
    since: '2026-11-29T06:00:00Z',
    freshness: { rows: [] },
    openDrift: { count: 1, items: [{ number: 12, title: '[upstream-drift] foo', createdAt: '2026-12-01T00:00:00Z' }] },
    bumps: { total: 3, items: [{ title: 'chore: bump foo' }] },
    stats: { views: 10, downloads: 2, installs: 1 },
    restore: { total: 4, today: { date: '2026-12-06', total: 1, codes: { 'RESTORE_OK': 1 } } },
    actions: { repos: [{ key: 'registry', ok: 6, failed: 1, other: 0, latest: 'success @ 2026-12-06T04:00Z',
      failedRuns: [{ name: 'CI', url: 'https://example.test/run/1' }] }] },
    schedule: { hoursAgo: 2, conclusion: 'success' },
  });
  assert.match(md, /## Ops digest — 2026-12-06/);
  assert.match(md, /\*\*Verdict: needs a human \(2\)\*\*/);
  assert.match(md, /Every app is on its upstream latest release\./);
  assert.match(md, /- #12 \[upstream-drift\] foo/);
  assert.match(md, /3 bump PR\(s\) merged in the window\./);
  assert.match(md, /views 10, downloads 2, installs 1/);
  assert.match(md, /Restore events: 4 in the window, 1 today/);
  assert.match(md, /registry: CI https:\/\/example\.test\/run\/1/);
  assert.match(md, /Newest scheduled run of `imAiBOX\/aibox-registry`: 2h ago \(success\)/);
});

test('renderDigest: a stalled schedule warns about the 60-day rule', () => {
  const md = renderDigest({
    generatedAt: '2026-12-06T06:00:00.000Z', days: 7, since: '2026-11-29T06:00:00Z',
    freshness: { rows: [] }, openDrift: { count: 0, items: [] }, bumps: { total: 0, items: [] },
    stats: {}, restore: {}, actions: { repos: [] },
    schedule: { hoursAgo: 5000, stale: true, conclusion: 'success' },
  });
  assert.match(md, /Warning:\*\* the newest scheduled run/);
  assert.match(md, /60 days without/);
});
