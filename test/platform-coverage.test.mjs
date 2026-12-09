// Static platform-coverage invariant: every app must produce a NON-EMPTY install
// plan on both target platforms, and every declared `arch` must be one of the
// four values the client understands.
//
// Why (real incident): a package marked `arch: "universal"` was treated as
// non-matching by an older client, and an app whose packages covered only one
// platform had no cross-platform fallback → on macOS/ARM the plan resolved to
// an empty list, so the app page rendered **no install button**. The client now
// falls back across architectures (with an explicit notice), but nothing on the
// data side prevents a new app from shipping a single-platform package set.
// This test is that gate: it reads the real apps/*/app.json (no fixtures),
// mirrors the client's plan-selection logic, and fails when a target platform
// cannot be installed unless the app is explicitly allowlisted with a reason.
//
// Two failure modes it also guards:
//   * allowlist rot   — an allowlisted app that HAS since gained the missing
//                      platform must be removed from the allowlist (no stale
//                      immunity for future regressions).
//   * arch typos      — `arm64-quiet`, `ARM64`, `amd64`, … silently never match.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
const APPS = join(ROOT, 'apps');

/** The only arch literals the client matches on (see aibox-app plan.ts). */
export const ARCH_VALUES = ['x64', 'arm64', 'any', 'universal'];

/** Arch values that can actually run natively on the given target machine. */
export const NATIVE_ARCHS = {
  'windows/x64': ['x64', 'any', 'universal'],
  // x64 is accepted on Apple Silicon: the client falls back to an x64 build
  // (Rosetta) and shows an explicit arch notice on the plan page.
  'macos/arm64': ['arm64', 'any', 'universal', 'x64'],
};

/** Targets the product must be installable on, in the order we report them. */
export const TARGETS = [
  { platform: 'windows', arch: 'x64' },
  { platform: 'macos', arch: 'arm64' },
];

/**
 * Explicit exemptions: appId → human reason. Only for apps where the upstream
 * genuinely ships nothing for the target platform (documented, not guessed).
 * Everything not listed here must be installable on all TARGETS.
 */
export const ALLOWLIST = {
  // 2026-12-09 真机实测：pkg 的 preinstall（./prepareRuntime）要 launchctl asuser + sudo
  // 才能以桌面用户身份准备 Bun 运行时；AiBOX 全程零提权 → 非提权 install 必失败
  // （installer 报「运行软件包的脚本时出错」）。故撤掉 macOS 变体，Mac 用户走官网 Installer。
  // 恢复条件：支持「需管理员权限的安装包」专用流程（要产品裁决）。
  toonflow:
    'macOS 版只有 pkg，preinstall 需管理员/桌面会话权限；AiBOX 零提权装不了（详见 app.json maintenance.notes），Mac 用户引导到官网',
};

// ---------------------------------------------------------------- checker
// Mirrors aibox-app/src/state/plan.ts :: buildPlan (selection block only):
//   route = routes[platform] ?? routes[region] ?? routes.global ?? []
//   steps → resolveStepId (arm64 rewrites `-x64` steps to `-arm64`) → arch filter
//   empty result → fall back to every package that declares the platform
// Keeping this in sync is the point: if the client changes, this test lies.

/** arch 缺省/'any'/'universal' 视为匹配本机架构（客户端同一判定）。 */
export function matchesMachine(pkg, platform, arch) {
  const platforms = pkg.platforms || [];
  if (platforms.length > 0 && !platforms.includes(platform)) return false;
  const want = String(pkg.arch ?? 'any').trim().toLowerCase();
  if (!want || want === 'any' || want === 'universal') return true;
  return want === arch.trim().toLowerCase();
}

/** arm64 机器上把 steps 里 `-x64` 的步骤换成 `-arm64` 变体（若存在）。 */
export function resolveStepId(id, arch, byId) {
  if (arch === 'arm64' && id.endsWith('-x64')) {
    const alt = `${id.slice(0, -4)}-arm64`;
    if (byId.has(alt)) return alt;
  }
  return id;
}

/** 客户端实际会选中的包（含跨架构回落），返回 { route, selected, fallback }。 */
export function selectFor(app, platform, arch, region = 'global') {
  const byId = new Map((app.packages || []).map((p) => [p.id, p]));
  const routeList = app.routes?.[platform] ?? app.routes?.[region] ?? app.routes?.global ?? [];
  const route = routeList[0];
  const steps = route ? app.routePlans?.[route]?.steps : undefined;

  let selected = [];
  let fallback = false;
  if (steps && steps.length > 0) {
    selected = steps
      .map((id) => byId.get(resolveStepId(id, arch, byId)))
      .filter((p) => p && matchesMachine(p, platform, arch))
      .filter((p, i, all) => all.findIndex((c) => c.id === p.id) === i);
  }
  if (selected.length === 0) {
    // fallback: same platform, any architecture (client shows an arch notice)
    selected = (app.packages || []).filter(
      (p) => (p.platforms || []).length === 0 || p.platforms.includes(platform),
    );
    if (selected.length > 0) fallback = true;
  }
  return { route, selected, fallback };
}

/**
 * Coverage verdict for one app × target. `ok` means: the client's plan is
 * non-empty AND at least one selected package is native for that machine.
 */
export function coverage(app, platform, arch) {
  const { route, selected, fallback } = selectFor(app, platform, arch);
  const native = NATIVE_ARCHS[`${platform}/${arch}`];
  const ids = selected.map((p) => p.id);
  const nativeIds = selected
    .filter((p) => native.includes(String(p.arch ?? 'any').trim().toLowerCase()))
    .map((p) => p.id);
  return {
    ok: ids.length > 0 && nativeIds.length > 0,
    route,
    empty: ids.length === 0,
    fallback,
    selected: ids,
    nativeIds,
    inventory: (app.packages || []).map((p) =>
      `${p.id}[${(p.platforms || []).join('+')}:${p.arch ?? '?'}]`),
  };
}

function describe(app, target) {
  const c = coverage(app, target.platform, target.arch);
  return `${app.id} · ${target.platform}/${target.arch}: ` +
    (c.empty
      ? 'plan is EMPTY (no package for this platform)'
      : `no native-arch package (selected: ${c.selected.join(', ')}; ` +
        `native archs: ${NATIVE_ARCHS[`${target.platform}/${target.arch}`].join('/')})`) +
    `\n    现有包: ${c.inventory.join(' ') || '(none)'}`
    + (c.route ? `\n    路线: ${c.route}` : '\n    路线: (none declared)');
}

// ---------------------------------------------------------------- real data
function loadApps(dir = APPS) {
  return readdirSync(dir)
    .filter((d) => statSync(join(dir, d)).isDirectory())
    .filter((d) => {
      try {
        statSync(join(dir, d, 'app.json'));
        return true;
      } catch {
        return false;
      }
    })
    .sort()
    .map((d) => JSON.parse(readFileSync(join(dir, d, 'app.json'), 'utf8')));
}

const apps = loadApps();

test('归档里有附应用（防止误把测试跑空）', () => {
  assert.ok(apps.length >= 30, `apps/*/app.json 数量异常: ${apps.length}`);
});

test('arch 取值必须是 x64/arm64/any/universal（本轮故障直接诱因）', () => {
  const bad = [];
  for (const app of apps) {
    for (const pkg of app.packages || []) {
      const v = pkg.arch;
      if (typeof v !== 'string' || !ARCH_VALUES.includes(v)) {
        bad.push(`${app.id}/${pkg.id}: arch=${JSON.stringify(v)}`);
      }
    }
  }
  assert.deepEqual(bad, [],
    `非法 arch 值（客户端永远匹配不上，plan 会变空）:\n  ${bad.join('\n  ')}`);
});

for (const target of TARGETS) {
  test(`每个应用在 ${target.platform}/${target.arch} 上都有可装入包（或显式 allowlist）`, () => {
    const failures = [];
    for (const app of apps) {
      if (Object.prototype.hasOwnProperty.call(ALLOWLIST, app.id)) continue;
      const c = coverage(app, target.platform, target.arch);
      if (!c.ok) failures.push(describe(app, target));
    }
    assert.deepEqual(failures, [],
      `${failures.length} 个应用在 ${target.platform}/${target.arch} 上没有安装入口\n` +
      `（缺数据就补包；上游确实没有该平台资产才进 ALLOWLIST 并写原因）:\n\n  ` +
      failures.join('\n\n  '));
  });
}

test('allowlist 不腐化：已补上包的条目必须删除，理由不能为空', () => {
  const stale = [];
  for (const [appId, reason] of Object.entries(ALLOWLIST)) {
    assert.equal(typeof reason, 'string', `ALLOWLIST[${appId}] 理由必须是字符串`);
    assert.ok(reason.trim().length >= 10, `ALLOWLIST[${appId}] 理由太短，写清楚上游缺什么`);
    const app = apps.find((a) => a.id === appId);
    assert.ok(app, `ALLOWLIST 引用了不存在的应用 ${appId}`);
    const stillMissing = TARGETS.filter((t) => !coverage(app, t.platform, t.arch).ok)
      .map((t) => `${t.platform}/${t.arch}`);
    if (stillMissing.length === 0) {
      stale.push(`${appId}: 所有目标平台都已可装 → 从 ALLOWLIST 删除`);
    }
  }
  assert.deepEqual(stale, [], `allowlist 腐化（会掩盖未来回归）:\n  ${stale.join('\n  ')}`);
});

// ---------------------------------------------------------------- self-tests
// The real-data allowlist is expected to be empty once upstream gaps are closed,
// so the checker itself is pinned against synthetic fixtures here.
const pkg = (id, platforms, arch) => ({ id, platforms, arch, channels: [], install: { args: [] } });
const fixture = (packages, steps, routes = { global: ['p'], cn: ['p'] }) => ({
  id: 'fix', packages, routes, routePlans: { p: { steps } },
});

test('checker: 单平台包集 → 另一个平台判定为空计划', () => {
  const app = fixture([pkg('win', ['windows'], 'x64')], ['win']);
  assert.equal(coverage(app, 'windows', 'x64').ok, true);
  const mac = coverage(app, 'macos', 'arm64');
  assert.equal(mac.ok, false);
  assert.equal(mac.empty, true);
});

test('checker: arch=x64 的 mac 包在 arm64 上算可装（客户端跨架构回落 + 提示）', () => {
  const app = fixture([pkg('mac', ['macos'], 'x64')], ['mac']);
  const c = coverage(app, 'macos', 'arm64');
  assert.equal(c.ok, true);
  assert.equal(c.fallback, true, '必须走回落路径（计划页会提示架构）');
});

test('checker: arch=universal/any 两端都算原生', () => {
  for (const arch of ['universal', 'any']) {
    const app = fixture([pkg('both', ['windows', 'macos'], arch)], ['both']);
    assert.equal(coverage(app, 'macos', 'arm64').ok, true, `${arch} 应匹配 arm64`);
    assert.equal(coverage(app, 'macos', 'arm64').fallback, false);
    assert.equal(coverage(app, 'windows', 'x64').ok, true, `${arch} 应匹配 x64`);
  }
});

test('checker: steps 里只有 -x64 步骤时，arm64 会换到 -arm64 变体（不误判为缺口）', () => {
  const app = fixture(
    [pkg('tool-mac-x64', ['macos'], 'x64'), pkg('tool-mac-arm64', ['macos'], 'arm64')],
    ['tool-mac-x64'],
  );
  assert.equal(coverage(app, 'macos', 'arm64').ok, true);
  assert.equal(coverage(app, 'macos', 'arm64').fallback, false, '变体替换不是跨架构回落');
  assert.deepEqual(coverage(app, 'macos', 'arm64').nativeIds, ['tool-mac-arm64']);
});

test('checker: 只有 arm64 包的 windows 目标算缺口（arm64 机上装不了 x64）', () => {
  const app = fixture([pkg('win-arm', ['windows'], 'arm64')], ['win-arm']);
  assert.equal(coverage(app, 'windows', 'x64').ok, false);
});

test('checker: arch 字面量守卫拦下大写/别名（客户端小写归一，覆盖判定拦不住）', () => {
  // 客户端比较前会 trim + toLowerCase，所以 'ARM64' 反而能装上 —— 真正的闸门是
  // arch 字面量白名单（自动 bump / 人工加包时写错值只能在这里被拦下）。
  assert.ok(!ARCH_VALUES.includes('ARM64'));
  assert.ok(!ARCH_VALUES.includes('amd64'));
  assert.ok(!ARCH_VALUES.includes('arm64-quiet'));
  const app = fixture([pkg('typo', ['macos'], 'arm64-quiet')], ['typo']);
  // 不在白名单的值同时也不匹配本机架构 → 覆盖面必须报缺口
  assert.equal(coverage(app, 'macos', 'arm64').ok, false);
});
