import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gradeChannelResults, VERDICT_REDUNDANT_ROUTE, VERDICT_DIRECT_DOWN,
  VERDICT_NO_PROXY, VERDICT_CONTENT, VERDICT_HEALTHY,
  VERDICT_PROXY_ONLY_DOWN } from '../scripts/lib/channel-grade.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

const direct = (ok, extra = {}) => ({ kind: 'direct', ok, ...extra });
const proxy = (ok, extra = {}) => ({ kind: 'proxy', ok, ...extra });

// --------------------------------------------------------------------------
// Grading rules. A package ships the same artifact on several routes; one
// flaky accelerator is NOT "the app is broken" when the others serve it.
test('grading: direct ok + one proxy ok → the failing channel is a warning, not a drift', () => {
  const g = gradeChannelResults([direct(true), proxy(true), proxy(false)]);
  assert.equal(g.verdict, VERDICT_REDUNDANT_ROUTE);
  assert.deepEqual(g.drifts, []);
  assert.equal(g.warnings.length, 1);
  assert.equal(g.warnings[0].kind, 'proxy');
  assert.equal(g.note, 'direct ✓ / 1/2 proxy ✓');
});

test('grading: direct ok + every proxy down → drift (CN users have no route left)', () => {
  const g = gradeChannelResults([direct(true), proxy(false), proxy(false)]);
  assert.equal(g.verdict, VERDICT_NO_PROXY);
  assert.equal(g.warnings.length, 0);
  assert.equal(g.drifts.length, 2);
});

test('grading: direct down → drift regardless of proxy health (unchanged behaviour)', () => {
  const withProxies = gradeChannelResults([direct(false), proxy(true), proxy(true)]);
  assert.equal(withProxies.verdict, VERDICT_DIRECT_DOWN);
  assert.equal(withProxies.warnings.length, 0);
  assert.deepEqual(withProxies.drifts.map((r) => r.kind), ['direct']);

  // direct + the only proxy dead → nothing is installable, so both are drifts
  const nothingLeft = gradeChannelResults([direct(false), proxy(false)]);
  assert.equal(nothingLeft.verdict, VERDICT_DIRECT_DOWN);
  assert.equal(nothingLeft.warnings.length, 0);
  assert.equal(nothingLeft.drifts.length, 2);
});

test('grading: everything green → nothing to report; everything red → all drifts', () => {
  const ok = gradeChannelResults([direct(true), proxy(true), proxy(true)]);
  assert.equal(ok.verdict, VERDICT_HEALTHY);
  assert.deepEqual([ok.drifts.length, ok.warnings.length], [0, 0]);

  const dead = gradeChannelResults([direct(false), proxy(false), proxy(false)]);
  assert.equal(dead.verdict, VERDICT_DIRECT_DOWN);
  assert.equal(dead.drifts.length, 3);
  assert.equal(dead.warnings.length, 0);
});

test('grading: a content verdict is never demoted, even with a healthy redundant route', () => {
  const g = gradeChannelResults([direct(true), proxy(true), proxy(false, { content: true })]);
  assert.equal(g.verdict, VERDICT_CONTENT);
  assert.equal(g.warnings.length, 0);
  assert.equal(g.drifts.length, 1);
  assert.equal(g.drifts[0].content, true);
});

test('grading: proxy-only package keeps the redundancy rule (all proxies down → drift)', () => {
  const oneUp = gradeChannelResults([proxy(true), proxy(false)]);
  assert.equal(oneUp.verdict, VERDICT_REDUNDANT_ROUTE);
  assert.equal(oneUp.drifts.length, 0);
  assert.equal(oneUp.warnings.length, 1);

  const allDown = gradeChannelResults([proxy(false), proxy(false)]);
  assert.equal(allDown.verdict, VERDICT_PROXY_ONLY_DOWN);
  assert.equal(allDown.drifts.length, 2);
  assert.equal(allDown.warnings.length, 0);
});

// --------------------------------------------------------------------------
// End-to-end through the real CLI: build a throwaway registry root, point its
// channels at a local server / a closed port, run scripts/probe.mjs, and read
// the two output files the workflow consumes.
function closedPort() {
  return new Promise((resolve) => {
    const s = http.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

async function runProbeFixture(channelPlan) {
  const payload = Buffer.from('fixture tar body '.repeat(200));
  const gz = gzipSync(payload);
  const server = http.createServer((req, res) => {
    if (req.method === 'HEAD') { res.writeHead(200, { 'Content-Length': gz.length }); res.end(); return; }
    // body without Content-Length → chunked framing (the tolerant measure path)
    res.writeHead(200);
    res.end(gz);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const dead = `http://127.0.0.1:${await closedPort()}`;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-fixture-'));
  try {
    fs.cpSync(path.join(repo, 'scripts'), path.join(root, 'scripts'), { recursive: true });
    const channels = channelPlan.map(({ type, route }) => ({
      type,
      url: `${route === 'ok' ? base : dead}/ok`,
      region: type === 'direct' ? 'global' : 'cn',
      note: '',
      operator: 'github',
    }));
    fs.mkdirSync(path.join(root, 'apps', 'demo'), { recursive: true });
    fs.writeFileSync(path.join(root, 'apps', 'demo', 'app.json'), JSON.stringify({
      id: 'demo',
      name: 'Demo',
      packages: [{
        id: 'demo-mac',
        channels,
        hashMode: 'content',
        sha256: sha(gz),
        contentSha256: sha(payload),
        sizeBytes: gz.length,
      }],
    }));
    const run = await new Promise((resolve) => {
      // async spawn, NOT spawnSync: the fixture's http server lives in THIS
      // process, so a synchronous wait would block the very replies the child
      // is asking for. AIBOX_PROBE_RETRIES=0 keeps dead-channel failures fast
      // (the retry budget itself is covered by the package-digest tests).
      const child = spawn(process.execPath, ['scripts/probe.mjs'], {
        cwd: root,
        env: { ...process.env, GH_TOKEN: '', AIBOX_PROBE_RETRIES: '0' },
      });
      let stdout = '', stderr = '';
      child.stdout.on('data', (d) => { stdout += d; });
      child.stderr.on('data', (d) => { stderr += d; });
      child.on('close', (code) => resolve({ status: code, stdout, stderr }));
      child.on('error', (e) => resolve({ status: -1, stdout, stderr: String(e) }));
    });
    const read = (f) => {
      const p = path.join(root, f);
      return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
    };
    return { run, drifts: read('drifts.json'), warnings: read('probe-warnings.json'), report: read('probe-report.json') };
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('probe CLI: a single dead accelerator files NO issue and is reported as a warning', async () => {
  const { run, drifts, warnings, report } = await runProbeFixture([
    { type: 'direct', route: 'ok' }, { type: 'proxy', route: 'ok' }, { type: 'proxy', route: 'dead' },
  ]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.deepEqual(drifts, []);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].severity, 'warning');
  assert.equal(warnings[0].app, 'demo');
  assert.equal(warnings[0].channel, 'proxy');
  assert.match(warnings[0].routes, /direct ✓ \/ 1\/2 proxy ✓/);
  assert.equal(report.summary.drifts, 0);
  assert.equal(report.summary.warnings, 1);
});

test('probe CLI: direct ok + every proxy dead still files drifts (no route left)', async () => {
  const { run, drifts, warnings } = await runProbeFixture([
    { type: 'direct', route: 'ok' }, { type: 'proxy', route: 'dead' }, { type: 'proxy', route: 'dead' },
  ]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(drifts.length, 2);
  assert.equal(warnings.length, 0);
  assert.ok(drifts.every((d) => d.driftClass === 'B' && d.title.includes('(proxy)')));
});

test('probe CLI: direct down files one drift even when a proxy works', async () => {
  const { run, drifts, warnings } = await runProbeFixture([
    { type: 'direct', route: 'dead' }, { type: 'proxy', route: 'ok' },
  ]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(drifts.length, 1);
  assert.equal(warnings.length, 0);
  assert.match(drifts[0].title, /direct\)/);
});

// --------------------------------------------------------------------------
// The workflow contract: warnings must never be able to become issues. The
// issue-filing step iterates drifts.json only; probe-warnings.json is summary
// material and an artifact.
test('workflow files issues from drifts.json only — warnings stay summary material', () => {
  const yml = fs.readFileSync(path.join(repo, '.github', 'workflows', 'ci.yml'), 'utf8');
  const fileStep = yml.slice(yml.indexOf('- name: "File issues on drift'));
  const fileStepBody = fileStep.slice(0, fileStep.indexOf('# Self-heal signal'));
  // exactly one jq loop feeds `gh issue create`, and it reads drifts.json
  assert.ok(fileStepBody.includes("done < <(jq -c '.[]' drifts.json)"), 'issue loop must read drifts.json');
  assert.ok(!/done < <\(jq[^)]*probe-warnings/.test(yml), 'no read loop may iterate probe-warnings.json');
  assert.ok(fileStepBody.includes('probe-warnings.json'), 'warnings must be surfaced in the job summary');
  assert.ok(yml.includes('probe-warnings.json'), 'warnings must be uploaded as an artifact');
});

// auto-bump refuses to touch the tree when it is dirty (it commits app.json
// edits), and the probe writes its artifacts into the checkout — so every new
// artifact file MUST be gitignored, otherwise the bump step fails on a clean
// checkout (observed: run 47764594547 failed with "working tree not clean").
test('.gitignore covers every probe artifact so the bump step keeps a clean tree', () => {
  const ignore = fs.readFileSync(path.join(repo, '.gitignore'), 'utf8');
  for (const f of ['probe-report.json', 'drifts.json', 'probe-warnings.json']) {
    assert.ok(ignore.split('\n').includes(f), `${f} must be gitignored`);
  }
});
