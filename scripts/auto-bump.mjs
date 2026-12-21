#!/usr/bin/env node
// auto-bump — turn A-class probe drifts (new upstream version) into review PRs.
//
// Drift classes (drifts.json, written by scripts/probe.mjs):
//   A (driftClass: 'A') — upstream published a new release tag / npm version.
//      This script measures the new artifacts, updates apps/<id>/app.json,
//      validates + re-HEADs every channel (0 failures), then pushes branch
//      chore/upstream-<app>-<version> and opens a PR for human review.
//      Source-archive packages (hashMode: content, or an /archive/ channel) are
//      measured in **archive mode**: the version tag is resolved to a commit,
//      the archive is downloaded on the runner, and both digests are recorded
//      (byte sha256 + contentSha256 = sha256 of the decompressed tar).
//   B (everything else) — same-version content mismatch, dead channel, dead
//      gateway. Never edited here: a same-version content change is a possible
//      tampering signal and always stays an issue for a human.
//
// Idempotency: if an open PR already exists for chore/upstream-<app>-, the
// group is skipped (the PR is the reminder; the run still fails until merge).
//
// Per-package isolation (#279): a package whose new asset cannot be measured
// (404 / renamed asset / network) is skipped — version, channels and sha stay
// untouched — and its source's tag is deferred: the drift is kept in
// drifts.json with a package-granular note (the workflow files it as an
// issue) so a later probe run retries it (once the group has no open bump
// PR), while every other package of the group still ships as a PR. Only a group where NOTHING could be measured
// is handled as a whole — and then the *reason* decides the colour:
//   * upstream release readable but missing our artifacts (renamed asset,
//     dropped packaging, a release whose desktop build job failed) → manual
//     /issue-class: no PR, drift kept + explained in the issue, **exit 0**
//     (missingAssetReason → err.assetMissing);
//   * network/TLS error, unreadable release API, contradictory digest, failed
//     push/PR → real failure, exit 1 (the workflow files the ops issue).
//
// Size ceilings (all three live in scripts/lib/, so probe and bump can never
// disagree about them — the ratios are documented there):
//   * ARCHIVE_MAX_BYTES — source archives are downloaded, so a 200 MiB ceiling;
//     above it the package is deferred with "Manual PR needed".
//   * MAX_ASSET_BYTES — non-archive release assets (GitHub asset digest, vendor
//     CDN, npm tarball): 1.5 GiB. Above it no PR is opened at all — the drift
//     keeps its recorded tag and the issue carries the measured size.
//   * INSTALLER_MAX_GZIP_BYTES — a content-mode archive above 32 MiB cannot be
//     verified by a released client (aibox-net::digest::MAX_GZIP_BYTES), so it
//     is never *published* in content mode; converting such a package needs the
//     installer limit raised first.
//
// Usage:
//   node scripts/auto-bump.mjs [--dry-run] [--drifts <path>] [--only <app,...>]
//     --dry-run   measure + edit + validate + re-HEAD, then restore the file;
//                 no git/gh operations, no writes to drifts.json / auto-bumps.json
//     --only a,b  handle only these apps (the rest keeps its drift untouched)
//
// Exports below are pure helpers covered by test/auto-bump.test.mjs.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { digestPolicy, downloadFullPackage, gzipContentDigest, MAX_GZIP_BYTES,
  INSTALLER_MAX_GZIP_BYTES, contentSizeProblem } from './lib/package-digest.mjs';
import { MAX_ASSET_BYTES, assetSizeProblem } from './lib/asset-limits.mjs';
import { expectedCacheName } from './lib/cache-name.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIMEOUT_MS = 10_000;
const DOWNLOAD_TIMEOUT_MS = 600_000;
const RETRIES = 3;
/** Archive-mode ceiling: bigger artifacts are not auto-measured (issue instead). */
export const ARCHIVE_MAX_BYTES = 200 * 1024 * 1024;
export { MAX_ASSET_BYTES, INSTALLER_MAX_GZIP_BYTES, MAX_GZIP_BYTES };
const BRANCH_PREFIX = 'chore/upstream-';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

// ============================================================ pure helpers

export function stripV(v) {
  return typeof v === 'string' && v.startsWith('v') ? v.slice(1) : v;
}

export function semverTriple(v) {
  // Match the first x.y.z anywhere: covers `v2.56.1.windows.1` (anchor after
  // stripV) and `rust-v0.170.0` (no leading v — anchor would miss, leaving
  // app.version stale after a bump, as happened to codex 0.170.0 → 0.173.0).
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(stripV(String(v)));
  return m ? `${m[1]}.${m[2]}.${m[3]}` : null;
}

/** Version tokens of ONE tag: the tag itself, stripped, and its semver triple. */
export function versionTokens(tag) {
  const raw = String(tag);
  const out = [raw];
  const s = stripV(raw);
  if (s !== raw) out.push(s);
  const t = semverTriple(raw);
  if (t) out.push(t);
  return [...new Set(out)].filter((x) => x.length >= 4);
}

/** Version-token replacements for a drift: longest tokens first, deduped. */
export function tokenPairs(drift) {
  const cur = String(drift.currentTag);
  const lat = String(drift.latestTag);
  const raw = [[cur, lat]];
  const sc = stripV(cur);
  const sl = stripV(lat);
  if (sc !== cur) raw.push([sc, sl]);
  const tc = semverTriple(cur);
  const tl = semverTriple(lat);
  if (tc && tl && tc !== tl) raw.push([tc, tl]);
  const seen = new Set();
  const out = [];
  for (const [o, n] of raw) {
    if (o === n || o.length < 4 || seen.has(o)) continue;
    seen.add(o);
    out.push([o, n]);
  }
  out.sort((a, b) => b[0].length - a[0].length);
  return out;
}

export function applyTokens(str, pairs) {
  let s = String(str);
  for (const [o, n] of pairs) s = s.split(o).join(n);
  return s;
}

/** A = new upstream version (auto PR), B = everything else (issue flow). */
export function classifyDrift(d) {
  return d && d.driftClass === 'A' ? 'A' : 'B';
}

/** A 40-hex git object id (commit), as used by commit-pinned archive URLs. */
export const isCommitSha = (s) => /^[0-9a-f]{40}$/i.test(String(s ?? ''));

/**
 * Parse a GitHub **source archive** URL, direct or behind a proxy prefix.
 *   https://github.com/o/r/archive/refs/tags/v1.2.3.tar.gz
 *   https://gh-proxy.com/https://github.com/o/r/archive/<40-hex>.tar.gz
 * Returns { repo, ref, pinned, ext } or null when it is not an archive URL.
 * `pinned` marks commit-addressed archives (aidog): they carry no version
 * token, so a bump must rewrite the commit literal itself.
 */
export function archiveRefOf(url) {
  const s = String(url || '').split('?')[0].split('#')[0];
  const i = s.indexOf('github.com/');
  if (i < 0) return null;
  const m = /^([^/]+)\/([^/]+)\/archive\/(?:refs\/tags\/)?([^/]+?)(\.tar\.gz|\.tgz|\.tar|\.zip)?$/i
    .exec(s.slice(i + 'github.com/'.length));
  if (!m) return null;
  const ref = m[3];
  if (!ref) return null;
  return { repo: `${m[1]}/${m[2]}`, ref, pinned: isCommitSha(ref), ext: m[4] || '' };
}

/**
 * Packages distributed as a GitHub source archive: `hashMode: content`
 * (gzip content digest) or any channel URL under `/archive/`. These are the
 * ones the release-asset flow cannot bump — their archive bytes are not
 * byte-stable and their URLs may be commit-pinned.
 */
export function isArchivePackage(pkg) {
  if (!pkg) return false;
  if (pkg.hashMode === 'content') return true;
  return (pkg.channels || []).some((c) => String(c?.url || '').includes('/archive/'));
}

/**
 * Resolve a tag to the **commit** it points at (annotated tags are dereferenced
 * through the tags API). `request` is injectable for offline tests.
 */
export async function resolveTagCommit(repo, tag, request = null) {
  const req = request || ((url, opts) => withRetry(() => timedFetch(url, opts)));
  const get = async (url) => {
    const res = await req(url, { headers: ghHeaders() });
    if (!res.ok) throw Object.assign(new Error(`GET ${url} → HTTP ${res.status}`), { status: res.status });
    return res.json();
  };
  const ref = await get(`https://api.github.com/repos/${repo}/git/ref/tags/${encodeURIComponent(tag)}`);
  let { sha, type } = ref?.object || {};
  for (let depth = 0; type === 'tag' && depth < 3; depth++) {
    ({ sha, type } = (await get(`https://api.github.com/repos/${repo}/git/tags/${sha}`))?.object || {});
  }
  if (type !== 'commit' || !isCommitSha(sha)) {
    throw new Error(`tag ${tag} of ${repo} resolves to ${type || 'nothing'}, not a commit`);
  }
  return sha;
}

function dedupePairs(pairs) {
  const seen = new Set();
  const out = [];
  for (const [o, n] of pairs) {
    if (o === n || seen.has(o)) continue;
    seen.add(o);
    out.push([o, n]);
  }
  out.sort((a, b) => b[0].length - a[0].length);
  return out;
}

const isCustomChannel = (u) => !u.includes('github.com/') && !u.includes('/-/');

/**
 * Packages whose artifacts belong to the drifted source:
 *  - github drift: a channel under github.com/<repo>/ carrying a version token,
 *    or an "app"-kind package distributed entirely off-GitHub (vendor CDN /
 *    vendor install endpoints — those are the app's own release artifacts).
 *  - npm drift: a channel under /<name>/-/ (registry tarball), same custom rule.
 * runtime/dependency packages (Node, Git) are never touched by the custom rule.
 */
export function selectAffectedPackages(app, drift, pairs) {
  const tokens = pairs.map((p) => p[0]);
  const hasToken = (u) => tokens.some((t) => u.includes(t));
  const mark = drift.source === 'github'
    ? `github.com/${drift.repo}/`
    : `/${drift.package}/-/`;
  const affected = [];
  for (const pkg of app.packages || []) {
    const urls = (pkg.channels || []).map((c) => c.url);
    if (urls.length === 0) continue;
    if (urls.some((u) => u.includes(mark) && hasToken(u))) { affected.push(pkg.id); continue; }
    // Source archives are addressed by tag OR by commit — a commit-pinned URL
    // carries no version token at all, so the archive branch rewrites it by
    // resolving the new tag to a commit (see measureArchivePackage).
    if (urls.some((u) => u.includes(mark) && archiveRefOf(u))) { affected.push(pkg.id); continue; }
    if (pkg.kind === 'app' && urls.every(isCustomChannel)) affected.push(pkg.id);
  }
  return affected;
}

function requireMeasurableMode(app, affected) {
  for (const pkg of app.packages || []) {
    if (!affected.includes(pkg.id)) continue;
    let mode;
    try {
      ({ mode } = digestPolicy(pkg));
    } catch (e) {
      throw new Error(`${pkg.id}: ${e.message}; manual review required`);
    }
    // content mode (decompressed-gzip digest) is valid exactly for GitHub
    // source archives — the archive branch downloads and measures those.
    // Anything else would need a contentSha256 nobody can compute here.
    if (mode === 'content' && !(pkg.channels || []).some((c) => archiveRefOf(c?.url))) {
      throw new Error(`${pkg.id}: content-mode package without a GitHub source archive channel requires manual review`);
    }
  }
}

/**
 * Build the edit plan for one app's A-class drifts.
 * Returns { stale: true } when every drift is already reflected in app.json.
 */
export function planBump(app, drifts) {
  const entries = [];
  for (const d of drifts) {
    if (d.source === 'github') {
      const ref = (app.upstream?.github || []).find((g) => g.repo === d.repo);
      if (!ref || ref.tag === d.latestTag) continue; // already current
      const norm = { ...d, currentTag: ref.tag };
      const pairs = tokenPairs(norm);
      entries.push({ drift: norm, pairs, affected: selectAffectedPackages(app, norm, pairs), orig: d });
    } else if (d.source === 'npm') {
      const ref = app.upstream?.npm;
      if (!ref || ref.version === d.latestTag) continue;
      const norm = { ...d, currentTag: ref.version };
      const pairs = tokenPairs(norm);
      entries.push({ drift: norm, pairs, affected: selectAffectedPackages(app, norm, pairs), orig: d });
    }
    // unknown source → not bumpable here, treated as stale/skip
  }
  if (entries.length === 0) return { stale: true, entries: [] };
  const pairs = dedupePairs(entries.flatMap((e) => e.pairs));
  const affected = [...new Set(entries.flatMap((e) => e.affected))];
  // A drift whose channels reference the source but carry no version token
  // (commit-pinned archives like aidog, or assets renamed upstream like
  // git-for-windows `Git-2.56.1-*.exe` → `Git-2.56.1.2-*.exe`) cannot be
  // rewritten by token replacement. Bumping version/tag alone would make the
  // registry claim a version its channels do not ship — refuse and let the
  // drift surface as a manual-review issue instead.
  for (const e of entries) {
    const mark = e.drift.source === 'github'
      ? `github.com/${e.drift.repo}/`
      : `/${e.drift.package}/-/`;
    for (const pkg of app.packages || []) {
      const urls = (pkg.channels || []).map((c) => String(c.url || ''));
      const refs = urls.some((u) => u.includes(mark));
      if (refs && !affected.includes(pkg.id)) {
        // A URL already carrying the NEW version token was rewritten by an
        // earlier run of this flow (deferred source, retried) — it ships the
        // new version, so refusing would be wrong. Everything else that
        // references the source without a rewritable token (commit-pinned
        // archive, renamed asset) still refuses below.
        const newToks = versionTokens(e.drift.latestTag);
        if (urls.some((u) => newToks.some((t) => u.includes(t)))) continue;
        throw new Error(
          `${pkg.id}: channel references ${mark} but carries no version token ` +
          `(commit-pinned archive or renamed asset?) — manual review required`);
      }
    }
  }
  requireMeasurableMode(app, affected);
  const primary = (entries.find((e) => e.drift.source === 'github') || entries[0]).drift;
  return {
    stale: false,
    entries,
    pairs,
    affected,
    rawVersion: stripV(primary.latestTag),
    oldVersion: app.version,
  };
}

/**
 * Split a measured plan around per-package measurement failures (#279):
 * - the FAILED packages are skipped (no evidence → excluded from `affected`,
 *   so their version/channels/sha stay untouched);
 * - their SOURCE (upstream entry) is marked deferred: its tag is not written
 *   either, so the next probe run re-detects the drift and retries (a
 *   transient 404 — e.g. an npm tarball not yet propagated — self-heals);
 * - every other package of the group still ships in this PR.
 *
 * Returns { effPlan, deferred, keptDrifts } (deferred/keptDrifts parallel;
 * keptDrifts holds the ORIGINAL drift objects so main() can keep them in
 * drifts.json with a package-granular note → the workflow files an issue).
 *
 * Deferral is per-source only for the TAG: packages are skipped strictly
 * per package. A half-bumped source is retry-safe because planBump's no-token
 * guard accepts URLs already carrying the new version token (they were
 * rewritten by a previous run of this very flow).
 */
export function deferPlan(plan, evidence, failed) {
  if (!failed || failed.length === 0) {
    return { effPlan: plan, deferred: [], keptDrifts: [] };
  }
  const failedIds = new Set(failed.map((f) => f.id));
  const deferredEntries = plan.entries.filter((e) => e.affected.some((id) => failedIds.has(id)));
  const deferred = deferredEntries.map((e) => ({
    source: e.drift.source === 'github'
      ? `github \`${e.drift.repo}\``
      : `npm \`${e.drift.package}\``,
    packages: e.affected
      .filter((id) => failedIds.has(id))
      .map((id) => ({ id, reason: failed.find((f) => f.id === id).reason })),
  }));
  const effPlan = {
    ...plan,
    entries: plan.entries.map((e) =>
      deferredEntries.includes(e) ? { ...e, deferred: true } : e),
    affected: plan.affected.filter((id) => evidence[id]),
  };
  return { effPlan, deferred, keptDrifts: deferredEntries.map((e) => e.orig) };
}

export function branchName(appId, rawVersion) {
  return `${BRANCH_PREFIX}${appId}-${String(rawVersion).replace(/[^A-Za-z0-9._-]/g, '-')}`;
}

/** Apply a plan to an app object. Pure: clones, never mutates the input. */
export function applyBump(app, plan, evidence, stamp) {
  requireMeasurableMode(app, plan.affected);
  const out = JSON.parse(JSON.stringify(app));
  for (const e of plan.entries) {
    if (e.deferred) continue; // deferred source: tag stays put (probe retries it)
    if (e.drift.source === 'github') {
      const ref = (out.upstream?.github || []).find((g) => g.repo === e.drift.repo);
      if (ref) ref.tag = e.drift.latestTag;
    } else if (e.drift.source === 'npm' && out.upstream?.npm) {
      out.upstream.npm.version = e.drift.latestTag;
    }
  }
  out.version = applyTokens(out.version, plan.pairs);
  out.updatedAt = stamp;
  for (const pkg of out.packages || []) {
    if (!plan.affected.includes(pkg.id)) continue;
    const entry = plan.entries.find((e) => e.affected.includes(pkg.id));
    const ev = evidence[pkg.id] || null;
    // package version: token-replace first; stale values (older than the
    // recorded tag) fall back to the new raw version of the drifting source
    let nv = applyTokens(pkg.version, plan.pairs);
    if (nv === pkg.version) nv = stripV(entry.drift.latestTag);
    const argPairs = nv !== pkg.version ? [...plan.pairs, [pkg.version, nv]] : plan.pairs;
    // archive mode: commit literals (URL + tarball top dir) come from evidence
    const urlPairs = ev?.urlPairs || [];
    const oldRef = expectedCacheName(pkg);
    for (const ch of pkg.channels || []) {
      let u = applyTokens(ch.url, plan.pairs);
      for (const [o, n] of urlPairs) u = u.split(o).join(n);
      ch.url = u;
    }
    if (Array.isArray(pkg.install?.args)) {
      let args = pkg.install.args.map((a) =>
        typeof a === 'string' ? applyTokens(a, argPairs) : a);
      for (const [o, n] of urlPairs) {
        args = args.map((a) => (typeof a === 'string' ? a.split(o).join(n) : a));
      }
      // 同步 install script 里的内容寻址缓存名（`<sha256|contentSha256><ext>`）：
      // 下载产物落盘用的是**新**摘要，但脚本里写死的仍是旧名字 → 执行阶段找不到文件。
      // 比较**整名**而不只比较 sha：无扩展名资产（llamafile-0.10.6）的“扩展名”
      // 就是 `.6`，版本一变缓存名尾缀也变（.6 → .7），只换 sha 会留下错名。
      const newRef = ev ? expectedCacheName({
        ...pkg,
        ...(ev.sha256 ? { sha256: ev.sha256 } : {}),
        ...(ev.contentSha256 ? { contentSha256: ev.contentSha256 } : {}),
      }) : null;
      if (oldRef && newRef && oldRef !== newRef) {
        args = args.map((a) => (typeof a === 'string' ? a.split(oldRef).join(newRef) : a));
      }
      // Second pass: scripts whose file name does not come from the channel URL
      // (or a `.dmg`-shaped name for an `.exe` URL) still get the new digest.
      if (ev?.old?.sha256 && ev.sha256 && ev.old.sha256 !== ev.sha256) {
        args = args.map((a) => (typeof a === 'string' ? a.split(ev.old.sha256).join(ev.sha256) : a));
      }
      pkg.install.args = args;
    }
    pkg.version = nv;
    if (ev) {
      pkg.sha256 = ev.sha256;
      pkg.sizeBytes = ev.sizeBytes;
      pkg.hashSource = ev.hashSource;
      // content digest only applies to packages that already carry one
      // (schema: `hashMode: content`), never as an added field.
      if (ev.contentSha256 && pkg.contentSha256 !== undefined) pkg.contentSha256 = ev.contentSha256;
    }
  }
  return out;
}

/**
 * Minimal-diff text patch: splice only the scalar values that changed into the
 * original file text (keeps compact one-line arrays/objects and the original
 * trailing-newline convention intact — no whole-file reformatting in PRs).
 */
function jsonTokens(text) {
  const toks = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === ' ' || c === '\n' || c === '\r' || c === '\t') { i++; continue; }
    if ('{}[],:'.includes(c)) { toks.push({ t: c, s: i, e: i + 1 }); i++; continue; }
    if (c === '"') {
      let j = i + 1;
      while (j < n) {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === '"') { j++; break; }
        j++;
      }
      toks.push({ t: 'str', s: i, e: j });
      i = j;
      continue;
    }
    let j = i;
    while (j < n && !' \n\r\t{},:[]'.includes(text[j])) j++;
    toks.push({ t: 'lit', s: i, e: j });
    i = j;
  }
  return toks;
}

function parsePos(text) {
  const toks = jsonTokens(text);
  let p = 0;
  const val = () => {
    const tk = toks[p];
    if (!tk) throw new Error('unexpected end of JSON text');
    if (tk.t === '{') {
      p++;
      const children = {};
      while (toks[p] && toks[p].t !== '}') {
        if (toks[p].t !== 'str') throw new Error('expected object key');
        const key = JSON.parse(text.slice(toks[p].s, toks[p].e));
        p++;
        if (!toks[p] || toks[p].t !== ':') throw new Error('expected ":"');
        p++;
        children[key] = val();
        if (toks[p] && toks[p].t === ',') p++;
      }
      const node = { type: 'obj', children, s: tk.s, e: toks[p] ? toks[p].e : tk.e };
      p++;
      return node;
    }
    if (tk.t === '[') {
      p++;
      const arr = [];
      while (toks[p] && toks[p].t !== ']') {
        arr.push(val());
        if (toks[p] && toks[p].t === ',') p++;
      }
      const node = { type: 'arr', arr, s: tk.s, e: toks[p] ? toks[p].e : tk.e };
      p++;
      return node;
    }
    if (tk.t === 'str' || tk.t === 'lit') { p++; return { type: tk.t, s: tk.s, e: tk.e }; }
    throw new Error(`unexpected token ${tk.t}`);
  };
  const root = val();
  if (p !== toks.length) throw new Error('trailing tokens in JSON text');
  return root;
}

function collectChanges(before, after, node, path, out) {
  if (before === after) return;
  if (Array.isArray(before) && Array.isArray(after)) {
    if (!node || node.type !== 'arr' || node.arr.length !== before.length) {
      throw new Error(`array shape mismatch at ${path}`);
    }
    after.forEach((v, i) => collectChanges(before[i], v, node.arr[i], `${path}[${i}]`, out));
    return;
  }
  if (before && after && typeof before === 'object' && typeof after === 'object') {
    for (const k of Object.keys(before)) {
      if (!(k in after)) throw new Error(`key removed at ${path}.${k}`);
      if (!node || !node.children || !node.children[k]) throw new Error(`missing text node at ${path}.${k}`);
      collectChanges(before[k], after[k], node.children[k], `${path}.${k}`, out);
    }
    return;
  }
  if (after === undefined) throw new Error(`leaf removed at ${path}`);
  out.push({ path, node, old: before, new: after });
}

export function applyTextPatch(origText, before, after) {
  const root = parsePos(origText);
  const changes = [];
  collectChanges(before, after, root, '', changes);
  if (changes.length === 0) return origText;
  changes.sort((a, b) => b.node.s - a.node.s);
  let text = origText;
  for (const c of changes) {
    text = text.slice(0, c.node.s) + JSON.stringify(c.new) + text.slice(c.node.e);
  }
  return text;
}

/**
 * Asset-missing verdict for a `releases/download/` package.
 *
 * Upstreams rename or drop packaged artifacts between releases, and a release
 * whose desktop build job failed publishes only a subset (a lean CLI/ACP
 * release). When the release itself is readable, that is a **manual**
 * situation — which artifact to point at is a human decision — not a transport
 * failure. Returns the explanation, or null when the asset is present.
 *
 * `rel == null` (release could not be read: network / API / rate limit) is NOT
 * an asset-missing verdict: the caller must keep raising a real failure there.
 */
export function missingAssetReason(rel, { repo, tag, assetName, pkgId } = {}) {
  if (!rel || !assetName) return null;
  const names = (rel.assets || []).map((a) => a?.name).filter(Boolean);
  if (names.includes(assetName)) return null;
  const shown = names.length === 0
    ? 'has 0 published assets'
    : `publishes ${names.length} asset(s): ${names.slice(0, 6).join(', ')}` +
      `${names.length > 6 ? `, … (${names.length} total)` : ''}`;
  return `upstream \`${repo}\` release \`${tag}\` ${shown} — no \`${assetName}\` ` +
    `for \`${pkgId}\``;
}

/**
 * Human-readable note attached to a drift when the group turns out to be a
 * manual item (see missingAssetReason): what upstream published, what the
 * registry expects, and what a human should do next.
 */
export function buildManualNote(appId, failures, drifts = []) {
  const L = [];
  L.push('Auto-bump: **manual item, not a failure** — the run stays green on purpose.');
  L.push('');
  L.push('The upstream release is readable, but it does not contain the artifacts this ' +
    'registry records, so nothing can be measured and no bump PR can be opened:');
  L.push('');
  for (const f of failures) L.push(`- \`${f.id}\`: ${f.reason}`);
  L.push('');
  L.push('Why this is not red: the upstream changed what it ships (asset renamed or ' +
    'dropped, packaging moved, or the release build for that artifact failed). No ' +
    'digest can be measured, so there is nothing to bump and nothing that a retry ' +
    'could fix on our side.');
  L.push('');
  L.push('Next step (a human):');
  L.push('1. open the upstream release page and read its asset list (names are in the ' +
    'lines above);');
  L.push(`2. if a replacement asset exists, update its channel URL + \`sha256\` + \`sizeBytes\` in \`apps/${appId}/app.json\`;`);
  L.push('3. if it does not, keep the registry pinned on the last tag that ships the ' +
    'artifact — that version still installs — and let a later upstream patch ' +
    'release heal this automatically.');
  L.push('');
  L.push('This item is retried on every probe run and disappears once a release ships ' +
    'the artifact again (then a normal bump PR appears).');
  // The marker line is what the workflow lifts into the issue comment when the
  // issue already exists (its body is never rewritten), so it must be
  // self-contained: the first failure's full explanation + the sibling ids.
  const first = failures[0]
    ? `\`${failures[0].id}\`: ${failures[0].reason}`
    : 'upstream release has no artifact for this app';
  const more = failures.length > 1
    ? `; also ${failures.slice(1).map((f) => `\`${f.id}\``).join(', ')}`
    : '';
  L.push('');
  L.push(`Auto-bump manual item: ${first}${more}`);
  if (drifts.length) {
    L.push('');
    L.push(`Upstream tag(s): ${drifts.map((d) => `\`${d.latestTag}\``).join(', ')} — ` +
      `registry stays on ${drifts.map((d) => `\`${d.currentTag}\``).join(', ')}.`);
  }
  return L.join('\n');
}

export function buildPrBody(app, plan, evidence, verification, stamp, deferred = []) {
  const L = [];
  L.push(`Automated bump of \`${app.id}\`: ${plan.oldVersion} → ${verification.newVersion}.`);
  L.push('');
  L.push('### Upstream change(s)');
  L.push('| source | recorded | upstream |');
  L.push('|---|---|---|');
  for (const e of plan.entries) {
    const deferredMark = e.deferred ? ' _(deferred — package measurement failed, tag kept for retry)_' : '';
    if (e.drift.source === 'github') {
      L.push(`| github \`${e.drift.repo}\` | \`${e.drift.currentTag}\` | \`${e.drift.latestTag}\`${e.drift.publishedAt ? ` (published ${e.drift.publishedAt})` : ''}${deferredMark} |`);
    } else {
      L.push(`| npm \`${e.drift.package}\` | \`${e.drift.currentTag}\` | \`${e.drift.latestTag}\`${deferredMark} |`);
    }
  }
  L.push('');
  L.push('### Measured evidence (old → new)');
  L.push('| package | sha256 | sizeBytes | method |');
  L.push('|---|---|---|---|');
  for (const id of plan.affected) {
    const ev = evidence[id];
    if (!ev) continue;
    L.push(`| ${id} | \`${ev.old.sha256.slice(0, 16)}…\` → \`${ev.sha256.slice(0, 16)}…\` | ${ev.old.sizeBytes} → ${ev.sizeBytes} | ${ev.method} |`);
  }
  L.push('');
  L.push('Download sources (new):');
  for (const id of plan.affected) {
    const ev = evidence[id];
    if (ev) L.push(`- ${id}: ${ev.url}`);
  }
  L.push('');
  // Archive packages carry two digests: the transport byte sha256 (not stable —
  // GitHub re-gzips source archives) and the content digest the installer
  // actually verifies (sha256 of the decompressed tar bytes).
  const archiveIds = plan.affected.filter((id) => evidence[id]?.contentSha256 || evidence[id]?.commit);
  if (archiveIds.length) {
    L.push('### Source archive evidence (content digest + pinned commit)');
    L.push('| package | contentSha256 (decompressed tar) | byte sha256 | commit | bytes |');
    L.push('|---|---|---|---|---|');
    for (const id of archiveIds) {
      const ev = evidence[id];
      const old = ev.old?.contentSha256 ? `\`${ev.old.contentSha256.slice(0, 16)}…\`` : '_n/a_';
      const cur = ev.contentSha256 ? `\`${ev.contentSha256}\`` : '_n/a (byte mode)_';
      L.push(`| ${id} | ${old} → ${cur} | \`${ev.sha256.slice(0, 16)}…\` | ${ev.commit ? `\`${ev.commit}\`` : '_n/a_'} | ${ev.sizeBytes} |`);
    }
    L.push('');
    L.push('`contentSha256` is `sha256(decompressed tar bytes)` — the value the installer ' +
      'verifies; it survives upstream re-gzipping of the same commit.');
  }
  L.push('');
  if (deferred.length) {
    L.push('### Deferred source(s) — NOT bumped in this PR (package measurement failed)');
    L.push('| source | package | reason |');
    L.push('|---|---|---|');
    for (const d of deferred) {
      for (const p of d.packages) L.push(`| ${d.source} | \`${p.id}\` | ${p.reason} |`);
    }
    L.push('');
    L.push('Only the package(s) listed above stay at their current version in this PR; ' +
      "their source's tag is kept on the recorded value so the next probe run " +
      're-detects and retries it — a transient failure (e.g. a not-yet-propagated ' +
      'tarball) heals itself. Other packages of the same source are bumped normally. ' +
      'If it keeps failing, bump that source manually in `apps/<id>/app.json`.');
    L.push('');
  }
  L.push('### Verification');
  L.push('- `scripts/validate.mjs`: passed');
  L.push(`- channel re-HEAD after bump: ${verification.ok}/${verification.total} OK (Content-Length == sizeBytes where reported), ${(verification.failures?.length ?? Math.max(0, verification.total - verification.ok))} failures` +
    (Array.isArray(verification.warnings) && verification.warnings.length ? `, ${verification.warnings.length} proxy warning(s) (direct OK): ${verification.warnings.slice(0, 4).join('; ')}` : ''));
  if (deferred.length) {
    L.push(`- deferred source(s): ${deferred.length} — the failed package(s) above are excluded from this re-HEAD (untouched)`);
  }
  L.push(`- measured at ${stamp}`);
  L.push('');
  L.push('Opened automatically by the scheduled liveness probe; please review the evidence table before merging.');
  return L.join('\n');
}

// ============================================================ network helpers

async function timedFetch(url, opts = {}, timeoutMs = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal, redirect: 'follow' });
  } finally {
    clearTimeout(timer);
  }
}

async function withRetry(fn) {
  let lastErr;
  for (let i = 0; i <= RETRIES; i++) {
    try {
      const r = await fn();
      if (r.ok) return r;
      lastErr = new Error(`HTTP ${r.status}`);
      lastErr.status = r.status;
      if (i === RETRIES) return r;
    } catch (e) {
      lastErr = e;
      if (i === RETRIES) throw e;
    }
    await sleep(1500 * (i + 1));
  }
  throw lastErr;
}

function ghHeaders() {
  const tok = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  return {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'aibox-registry-auto-bump',
    ...(tok ? { Authorization: `Bearer ${tok}` } : {}),
  };
}

async function head(url) {
  const res = await withRetry(() => timedFetch(url, { method: 'HEAD' }));
  if (!res.ok) throw Object.assign(new Error(`HEAD ${res.status}`), { status: res.status });
  return { status: res.status, contentLength: res.headers.get('content-length') };
}

/**
 * Declared Content-Length of a URL, or null when it cannot be learned
 * (redirect without length, gateway omitting it, network hiccup). Never throws:
 * a size pre-check must not be the reason a measurement fails — the streaming
 * ceiling in downloadSha still protects the runner.
 */
async function headBytes(url) {
  try {
    const h = await head(url);
    const n = Number(h.contentLength);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

async function downloadSha(url, { maxBytes = MAX_ASSET_BYTES } = {}) {
  let lastErr;
  for (let i = 0; i <= RETRIES; i++) {
    try {
      const res = await timedFetch(url, {}, DOWNLOAD_TIMEOUT_MS);
      if (res.status !== 200 || res.headers.has('content-range')) {
        throw Object.assign(new Error(`Expected complete GET 200, got ${res.status}`), { status: res.status });
      }
      if (!res.body) throw new Error('empty response body');
      const declared = Number(res.headers.get('content-length'));
      if (Number.isFinite(declared) && declared > maxBytes) {
        // Bail out before pulling a single byte of an over-ceiling artifact.
        await res.body.cancel().catch(() => {});
        throw Object.assign(
          new Error(assetSizeProblem('asset', declared, { max: maxBytes }) || 'asset too large'),
          { sizeGate: true });
      }
      const hash = crypto.createHash('sha256');
      let bytes = 0;
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > maxBytes) {
          // No/lying Content-Length: stop mid-stream instead of measuring an
          // arbitrarily large artifact (the ceiling is the point of the gate).
          await reader.cancel().catch(() => {});
          throw Object.assign(
            new Error(assetSizeProblem('asset', bytes, { max: maxBytes }) || 'asset too large'),
            { sizeGate: true });
        }
        hash.update(value);
      }
      if (bytes === 0) throw new Error('zero-byte download');
      return { sha256: hash.digest('hex'), bytes };
    } catch (e) {
      lastErr = e;
      if (e.sizeGate) throw e; // deterministic: retrying cannot change the size
      if (i === RETRIES) throw e;
      await sleep(1500 * (i + 1));
    }
  }
  throw lastErr;
}

const releaseCache = new Map();
async function releaseFor(repo, tag) {
  const key = `${repo}@${tag}`;
  if (releaseCache.has(key)) return releaseCache.get(key);
  let data = null;
  try {
    let res = await withRetry(() =>
      timedFetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: ghHeaders() }));
    if (res.ok) {
      const j = await res.json();
      if (j.tag_name === tag) data = j;
    }
    if (!data) {
      res = await withRetry(() =>
        timedFetch(`https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`,
          { headers: ghHeaders() }));
      if (res.ok) data = await res.json();
    }
  } catch {
    data = null;
  }
  releaseCache.set(key, data);
  return data;
}

// ============================================================ process helpers

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', cwd: root, ...opts });
  if (r.error) return { ok: false, out: '', err: String(r.error.message) };
  return { ok: r.status === 0, out: r.stdout || '', err: r.stderr || '' };
}
const git = (args) => sh('git', args);

/** Measure ONE affected package; throws when its new asset cannot be acquired. */
async function measurePackage(app, plan, id) {
  const pkg = (app.packages || []).find((p) => p.id === id);
  if (!pkg || !(pkg.channels || []).length) return null;
  const direct = pkg.channels.find((c) => c.type === 'direct') || pkg.channels[0];
  const entry = plan.entries.find((e) => e.affected.includes(id));
  const newUrl = applyTokens(direct.url, entry.pairs);
  let ev = null;
  // Release metadata is fetched once: a missing/renamed asset there is the
  // usual reason a group loses its PR, so keep it for the error message.
  let rel = null;
  let assetName = null;
  if (entry.drift.source === 'github' &&
      newUrl.includes(`github.com/${entry.drift.repo}/releases/download/`)) {
    rel = await releaseFor(entry.drift.repo, entry.drift.latestTag);
    assetName = newUrl.split('/').pop().split('?')[0];
    // Readable release that does not carry the file we record → manual item, not
    // a red run (see missingAssetReason). Stop here instead of downloading a URL
    // we already know is 404.
    const missing = missingAssetReason(rel, {
      repo: entry.drift.repo, tag: entry.drift.latestTag, assetName, pkgId: id,
    });
    if (missing) throw Object.assign(new Error(missing), { assetMissing: true });
    const asset = (rel?.assets || []).find((a) => a.name === assetName);
    const m = asset && /^sha256:([0-9a-f]{64})$/.exec(asset.digest || '');
    if (m && Number.isInteger(asset.size) && asset.size > 0) {
      // Size gate on the API-digest path too: this is exactly the path that
      // never downloads anything (comfyui-win is a 2 GB 7z), so an upstream
      // that silently doubles an artifact must stop here — the package is
      // deferred (issue with the measured size) instead of entering a PR.
      const problem = assetSizeProblem(id, asset.size, { max: MAX_ASSET_BYTES });
      if (problem) throw new Error(problem);
      ev = {
        sha256: m[1], sizeBytes: asset.size, url: newUrl,
        method: 'GitHub API release asset digest',
      };
    }
  }
  if (!ev) {
    // No API digest (vendor CDN / npm / renamed asset): the only way to measure
    // is a full download, so check the declared length BEFORE streaming and
    // keep a streaming ceiling as well (see downloadSha).
    const declared = await headBytes(newUrl);
    if (declared !== null) {
      const problem = assetSizeProblem(id, declared, { max: MAX_ASSET_BYTES });
      if (problem) throw new Error(problem);
    }
    try {
      const dl = await downloadSha(newUrl, { maxBytes: MAX_ASSET_BYTES });
      ev = {
        sha256: dl.sha256, sizeBytes: dl.bytes, url: newUrl,
        method: `full download sha256 (${new URL(newUrl).host})`,
      };
    } catch (e) {
      // Explain WHY: the release exists but the recorded file name is not in
      // it (renamed asset, or a release whose assets are still uploading).
      const names = (rel?.assets || []).map((a) => a.name);
      const hint = !rel
        ? ''
        : names.length === 0
          ? ` — release ${entry.drift.latestTag} has 0 published assets`
          : ` — release ${entry.drift.latestTag} publishes: ${names.slice(0, 6).join(', ')}${names.length > 6 ? `, … (${names.length} total)` : ''}; registry expects ${assetName}`;
      throw new Error(`${String(e.message || e)}${hint}`);
    }
  }
  ev.old = { sha256: pkg.sha256, sizeBytes: pkg.sizeBytes };
  ev.hashSource = ev.method.startsWith('GitHub')
    ? `GitHub API release asset digest (measured ${nowIso().slice(0, 10)} UTC by auto-bump CI)`
    : `Full download sha256 measured ${nowIso().slice(0, 10)} UTC by auto-bump CI (source ${new URL(newUrl).host})`;
  return ev;
}

/**
 * Measure a GitHub **source archive** package (archive mode).
 *
 * Difference to measurePackage: source archives are addressed by tag *or* by a
 * pinned commit, and their byte sha256 is not stable (GitHub re-gzips), so the
 * content digest (sha256 of the decompressed tar) is the value the installer
 * actually verifies. Both are measured here from a real download on the CI
 * runner, with a hard size ceiling.
 *
 * `opts.resolveCommit` / `opts.download` are injectable for offline tests.
 */
export async function measureArchivePackage(app, plan, id, opts = {}) {
  const {
    resolveCommit = resolveTagCommit,
    download = downloadFullPackage,
    maxBytes = ARCHIVE_MAX_BYTES,
  } = opts;
  const pkg = (app.packages || []).find((p) => p.id === id);
  if (!pkg) return null;
  const direct = (pkg.channels || []).find((c) => c.type === 'direct') || (pkg.channels || [])[0];
  if (!direct) return null;
  const entry = plan.entries.find((e) => e.affected.includes(id));
  const ref = archiveRefOf(direct.url);
  if (!ref) throw new Error('no GitHub source-archive channel — manual bump required');
  if (entry?.drift.source === 'github' && entry.drift.repo &&
      ref.repo.toLowerCase() !== String(entry.drift.repo).toLowerCase()) {
    throw new Error(`archive repo ${ref.repo} does not match the drifting repo ${entry.drift.repo}`);
  }
  const { mode } = digestPolicy(pkg);
  const urlPairs = [];
  let commit = null;
  let newUrl = applyTokens(direct.url, entry ? entry.pairs : []);
  if (ref.pinned) {
    if (!entry || entry.drift.source !== 'github') {
      throw new Error('commit-pinned archive without a GitHub tag to resolve — manual bump required');
    }
    commit = await resolveCommit(ref.repo, entry.drift.latestTag);
    urlPairs.push([ref.ref, commit]);
    newUrl = direct.url.split(ref.ref).join(commit);
  } else if (entry?.drift.source === 'github' && entry.drift.repo) {
    // tag-addressed archive: the URL change comes from token replacement;
    // still record the source commit for the PR evidence.
    try { commit = await resolveCommit(ref.repo, entry.drift.latestTag); } catch { commit = null; }
  }
  let buf;
  try {
    buf = await download(newUrl, {
      timeoutMs: DOWNLOAD_TIMEOUT_MS, maxInput: maxBytes, userAgent: 'aibox-registry-auto-bump',
    });
  } catch (e) {
    const msg = String(e.message || e);
    throw new Error(/limit/.test(msg)
      ? `archive exceeds the ${Math.round(maxBytes / (1024 * 1024))}MB auto-measurement limit — too large for auto, manual bump required`
      : `archive download failed: ${msg}`);
  }
  if (mode === 'content') {
    // Measurement ceiling (runner memory/time) first, then the installer's own
    // ceiling: a content-mode archive bigger than INSTALLER_MAX_GZIP_BYTES
    // would be rejected at install time ("gzip input limit exceeded"), so it
    // must never be published — refuse and keep the package on bytes mode.
    if (buf.length > MAX_GZIP_BYTES) {
      throw new Error(`archive is ${buf.length} bytes, above the ${MAX_GZIP_BYTES}-byte ` +
        `gzip content-digest measurement limit (AIBOX_CONTENT_MAX_BYTES) — manual bump required`);
    }
    const problem = contentSizeProblem(buf.length, { installerMax: INSTALLER_MAX_GZIP_BYTES });
    if (problem) throw new Error(problem);
  }
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const contentSha256 = mode === 'content' ? gzipContentDigest(buf) : null;
  const day = nowIso().slice(0, 10);
  return {
    sha256,
    sizeBytes: buf.length,
    ...(contentSha256 ? { contentSha256 } : {}),
    url: newUrl,
    urlPairs,
    commit,
    mode,
    old: {
      sha256: pkg.sha256, sizeBytes: pkg.sizeBytes,
      ...(pkg.contentSha256 ? { contentSha256: pkg.contentSha256 } : {}),
    },
    method: contentSha256
      ? 'GitHub source archive: byte sha256 + decompressed-tar content sha256'
      : 'GitHub source archive: byte sha256 (tag-addressed)',
    hashSource: contentSha256
      ? `GitHub source archive pinned to commit ${commit || ref.ref} (measured ${day} UTC by auto-bump CI); contentSha256 = sha256 of the decompressed tar bytes, so gzip re-packaging upstream cannot break installed copies.`
      : `GitHub tag source archive measured ${day} UTC by auto-bump CI; source archives are NOT byte-stable across GitHub regenerations`,
  };
}

/**
 * Per-package isolated measurement (#279): one package's asset failure
 * (404 / renamed asset / network) must not drag down the rest of the app
 * group — that coupling kept whole groups (openclaw) without a PR for weeks.
 * Returns { evidence, failed } with failed = [{ id, reason, assetMissing }];
 * throws only when NOTHING of the group could be measured (whole-group
 * failure). The thrown error carries `assetMissing` — true when every failure
 * was "the readable upstream release does not contain our artifact" (manual
 * item, exit 0) and false/absent for network/API/digest problems (real red).
 * Archive packages go through measureArchivePackage, everything else through
 * measurePackage; both are injectable for offline tests.
 */
export async function measureAll(app, plan, measure = measurePackage, measureArchive = measureArchivePackage) {
  const evidence = {};
  const failed = [];
  for (const id of plan.affected) {
    const pkg = (app.packages || []).find((p) => p.id === id);
    try {
      const ev = await (isArchivePackage(pkg) ? measureArchive : measure)(app, plan, id);
      if (ev) evidence[id] = ev;
    } catch (e) {
      // 400 chars: an asset-missing reason carries upstream's asset names, and
      // those names are the only way a human can rewire the entry.
      failed.push({
        id,
        reason: String(e.message || e).slice(0, 400),
        assetMissing: e.assetMissing === true,
      });
    }
  }
  if (failed.length && Object.keys(evidence).length === 0) {
    const allAssetMissing = failed.every((f) => f.assetMissing);
    const err = new Error(`no package of this group could be measured — ` +
      failed.map((f) => `${f.id}: ${f.reason}`).join('; '));
    err.assetMissing = allAssetMissing;
    err.failures = failed;
    throw err;
  }
  return { evidence, failed };
}

async function verifyChannels(edited, plan) {
  const failures = [];
  const warnings = [];
  let total = 0;
  for (const id of plan.affected) {
    const pkg = (edited.packages || []).find((p) => p.id === id);
    // Source archives answer HEAD without a Content-Length (GitHub redirects to
    // codeload) and are re-gzipped at will — only reachability is meaningful.
    const contentMode = pkg?.hashMode === 'content';
    const perChannel = [];
    for (const ch of pkg?.channels || []) {
      total++;
      let error = '';
      try {
        const h = await head(ch.url);
        if (!contentMode && h.contentLength && Number(h.contentLength) !== pkg.sizeBytes) {
          error = `${id}/${ch.type}: Content-Length ${h.contentLength} != ${pkg.sizeBytes}`;
        }
      } catch (e) {
        error = `${id}/${ch.type}: ${String(e.message || e).slice(0, 120)}`;
      }
      perChannel.push({ type: ch.type, error });
    }
    // 决策（用户裁决 2026-12-20）：direct 通过时，proxy 镜像通道失败只记警告，不阻塞版本更新；
    // direct 失败（或没有 direct 且 proxy 全失败）才视为硬失败。镜像抖动不能再卡住上游新版本。
    const directOk = perChannel.some((c) => c.type === 'direct' && !c.error);
    for (const c of perChannel) {
      if (!c.error) continue;
      if (c.type === 'proxy' && directOk) warnings.push(c.error);
      else failures.push(c.error);
    }
  }
  return { total, ok: total - failures.length, failures, warnings };
}

function runValidate() {
  return sh(process.execPath, [path.join(root, 'scripts', 'validate.mjs')]);
}

function findOpenBumpPr(appId) {
  const r = sh('gh', ['pr', 'list', '--state', 'open', '--limit', '100',
    '--json', 'headRefName,url,number']);
  if (!r.ok) throw new Error(`gh pr list failed: ${r.err.slice(0, 200)}`);
  let prs;
  try { prs = JSON.parse(r.out); } catch { throw new Error('gh pr list: bad JSON'); }
  return prs.find((p) => (p.headRefName || '').startsWith(BRANCH_PREFIX + appId + '-')) || null;
}

// ============================================================ main

async function processGroup(appId, groupDrifts, ctx) {
  const appPath = path.join(root, 'apps', appId, 'app.json');
  if (!fs.existsSync(appPath)) throw new Error(`apps/${appId}/app.json not found`);
  const orig = fs.readFileSync(appPath, 'utf8');
  const app = JSON.parse(orig);
  const plan = planBump(app, groupDrifts);
  if (plan.stale) {
    console.log(`auto-bump: ${appId} — drift already current in app.json, nothing to do`);
    return { status: 'stale' };
  }
  if (!ctx.dryRun) {
    const existing = findOpenBumpPr(appId);
    if (existing) {
      console.log(`auto-bump: ${appId} — open PR already exists (${existing.url}), skipping`);
      return { status: 'existing', branch: existing.headRefName, pr: existing.url };
    }
  }

  console.log(`auto-bump: ${appId} — measuring ${plan.affected.length} package(s) for ${plan.rawVersion} …`);
  const { evidence, failed: measureFailed } = await measureAll(app, plan);
  // Per-package isolation (#279): packages that could not be measured are
  // skipped (untouched) and their source's tag is deferred — the next probe
  // run re-detects and retries it (transient 404s self-heal) while every
  // other package of the group still ships as a PR. Only a group where
  // NOTHING could be measured fails (measureAll throws above).
  const { effPlan, deferred, keptDrifts } = deferPlan(plan, evidence, measureFailed);
  if (deferred.length) {
    console.warn(`auto-bump: ${appId} — deferring ${deferred.length} source(s): ` +
      deferred.map((d) => `${d.source} (${d.packages.map((p) => p.id).join(', ')})`).join('; ') +
      ` — bumping ${effPlan.affected.length} package(s) instead`);
  }
  const branch = branchName(appId, effPlan.rawVersion);
  const stamp = nowIso();
  const edited = applyBump(app, effPlan, evidence, stamp);
  const text = applyTextPatch(orig, app, edited);

  if (!ctx.dryRun) {
    const co = git(['checkout', '-B', branch, ctx.baseSha]);
    if (!co.ok) throw new Error(`git checkout -B ${branch} failed: ${co.err.slice(0, 200)}`);
  }
  const relPath = path.join('apps', appId, 'app.json');
  fs.writeFileSync(path.join(root, relPath), text);
  const restore = () => fs.writeFileSync(path.join(root, relPath), orig);

  const v = runValidate();
  if (!v.ok) {
    restore();
    throw new Error(`validate.mjs failed: ${(v.err || v.out).slice(0, 300)}`);
  }
  const verification = await verifyChannels(edited, effPlan);
  if (verification.failures.length) {
    restore();
    throw new Error(`channel re-HEAD failed: ${verification.failures.slice(0, 3).join('; ')}`);
  }

  const title = `chore: bump ${appId} to ${effPlan.rawVersion}`;
  const body = buildPrBody(edited, effPlan, evidence,
    { ...verification, newVersion: edited.version }, stamp, deferred);

  if (ctx.dryRun) {
    restore();
    const summary = {
      dryRun: true, app: appId, branch, title,
      version: `${plan.oldVersion} → ${edited.version}`,
      packages: effPlan.affected.map((id) => ({
        id,
        sha256: `${evidence[id].old.sha256.slice(0, 12)}… → ${evidence[id].sha256.slice(0, 12)}…`,
        sizeBytes: `${evidence[id].old.sizeBytes} → ${evidence[id].sizeBytes}`,
        method: evidence[id].method,
        url: evidence[id].url,
      })),
      ...(deferred.length ? {
        deferred: deferred.map((d) => ({
          source: d.source,
          packages: d.packages,
          action: 'failed package(s) skipped; source tag kept so the next probe run retries it; drift retained',
        })),
      } : {}),
      verification: `${verification.ok}/${verification.total} OK, 0 failures`,
      prBody: body,
    };
    console.log(JSON.stringify(summary, null, 2));
    return { status: 'dry-run', deferred, keptDrifts };
  }

  const add = git(['add', '--', relPath]);
  if (!add.ok) throw new Error(`git add failed: ${add.err.slice(0, 200)}`);
  const commit = git(['commit', '-m', title]);
  if (!commit.ok) throw new Error(`git commit failed: ${commit.err.slice(0, 200)}`);
  const pushRef = `HEAD:refs/heads/${branch}`;
  let push = git(['push', 'origin', pushRef]);
  if (!push.ok) push = git(['push', '--force', 'origin', pushRef]);
  if (!push.ok) throw new Error(`git push failed: ${push.err.slice(0, 300)}`);

  const bodyFile = path.join(os.tmpdir(), `auto-bump-pr-${appId}-${process.pid}.md`);
  fs.writeFileSync(bodyFile, body);
  const create = sh('gh', ['pr', 'create', '--base', 'main', '--head', branch,
    '--title', title, '--body-file', bodyFile]);
  fs.rmSync(bodyFile, { force: true });
  if (!create.ok) {
    const again = findOpenBumpPr(appId);
    if (again) return { status: 'existing', branch: again.headRefName, pr: again.url };
    throw new Error(`gh pr create failed: ${create.err.slice(0, 300)}`);
  }
  const prUrl = create.out.trim().split('\n').pop();
  console.log(`auto-bump: ${appId} — opened ${prUrl}`);
  return { status: 'created', branch, pr: prUrl, deferred, keptDrifts };
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const di = args.indexOf('--drifts');
  const driftsPath = di >= 0 && args[di + 1]
    ? path.resolve(args[di + 1])
    : path.join(root, 'drifts.json');
  // --only <app>[,<app>…] — restrict a run to specific apps (verified one
  // archive app at a time before letting the whole queue through).
  const oi = args.indexOf('--only');
  const only = oi >= 0 && args[oi + 1]
    ? new Set(String(args[oi + 1]).split(',').map((s) => s.trim()).filter(Boolean))
    : null;

  if (!fs.existsSync(driftsPath)) {
    console.log('auto-bump: no drifts.json — nothing to do');
    return 0;
  }
  const drifts = JSON.parse(fs.readFileSync(driftsPath, 'utf8'));
  const aDrifts = drifts.filter((d) => classifyDrift(d) === 'A');
  if (aDrifts.length === 0) {
    console.log('auto-bump: no new-version (A-class) drifts');
    return 0;
  }
  const bDrifts = drifts.filter((d) => classifyDrift(d) !== 'A');
  console.log(`auto-bump: ${aDrifts.length} A-class drift(s) across ` +
    `${new Set(aDrifts.map((d) => d.app)).size} app(s)`);

  const groups = new Map();
  for (const d of aDrifts) {
    if (!d.app) continue;
    if (only && !only.has(d.app)) continue;
    if (!groups.has(d.app)) groups.set(d.app, []);
    groups.get(d.app).push(d);
  }
  if (only) {
    const skipped = [...new Set(aDrifts.map((d) => d.app))].filter((a) => !groups.has(a));
    console.log(`auto-bump: --only ${[...only].join(',')} — ${groups.size} app(s) in scope` +
      (skipped.length ? ` (skipping ${skipped.join(', ')})` : ''));
    if (groups.size === 0) return 0;
  }

  const ctx = { dryRun };
  if (!dryRun) {
    const dirty = git(['status', '--porcelain']);
    if (!dirty.ok) throw new Error(`git status failed: ${dirty.err.slice(0, 200)}`);
    if (dirty.out.trim()) throw new Error('working tree not clean — commit or stash first');
    const head = git(['rev-parse', 'HEAD']);
    if (!head.ok) throw new Error('git rev-parse HEAD failed');
    ctx.baseSha = head.out.trim();
    git(['config', 'user.name', 'github-actions[bot]']);
    git(['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com']);
  }

  const bumps = [];
  const failed = [];
  const manual = []; // issue-class: upstream ships no artifact for us (not red)
  let remaining = [...bDrifts, ...aDrifts]; // A stays until its group resolves
  const persist = () => {
    if (dryRun) return;
    fs.writeFileSync(driftsPath, JSON.stringify(remaining, null, 2));
    if (bumps.length) {
      fs.writeFileSync(path.join(root, 'auto-bumps.json'),
        JSON.stringify(bumps, null, 2));
    }
  };

  for (const [appId, ds] of groups) {
    try {
      const res = await processGroup(appId, ds, ctx);
      // Deferred sources keep their drift (package-granular note below) so the
      // next probe run retries them; everything else in the group resolves.
      const kept = new Set(res.keptDrifts || []);
      remaining = remaining.filter((d) => !ds.includes(d) || kept.has(d));
      // keptDrifts[i] pairs with deferred[i] (same source, same order)
      (res.keptDrifts || []).forEach((d, i) => {
        const note = (res.deferred || [])[i];
        const src = note ? `${note.source}: ` : '';
        const pkgs = note ? note.packages.map((p) => `\`${p.id}\` (${p.reason})`).join(', ') : '';
        d.body = `${d.body}\n\nAuto-bump deferred this source — package measurement failed: ` +
          `${src}${pkgs}\nThe rest of the group was bumped in ${res.pr || '(dry-run)'}. ` +
          `This source keeps its recorded tag; auto-bump retries it on a later probe run ` +
          `(once this group has no open bump PR). If it keeps failing, ` +
          `update apps/${appId}/app.json manually.`;
      });
      if (res.status === 'created' || res.status === 'existing') {
        bumps.push({
          app: appId, status: res.status, branch: res.branch, pr: res.pr || null,
          version: planRawFor(ds),
          ...(res.deferred?.length ? { deferred: res.deferred } : {}),
        });
      }
      persist();
    } catch (e) {
      const msg = String(e.message || e);
      if (e.assetMissing === true) {
        // Manual class: the upstream release exists and is readable, it just
        // does not carry the artifacts we record (asset renamed/dropped, or a
        // release whose desktop build failed and published only lean CLI/ACP
        // assets). Nothing can be measured, so no PR is possible — but nothing
        // is broken on our side either: the drift keeps its recorded tag and is
        // retried every run. Report it as an issue-class item and keep the run
        // green, otherwise a normal upstream packaging change would page us
        // every single day (goose v1.62.0 shipped goose-acp-* only).
        console.warn(`auto-bump: ${appId} — MANUAL (issue-class): ${msg}`);
        const note = buildManualNote(appId, e.failures || [], ds);
        for (const d of ds) d.body = `${d.body}\n\n${note}`;
        manual.push({ app: appId, reason: msg, failures: e.failures || [] });
        persist();
        continue;
      }
      console.error(`auto-bump: ${appId} FAILED — ${msg}`);
      for (const d of ds) {
        d.body = `${d.body}\n\nAuto-bump attempt failed: ${msg}\nManual PR needed.`;
      }
      failed.push(appId);
      persist();
    }
  }

  if (dryRun) {
    console.log('auto-bump: dry-run complete — no files, branches or PRs were written');
  } else {
    console.log(`auto-bump: done — ${bumps.length} PR(s)/open PR(s), ` +
      `${manual.length} manual item(s) (issue-class, not a failure), ` +
      `${failed.length} failure(s); drifts.json now holds ${remaining.length} issue-class item(s)`);
    if (manual.length) {
      console.log(`auto-bump: manual item(s) filed as issues — ` +
        manual.map((m) => m.app).join(', ') +
        ' (upstream release ships no artifact for the recorded package; retried every run)');
    }
  }
  return failed.length ? 1 : 0;
}

function planRawFor(ds) {
  const primary = ds.find((d) => d.source === 'github') || ds[0];
  return stripV(primary.latestTag);
}

export { verifyChannels }; // exported for debugging/introspection

// ============================================================ entry guard

const isMain = process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main()
    .then((code) => process.exit(code))
    .catch((e) => {
      console.error(`auto-bump failed: ${String(e.message || e)}`);
      process.exit(1);
    });
}
