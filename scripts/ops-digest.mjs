#!/usr/bin/env node
// ops-digest — one weekly page that answers "is the platform actually fine?"
//
// The daily probe files one issue per drift, and the site has its own usage
// alert, but nobody sees the *sum* of the signals: is the registry behind
// upstream, is the bump queue draining, does the site still count, and are the
// scheduled workflows still running at all?
//
// This script collects those into a single Markdown digest, prints it, appends
// it to $GITHUB_STEP_SUMMARY, and creates/updates exactly one
// `[ops] weekly digest` issue (dedupe by exact title).
//
// GitHub-only by design: every input is a public HTTPS endpoint or the GitHub
// API, so the digest keeps working when no human machine is online.
//
// Usage:
//   node scripts/ops-digest.mjs                  # full digest + issue upsert
//   node scripts/ops-digest.mjs --dry-run        # print Markdown, no GitHub writes
//   node scripts/ops-digest.mjs --offline        # print Markdown, no gh/API reads
//   node scripts/ops-digest.mjs --check-schedule # 48h schedule canary only
//   node scripts/ops-digest.mjs --days 14        # rolling window (default 7)
//
// Exit code: always 0. This is a report — the Actions run itself must stay
// meaningful ("red" is reserved for real failures, never for "we are behind").
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, '..');

const REGISTRY = 'imAiBOX/aibox-registry';
const REPOS = [
  { key: 'registry', repo: REGISTRY },
  { key: 'site', repo: 'imAiBOX/aibox-site' },
  { key: 'app', repo: 'imAiBOX/aibox-app' },
];
const SITE_ORIGIN = 'https://aibox.im';
const DIGEST_TITLE = '[ops] weekly digest';
const DIGEST_LABEL = 'ops';
/** GitHub disables scheduled workflows after 60 days without repository activity. */
const SCHEDULE_STALE_HOURS = 48;
const HTTP_TIMEOUT_MS = 15_000;

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const OFFLINE = args.includes('--offline');
const CHECK_SCHEDULE_ONLY = args.includes('--check-schedule');
const daysArg = args.indexOf('--days');
const DAYS = daysArg >= 0 && Number(args[daysArg + 1]) > 0 ? Number(args[daysArg + 1]) : 7;

// ============================================================ pure helpers

/** ISO timestamp `days` before `now` (UTC, no milliseconds). */
export function windowStart(days, now = new Date()) {
  return new Date(now.getTime() - days * 86_400_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** `YYYY-MM-DD` (UTC) — the shape /api/restore-events expects. */
export function dayString(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

/** Sum a `{appId: count}` map (site stats use three of them). */
export function sumTotals(map) {
  if (!map || typeof map !== 'object') return 0;
  return Object.values(map).reduce((a, v) => a + (Number(v) || 0), 0);
}

/** Total across the per-day restore-event reads (`[{date,total}]`). */
export function sumRestoreDays(days) {
  return (days || []).reduce((a, d) => a + (Number(d?.total) || 0), 0);
}

/**
 * "All fine" vs "N things need a human".
 * Only signals that automation cannot absorb on its own count as work items:
 * a stale app with auto-bump is covered by its drift issue, so it is reported
 * but not double-counted here.
 */
export function digestVerdict(d) {
  const items = [];
  if (d.freshness?.error) items.push('version freshness report unavailable');
  const rows = d.freshness?.rows || [];
  const unverifiable = rows.filter((r) => r.error).length;
  if (unverifiable) items.push(`${unverifiable} upstream source(s) unverifiable (API error)`);
  if (d.openDrift?.error) items.push('drift issue list unavailable');
  else if ((d.openDrift?.count || 0) > 0) items.push(`${d.openDrift.count} open drift issue(s)`);
  const manualStale = rows.filter((r) => !r.current && !r.error && !r.auto).length;
  if (manualStale) items.push(`${manualStale} stale app(s) with no auto-bump (manual bump)`);
  const failed = (d.actions?.repos || []).reduce((a, r) => a + (r.failed || 0), 0);
  if (failed) items.push(`${failed} scheduled run(s) failed in the window`);
  if (d.actions?.error) items.push('Actions run history unavailable');
  if (d.stats?.error) items.push('site stats endpoint unavailable');
  if (d.restore?.error) items.push('restore-events endpoint unavailable');
  if (d.schedule?.stale) items.push('daily schedule looks stalled (>48h without a run)');
  return { ok: items.length === 0, items };
}

function cell(v) {
  return String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function mdTable(headers, rows) {
  const L = [`| ${headers.map(cell).join(' | ')} |`, `|${headers.map(() => '---').join('|')}|`];
  for (const r of rows) L.push(`| ${r.map(cell).join(' | ')} |`);
  return L.join('\n');
}

/** Render the whole digest as Markdown (pure: no I/O). */
export function renderDigest(d) {
  const v = digestVerdict(d);
  const L = [];
  L.push(`## Ops digest — ${d.generatedAt.slice(0, 10)}`);
  L.push('');
  L.push(`**Verdict: ${v.ok ? 'all normal' : `needs a human (${v.items.length})`}**` +
    (v.ok ? '' : ' — ' + v.items.join('; ')));
  L.push('');
  L.push(`Rolling window: last ${d.days} day(s) (since ${d.since}).`);
  L.push('');

  // ---- one-glance numbers
  const rows = d.freshness?.rows || [];
  const stale = rows.filter((r) => !r.current && !r.error);
  const summaryRows = [
    ['version freshness', d.freshness?.error
      ? `unavailable (\`${cell(d.freshness.error)}\`)`
      : `${stale.length} of ${rows.length} source(s) behind upstream`],
    ['open drift issues', d.openDrift?.error ? `unavailable` : String(d.openDrift?.count ?? 0)],
    ['bump PRs merged (window)', d.bumps?.error ? 'unavailable' : String(d.bumps?.total ?? 0)],
    ['site views / downloads / installs',
      d.stats?.error ? 'unavailable'
        : `${d.stats.views} / ${d.stats.downloads} / ${d.stats.installs}`],
    ['restore events (window)', d.restore?.error ? 'unavailable' : String(d.restore?.total ?? 0)],
    ['scheduled runs (all repos)',
      d.actions?.error ? 'unavailable'
        : (d.actions?.repos || []).map((r) => `${r.key} ${r.ok}ok/${r.failed}fail`).join(', ') || 'none'],
    ['daily schedule last ran', d.schedule?.error ? 'unavailable'
      : d.schedule?.hoursAgo == null ? 'never'
        : `${d.schedule.hoursAgo}h ago (${d.schedule.conclusion || 'running'})`],
  ];
  L.push(mdTable(['signal', 'value'], summaryRows));
  L.push('');

  // ---- freshness detail
  L.push('### Version freshness');
  L.push('');
  if (d.freshness?.error) {
    L.push(`\`node scripts/freshness.mjs --json\` failed: \`${cell(d.freshness.error)}\``);
  } else if (stale.length === 0) {
    L.push('Every app is on its upstream latest release.');
  } else {
    L.push(mdTable(
      ['app', 'registry', 'upstream', 'behind', 'kind', 'auto-bump', 'source'],
      stale.map((r) => [r.app, `\`${r.version}\``, `\`${r.upstream}\``, r.behindLabel || '?',
        r.kind, r.auto ? 'yes' : 'manual', r.source]),
    ));
  }
  const errRows = rows.filter((r) => r.error);
  if (errRows.length) {
    L.push('');
    L.push(`Not counted (API error, state unknown): ${errRows.map((r) => `${r.app} (${r.source})`).join('; ')}`);
  }
  L.push('');

  // ---- drift queue
  L.push('### Drift issue queue');
  L.push('');
  if (d.openDrift?.error) L.push(`Unavailable: \`${cell(d.openDrift.error)}\``);
  else if (!d.openDrift?.count) L.push('No open `upstream-drift` issue.');
  else {
    L.push(`${d.openDrift.count} open issue(s) labelled \`upstream-drift\` (oldest first):`);
    L.push('');
    for (const it of (d.openDrift.items || []).slice(0, 10)) {
      L.push(`- #${it.number} ${it.title} (opened ${String(it.createdAt || '').slice(0, 10)})`);
    }
    if (d.openDrift.count > 10) L.push(`- …and ${d.openDrift.count - 10} more`);
  }
  L.push('');

  // ---- bump throughput
  L.push('### Auto-bump throughput');
  L.push('');
  if (d.bumps?.error) L.push(`Unavailable: \`${cell(d.bumps.error)}\``);
  else {
    L.push(`${d.bumps?.total ?? 0} bump PR(s) merged in the window.`);
    for (const it of (d.bumps?.items || []).slice(0, 8)) L.push(`- ${it.title}`);
  }
  L.push('');

  // ---- site counters
  L.push('### Site counters');
  L.push('');
  if (d.stats?.error) L.push(`\`GET ${SITE_ORIGIN}/api/stats\` failed: \`${cell(d.stats.error)}\``);
  else {
    L.push(`\`GET ${SITE_ORIGIN}/api/stats\` — views ${d.stats.views}, downloads ${d.stats.downloads}, installs ${d.stats.installs}.`);
  }
  if (d.restore?.error) L.push(`\`GET ${SITE_ORIGIN}/api/restore-events\` failed: \`${cell(d.restore.error)}\``);
  else {
    L.push('');
    L.push(`Restore events: ${d.restore.total} in the window` +
      (d.restore.today ? `, ${d.restore.today.total} today (${cell(JSON.stringify(d.restore.today.codes))})` : '') + '.');
  }
  L.push('');
  L.push('_Counters are anonymous aggregates (no PII); KV write budgets mean they are approximate._');
  L.push('');

  // ---- actions health
  L.push('### Scheduled workflow health');
  L.push('');
  if (d.actions?.error) L.push(`Unavailable: \`${cell(d.actions.error)}\``);
  else {
    L.push(mdTable(
      ['repo', 'ok', 'failed', 'other', 'latest'],
      (d.actions.repos || []).map((r) => [r.key, r.ok, r.failed, r.other, r.latest || '-']),
    ));
    const bad = (d.actions.repos || []).flatMap((r) => (r.failedRuns || []).map((x) => ({ repo: r.key, ...x })));
    if (bad.length) {
      L.push('');
      L.push('Failed runs:');
      for (const b of bad.slice(0, 8)) L.push(`- ${b.repo}: ${b.name} ${b.url}`);
    }
  }
  L.push('');

  // ---- schedule canary
  L.push('### Schedule liveness');
  L.push('');
  if (d.schedule?.error) L.push(`Unavailable: \`${cell(d.schedule.error)}\``);
  else if (d.schedule?.hoursAgo == null) {
    L.push('No past scheduled run found for this repository — check that the `schedule:` block still exists.');
  } else if (d.schedule.stale) {
    L.push(`> **Warning:** the newest scheduled run of \`${REGISTRY}\` is ${d.schedule.hoursAgo}h old ` +
      `(threshold ${SCHEDULE_STALE_HOURS}h). GitHub disables scheduled workflows after 60 days without ` +
      'repository activity — re-enable the workflow in the Actions tab and push a normal commit if needed.');
  } else if (d.schedule.conclusion && d.schedule.conclusion !== 'success') {
    L.push(`The schedule is still firing (last run ${d.schedule.hoursAgo}h ago) but that run ended in ` +
      `\`${d.schedule.conclusion}\` — the run log is the source of truth.`);
  } else {
    L.push(`Newest scheduled run of \`${REGISTRY}\`: ${d.schedule.hoursAgo}h ago (${d.schedule.conclusion || 'running'}).`);
  }
  L.push('');
  L.push('_This digest issue is rewritten every week, which is itself repository activity; ' +
    `it does not by itself satisfy GitHub's 60-day rule (comments/labels are not commits), so a ` +
    'commit still needs to land at least every couple of months._');
  L.push('');
  L.push('---');
  L.push('');
  L.push('_Generated by `scripts/ops-digest.mjs` in GitHub Actions. Everything behind these numbers ' +
    'runs on GitHub + Cloudflare only; no operator machine is required._');
  return L.join('\n');
}

// ============================================================ environment

const GH_TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
let ghReady = false;

function detectGh() {
  if (OFFLINE) return false;
  try {
    execFileSync('gh', ['--version'], { stdio: ['ignore', 'ignore', 'ignore'] });
  } catch {
    return false;
  }
  return Boolean(GH_TOKEN);
}

/** Run `gh` and parse JSON; throws on failure (callers decide how to degrade). */
function gh(args) {
  const out = execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const text = out.trim();
  return text ? JSON.parse(text) : null;
}

function trySync(fn) {
  try {
    return { ok: true, value: fn() };
  } catch (e) {
    const msg = String(e?.stderr || e?.message || e).trim().split('\n')[0].slice(0, 200);
    return { ok: false, error: msg };
  }
}

async function getJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), HTTP_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'aibox-registry-ops-digest', Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================ collectors

function collectFreshness() {
  const r = trySync(() => {
    const out = execFileSync(process.execPath, [path.join(scriptDir, 'freshness.mjs'), '--json'], {
      encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
    });
    const parsed = JSON.parse(out);
    return Array.isArray(parsed?.rows) ? parsed.rows : [];
  });
  return r.ok ? { rows: r.value } : { error: r.error, rows: [] };
}

function collectOpenDrift() {
  if (!ghReady) return { error: 'gh unavailable', count: 0, items: [] };
  const r = trySync(() => gh(['issue', 'list', '--repo', REGISTRY, '--state', 'open',
    '--label', 'upstream-drift', '--limit', '200', '--json', 'number,title,createdAt']));
  if (!r.ok) return { error: r.error, count: 0, items: [] };
  const items = (r.value || []).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  return { count: items.length, items };
}

function collectBumps(since) {
  if (!ghReady) return { error: 'gh unavailable', total: 0, items: [] };
  const q = `repo:${REGISTRY} is:pr is:merged merged:>=${since.slice(0, 10)}`;
  const r = trySync(() => gh(['api', '-X', 'GET', 'search/issues', '-f', `q=${q}`, '-f', 'per_page=20',
    '--jq', '{total: .total_count, items: [.items[] | {number, title}]}']));
  if (!r.ok) return { error: r.error, total: 0, items: [] };
  return { total: r.value?.total ?? 0, items: r.value?.items ?? [] };
}

async function collectStats() {
  const r = await trySyncAsync(() => getJson(`${SITE_ORIGIN}/api/stats`));
  if (!r.ok) return { error: r.error };
  const j = r.value || {};
  return { views: sumTotals(j.counts), downloads: sumTotals(j.downloads), installs: sumTotals(j.installs) };
}

async function collectRestore(days) {
  const dates = [];
  const now = new Date();
  for (let i = 0; i < days; i++) dates.push(dayString(new Date(now.getTime() - i * 86_400_000)));
  const out = [];
  for (const date of dates) {
    const r = await trySyncAsync(() => getJson(`${SITE_ORIGIN}/api/restore-events?date=${date}`));
    if (!r.ok) return { error: r.error };
    out.push({ date, total: Number(r.value?.total) || 0, codes: r.value?.codes || {} });
  }
  return { total: sumRestoreDays(out), today: out[0], days: out };
}

async function trySyncAsync(fn) {
  try {
    return { ok: true, value: await fn() };
  } catch (e) {
    return { ok: false, error: String(e?.message || e).slice(0, 200) };
  }
}

function collectActions(since) {
  if (!ghReady) return { error: 'gh unavailable', repos: [] };
  const repos = [];
  for (const { key, repo } of REPOS) {
    const r = trySync(() => gh(['api', `/repos/${repo}/actions/runs?event=schedule&per_page=100`,
      '--jq', '[.workflow_runs[] | {name, conclusion, created_at, html_url}]']));
    if (!r.ok) return { error: `${key}: ${r.error}`, repos };
    const runs = (r.value || []).filter((x) => String(x.created_at) >= since);
    const ok = runs.filter((x) => x.conclusion === 'success').length;
    const failed = runs.filter((x) => ['failure', 'timed_out', 'startup_failure'].includes(x.conclusion)).length;
    const failedRuns = runs.filter((x) => ['failure', 'timed_out', 'startup_failure'].includes(x.conclusion))
      .slice(0, 5).map((x) => ({ name: x.name, url: x.html_url }));
    repos.push({
      key, repo, ok, failed, other: runs.length - ok - failed,
      latest: runs.length ? `${runs[0].conclusion || 'running'} @ ${String(runs[0].created_at).slice(0, 16)}Z` : '-',
      failedRuns,
    });
  }
  return { repos };
}

export function scheduleCanary() {
  if (!ghReady) return { error: 'gh unavailable' };
  const r = trySync(() => gh(['api', `/repos/${REGISTRY}/actions/runs?event=schedule&per_page=1`,
    '--jq', '.workflow_runs[0] | {created_at, conclusion, html_url, name}']));
  if (!r.ok) return { error: r.error };
  const run = r.value;
  if (!run?.created_at) return { hoursAgo: null };
  const hoursAgo = Math.round((Date.now() - Date.parse(run.created_at)) / 3_600_000);
  return {
    hoursAgo,
    conclusion: run.conclusion,
    url: run.html_url,
    stale: hoursAgo > SCHEDULE_STALE_HOURS,
  };
}

// ============================================================ output

function appendSummary(md) {
  const target = process.env.GITHUB_STEP_SUMMARY;
  if (!target) return;
  try {
    fs.appendFileSync(target, '\n' + md + '\n');
  } catch (e) {
    process.stderr.write(`cannot write step summary: ${String(e.message || e)}\n`);
  }
}

/** Create the ops label (idempotent) and upsert one issue by exact title. */
function upsertIssue({ title, markdown }) {
  if (!ghReady) {
    process.stderr.write(`skip issue upsert (gh unavailable): ${title}\n`);
    return null;
  }
  trySync(() => gh(['label', 'create', DIGEST_LABEL, '--color', '0E8A16',
    '--description', 'Operational automation digest', '--force', '--repo', REGISTRY]));
  const list = trySync(() => gh(['issue', 'list', '--repo', REGISTRY, '--state', 'open',
    '--limit', '200', '--json', 'number,title']));
  const open = list.ok ? (list.value || []).find((i) => i.title === title) : null;
  const file = path.join(os.tmpdir(), `ops-digest-${Date.now()}.md`);
  fs.writeFileSync(file, markdown);
  const res = open
    ? trySync(() => {
      gh(['issue', 'edit', String(open.number), '--repo', REGISTRY, '--body-file', file]);
      return open.number;
    })
    : trySync(() => {
      const created = gh(['issue', 'create', '--repo', REGISTRY, '--title', title,
        '--body-file', file, '--label', DIGEST_LABEL]);
      return created;
    });
  try { fs.unlinkSync(file); } catch { /* best effort */ }
  if (!res.ok) {
    process.stderr.write(`issue upsert failed: ${res.error}\n`);
    return null;
  }
  return open ? `updated #${open.number}` : String(res.value);
}

async function main() {
  ghReady = detectGh();
  const now = new Date();
  const since = windowStart(DAYS, now);

  if (CHECK_SCHEDULE_ONLY) {
    const sched = scheduleCanary();
    const lines = [];
    if (sched.error) lines.push(`- schedule canary unavailable: \`${sched.error}\``);
    else if (sched.hoursAgo == null) lines.push('- no past scheduled run found for this repository');
    else if (sched.stale) {
      lines.push(`- **warning:** newest scheduled run is ${sched.hoursAgo}h old (threshold ${SCHEDULE_STALE_HOURS}h)`);
      lines.push('- GitHub disables `schedule:` workflows after 60 days without repository activity — ' +
        're-enable the workflow in the Actions tab if it went quiet');
    } else if (sched.conclusion && sched.conclusion !== 'success') {
      lines.push(`- schedule is firing (last run ${sched.hoursAgo}h ago) but that run ended in \`${sched.conclusion}\``);
      lines.push('- the probe job log of that run carries the reason; a red probe run also opens `[ops] scheduled probe failed`');
    } else lines.push(`- schedule healthy: last run ${sched.hoursAgo}h ago (${sched.conclusion || 'running'})`);
    const md = ['### Schedule liveness', ...lines].join('\n');
    console.log(md);
    appendSummary(md);
    if (sched.stale) console.log('::warning::scheduled workflow looks stalled — see job summary');
    return 0;
  }

  const data = {
    generatedAt: now.toISOString(),
    days: DAYS,
    since,
    freshness: collectFreshness(),
    openDrift: collectOpenDrift(),
    bumps: collectBumps(since),
    stats: await collectStats(),
    restore: await collectRestore(DAYS),
    actions: collectActions(since),
    schedule: scheduleCanary(),
  };

  const md = renderDigest(data);
  console.log(md);
  appendSummary(md);
  if (!DRY_RUN) {
    const res = upsertIssue({ title: DIGEST_TITLE, markdown: md });
    if (res) console.log(`\n${DIGEST_TITLE}: ${res}`);
  } else {
    console.log('\n(dry run: no GitHub writes)');
  }
  const v = digestVerdict(data);
  if (!v.ok) console.log(`::notice::ops digest: needs a human (${v.items.length}): ${v.items.join('; ')}`);
  return 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().then((c) => process.exit(c)).catch((e) => {
    // Never fail the run because the digest could not be assembled: the
    // workflow itself is the signal we cannot afford to lose.
    console.error(`ops-digest: ${String(e?.stack || e)}`);
    appendSummary(`### Ops digest\n\nDigest generation failed: \`${String(e?.message || e)}\``);
    process.exit(0);
  });
}
