#!/usr/bin/env node
// Version **freshness** report — who is silently behind upstream?
//
// The daily probe already turns a behind app into a drift (→ PR or issue), but
// that queue is noisy and easy to ignore: an app can sit at an old version for
// weeks while every run is "green enough" (issues filed, nothing merged). This
// script answers the product question directly: for every app, registry vs
// upstream latest, how many releases behind, and whether automation can fix it.
//
// Sources are the same ones scripts/probe.mjs uses:
//   - upstream.github[].repo → GET /repos/{repo}/releases/latest   (tag_name)
//   - upstream.npm.name      → GET registry.npmjs.org/{name}/latest (version)
// The "behind N" count needs the release list, so it is fetched **only** for
// apps that are already behind (≈1 call per repo, 34 refs total).
//
// Usage:
//   node scripts/freshness.mjs            # plain table
//   node scripts/freshness.mjs --md       # markdown (for $GITHUB_STEP_SUMMARY)
//   node scripts/freshness.mjs --json     # machine-readable rows
//   node scripts/freshness.mjs --only aidog,goose
// Exit code is always 0: this is a report, not a gate.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isArchivePackage } from './auto-bump.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIMEOUT_MS = 15_000;
const RETRIES = 2;
const GH_TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';

const ghHeaders = () => ({
  Accept: 'application/vnd.github+json',
  'User-Agent': 'aibox-registry-freshness',
  ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {}),
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function timedFetch(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal, redirect: 'follow' });
  } finally {
    clearTimeout(timer);
  }
}

async function getJson(url, headers = {}) {
  let lastErr;
  for (let i = 0; i <= RETRIES; i++) {
    try {
      const res = await timedFetch(url, { headers });
      if (!res.ok) throw Object.assign(new Error(`GET ${url} → HTTP ${res.status}`), { status: res.status });
      return await res.json();
    } catch (e) {
      lastErr = e;
      // 4xx (rate limit / moved repo) will not heal by retrying
      if (e.status && e.status < 500) throw e;
      if (i === RETRIES) throw e;
    }
    await sleep(1500 * (i + 1));
  }
  throw lastErr;
}

// ============================================================ pure helpers

/** `v1.2.3` / `1.2.3` → `1.2.3` (tag-vs-version comparison only). */
export function normVersion(v) {
  return String(v ?? '').trim().replace(/^[vV]/, '');
}

/**
 * How many releases behind? `tags` is a newest-first release tag list.
 * Returns the index of `current` (0 = current), or null when the recorded
 * version is not in the upstream list at all (unknown / yanked).
 */
export function countBehind(tags, current) {
  const want = normVersion(current);
  if (!want || !Array.isArray(tags)) return null;
  const i = tags.findIndex((t) => normVersion(t) === want);
  return i < 0 ? null : i;
}

/** `current` / `+3` / `unknown` for a behind count. */
export function behindLabel(n) {
  if (n === 0) return 'current';
  if (n == null) return 'unknown';
  return `+${n}`;
}

/**
 * How is this app distributed, and can auto-bump keep it current?
 *  - 'archive'       — GitHub source archive (auto-bump archive mode)
 *  - 'release-asset' — GitHub release assets (auto-bump, API digest)
 *  - 'npm'           — npm tarball (auto-bump)
 *  - 'custom'        — vendor CDN / PyPI / open-vsx (tag bumps may be informational)
 */
export function classifyApp(app) {
  const pkgs = app?.packages || [];
  const urls = pkgs.flatMap((p) => (p?.channels || []).map((c) => String(c?.url || '')));
  if (pkgs.some((p) => isArchivePackage(p))) return 'archive';
  if (urls.some((u) => u.includes('registry.npmjs.org/'))) return 'npm';
  if (urls.some((u) => u.includes('github.com/') && u.includes('/releases/download/'))) return 'release-asset';
  return 'custom';
}

/**
 * Build one row per app (one per drifting source; an app with a current GitHub
 * tag and a current npm version yields a single 'current' row).
 * `deps` is injectable for offline tests:
 *   ghLatest(repo) → { tag, assets }      (null when unknown)
 *   ghTags(repo)   → string[] (newest first)
 *   npmLatest(name) → string
 */
export async function collectRows(apps, deps = {}) {
  const ghLatest = deps.ghLatest;
  const ghTags = deps.ghTags || (async () => null);
  const npmLatest = deps.npmLatest || (async () => null);
  const rows = [];
  for (const { dir, app } of apps) {
    const cls = classifyApp(app);
    const auto = cls === 'archive' || cls === 'release-asset' || cls === 'npm';
    const github = app.upstream?.github || [];
    let added = 0;
    for (const ref of github) {
      let latest = null;
      try { latest = await ghLatest(ref.repo); } catch (e) { latest = { error: String(e.message || e) }; }
      if (latest?.error) {
        rows.push(row(dir, app.version, ref.tag, null, cls, auto, `github ${ref.repo}`, latest.error));
        added++;
        continue;
      }
      const up = latest?.tag || null;
      if (!up) continue;
      const current = normVersion(ref.tag) === normVersion(up);
      let behind = 0;
      if (!current) {
        try { behind = countBehind(await ghTags(ref.repo), ref.tag); } catch { behind = null; }
      }
      rows.push(row(dir, app.version, up, behind, cls, auto, `github ${ref.repo}`, null, current));
      added++;
    }
    const npm = app.upstream?.npm;
    if (npm) {
      let up = null;
      try { up = await npmLatest(npm.name); } catch (e) { up = null; }
      const current = !!up && normVersion(npm.version) === normVersion(up);
      rows.push(row(dir, app.version, up || '?', current ? 0 : null, cls, auto, `npm ${npm.name}`, null, current));
      added++;
    }
    if (added === 0) rows.push(row(dir, app.version, '-', 0, cls, auto, '(no upstream)', null, true));
  }
  return rows;
}

function row(app, version, upstream, behind, cls, auto, source, error, current = false) {
  return {
    app, version, upstream, behind, current: current || behind === 0,
    behindLabel: current || behind === 0 ? 'current' : behindLabel(behind),
    kind: cls, auto, source, ...(error ? { error } : {}),
  };
}

export function staleRows(rows) {
  return rows.filter((r) => !r.current && !r.error);
}

export function formatTable(rows) {
  const head = ['app', 'registry', 'upstream', 'behind', 'kind', 'auto', 'source'];
  const body = rows.map((r) => [
    r.app, r.version, r.upstream, r.behindLabel, r.kind, r.auto ? 'yes' : 'manual', r.source,
  ]);
  const width = head.map((h, i) => Math.max(h.length, ...body.map((b) => String(b[i]).length)));
  const line = (cells) => cells.map((c, i) => String(c).padEnd(width[i])).join('  ').trimEnd();
  return [line(head), width.map((w) => '-'.repeat(w)).join('  '), ...body.map(line)].join('\n');
}

export function formatMarkdown(rows) {
  const stale = staleRows(rows);
  const L = [];
  const apps = new Set(rows.map((r) => r.app)).size;
  L.push(`### Version freshness (${apps} apps / ${rows.length} upstream sources, ${stale.length} behind upstream)`);
  L.push('');
  if (stale.length === 0) {
    L.push('Every app is on its upstream latest release.');
    return L.join('\n');
  }
  L.push('| app | registry | upstream | behind | kind | auto-bump | source |');
  L.push('|---|---|---|---|---|---|---|');
  for (const r of stale) {
    L.push(`| ${r.app} | \`${r.version}\` | \`${r.upstream}\` | ${r.behindLabel} | ${r.kind} | ${r.auto ? 'yes' : 'manual'} | ${r.source} |`);
  }
  L.push('');
  L.push('`behind` = number of upstream releases newer than the registry version; ' +
    '`kind=archive` is handled by auto-bump archive mode (tag → commit, content digest).');
  const errs = rows.filter((r) => r.error);
  if (errs.length) {
    L.push('');
    L.push(`Unresolved (API error, not counted): ${errs.map((r) => `${r.app} (${r.error})`).join('; ')}`);
  }
  return L.join('\n');
}

// ============================================================ network defaults

async function defaultGhLatest(repo) {
  const j = await getJson(`https://api.github.com/repos/${repo}/releases/latest`, ghHeaders());
  return { tag: j?.tag_name || null, assets: j?.assets || [] };
}

async function defaultGhTags(repo) {
  const list = await getJson(`https://api.github.com/repos/${repo}/releases?per_page=100`, ghHeaders());
  return (Array.isArray(list) ? list : []).map((r) => r.tag_name).filter(Boolean);
}

async function defaultNpmLatest(name) {
  const j = await getJson(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`,
    { 'User-Agent': 'aibox-registry-freshness' });
  return j?.version || null;
}

// ============================================================ main

export function loadApps() {
  const dir = path.join(root, 'apps');
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name, 'app.json');
    if (!fs.existsSync(p)) continue;
    out.push({ dir: name, app: JSON.parse(fs.readFileSync(p, 'utf8')) });
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const asMarkdown = args.includes('--md');
  const oi = args.indexOf('--only');
  const only = oi >= 0 && args[oi + 1] ? new Set(String(args[oi + 1]).split(',')) : null;
  const apps = loadApps().filter(({ dir }) => !only || only.has(dir));
  const rows = await collectRows(apps, {
    ghLatest: defaultGhLatest, ghTags: defaultGhTags, npmLatest: defaultNpmLatest,
  });
  if (asJson) {
    process.stdout.write(JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2) + '\n');
  } else if (asMarkdown) {
    process.stdout.write(formatMarkdown(rows) + '\n');
  } else {
    process.stdout.write(formatTable(rows) + '\n');
    const stale = staleRows(rows);
    process.stdout.write(`\n${stale.length} of ${rows.length} source(s) behind upstream\n`);
  }
  return 0;
}

const isMain = process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().then((c) => process.exit(c)).catch((e) => {
    console.error(`freshness failed: ${String(e.message || e)}`);
    process.exit(1);
  });
}
