/**
 * 升级/重装的破坏面审计（2026-12-09 真机踩出来的坑）。
 *
 * 为什么要有这个测试：AiBOX 的安装脚本大多是「重建式」的——先 `rm -rf` 目标目录再解包。
 * 这些目录里往往就躺着用户资产（ComfyUI 的 models / SillyTavern 的聊天记录）。
 * 升级流程会先按 `maintenance.dataPaths` 备份，但如果**脚本删的目录没被 dataPaths 覆盖**，
 * 备份会「成功」（复制了别的地方），用户的对话/模型照样被删。
 *
 * 所以这里的规则是硬约束：
 *   脚本里 `rm -rf "$HOME/<X>"` / `Remove-Item $env:USERPROFILE\<X>` 的 X，
 *   必须被某个 dataPath 覆盖（相等 / X 是 dataPath 的父目录 / dataPath 是 X 的父目录）。
 *
 * 例外只允许两类（都不可能是用户资产）：
 *   - 临时目录（mktemp/$T/$M/$S/$TEMP/tmp）
 *   - AiBOX 自己的缓存（.aibox/）
 *   - 应用 bundle（/Applications/*.app / %LOCALAPPDATA%\Programs\*）——这里删的是程序本体，
 *     用户数据在别处；但它们同样不该「备份了整个包」，因此只做提醒不强制。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appsDir = join(here, '..', 'apps');

const loadApps = () =>
  readdirSync(appsDir)
    .filter((d) => statSync(join(appsDir, d)).isDirectory())
    .filter((d) => {
      try {
        statSync(join(appsDir, d, 'app.json'));
        return true;
      } catch {
        return false;
      }
    })
    .sort()
    .map((d) => JSON.parse(readFileSync(join(appsDir, d, 'app.json'), 'utf8')));

const apps = loadApps();

/** 把 dataPaths 归一成「相对用户家目录」的路径段（`~/a/b` → `a/b`）。 */
export function homeRelativeDataPaths(app) {
  const raw = [app?.maintenance?.dataPaths, app?.dataPaths]
    .flat()
    .filter((x) => typeof x === 'string');
  return raw
    .map((p) => p.trim())
    .map((p) => {
      if (p.startsWith('~/')) return p.slice(2);
      if (p.startsWith('$HOME/')) return p.slice(6);
      if (p.startsWith('%USERPROFILE%\\')) return p.slice('%USERPROFILE%\\'.length).replaceAll('\\', '/');
      return p;
    })
    .map((p) => p.replace(/\/+$/, ''))
    .filter(Boolean);
}

const HOME_DELETE = [
  // sh: rm -rf "$HOME/x" / rm -rf ~/x
  /rm\s+-rf\s+["']?\$(?:\{HOME\}|HOME)\/([^"'\s;&|]+)/g,
  /rm\s+-rf\s+["']?~\/([^"'\s;&|]+)/g,
  // powershell: Remove-Item -Recurse -Force $env:USERPROFILE\x
  /Remove-Item[^;|]*?\$env:USERPROFILE\\([^"';|\s}]+)/g,
];

/** 明确「不是用户资产」的路径前缀。 */
const SAFE_PREFIX = [/^\.aibox(\/|$)/, /^AppData\/Local\/Temp(\/|$)/, /^tmp(\/|$)/];

/** 脚本里会删掉的、位于用户家目录下的路径（相对家目录）。 */
export function homeDeletes(pkg) {
  const blob = (pkg?.install?.args ?? []).map((a) => String(a)).join(' ');
  const out = new Set();
  for (const re of HOME_DELETE) {
    for (const m of blob.matchAll(re)) {
      const p = m[1].replaceAll('\\', '/').replace(/\/+$/, '');
      if (!p) continue;
      if (SAFE_PREFIX.some((s) => s.test(p))) continue;
      // 变量占位（$T / $M / $S / $dst）不是具体路径，跳过（临时目录约定）
      if (p.startsWith('$')) continue;
      out.add(p);
    }
  }
  return [...out];
}

/** 删除的目录是否被 dataPaths 覆盖（含互为父目录的两种情况）。 */
export function coveredByDataPaths(target, dataPaths) {
  return dataPaths.some((dp) => {
    const a = dp.replace(/\/+$/, '');
    const b = target.replace(/\/+$/, '');
    // 用 path 段比较，避免 `SillyTavern2` 命中 `SillyTavern`
    return a === b || b.startsWith(`${a}/`) || a.startsWith(`${b}/`);
  });
}

test('脚本里 rm -rf 的用户目录必须被 dataPaths 覆盖（否则升级会删用户数据）', () => {
  const failures = [];
  for (const app of apps) {
    const dp = homeRelativeDataPaths(app);
    for (const pkg of app.packages ?? []) {
      for (const target of homeDeletes(pkg)) {
        if (!coveredByDataPaths(target, dp)) {
          failures.push(`${app.id}/${pkg.id}: 脚本删除 ~/${target}，但 dataPaths 没有覆盖它（会有备份成功、数据被删的坑）`);
        }
      }
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('审计器本身有效：能识别两种写法', () => {
  assert.deepEqual(
    homeDeletes({ install: { args: ['bash', '-lc', 'rm -rf "$HOME/SillyTavern"; mkdir -p "$HOME/SillyTavern"'] } }),
    ['SillyTavern'],
  );
  assert.deepEqual(
    homeDeletes({
      install: {
        args: ['powershell', '-Command', 'if(Test-Path $dst){Remove-Item -Recurse -Force $env:USERPROFILE\\Foo}'],
      },
    }),
    ['Foo'],
  );
  // 临时目录与自家缓存不算
  assert.deepEqual(
    homeDeletes({ install: { args: ['sh', '-c', 'rm -rf "$HOME/.aibox/tmp" ; rm -rf "$HOME/tmp/x"'] } }),
    [],
  );
});

/**
 * `maintenance.upgrade.preservesData` 与脚本必须自洽（comfyui 的教训反向用）：
 * 声明了「升级保留用户数据、不需要全量备份」的应用，脚本里就不能再出现
 * `rm -rf "$HOME/X"` —— 否则「不备份」+「会删」= 静默丢用户几十 GB 模型。
 */
const PRESERVES = (app) => app?.maintenance?.upgrade?.preservesData === true;

test('声明 preservesData 的应用，脚本里不许有 rm -rf 家目录（否则等于不备份还删）', () => {
  const offenders = [];
  for (const app of apps) {
    if (!PRESERVES(app)) continue;
    for (const pkg of app.packages ?? []) {
      for (const target of homeDeletes(pkg)) {
        offenders.push(`${app.id}/${pkg.id}: 声明了 preservesData，却仍删 ~/${target}`);
      }
    }
  }
  assert.deepEqual(offenders, [], offenders.join('\n'));
});

test('comfyui 确实声明了 preservesData 且 dataPaths 仍指向安装目录（完成页/卸载残留要用）', () => {
  const comfy = apps.find((a) => a.id === 'comfyui');
  assert.ok(comfy, 'comfyui app.json missing');
  assert.equal(PRESERVES(comfy), true);
  assert.ok(homeRelativeDataPaths(comfy).includes('ComfyUI'), 'dataPaths 应保留 ~/ComfyUI（展示安装位置），只是不再据此备份几十 GB');
});

test('覆盖判定按路径段，不做前缀误判', () => {
  assert.equal(coveredByDataPaths('SillyTavern', ['SillyTavern']), true);
  assert.equal(coveredByDataPaths('SillyTavern/data', ['SillyTavern']), true);
  assert.equal(coveredByDataPaths('SillyTavern', ['SillyTavern/data']), true);
  assert.equal(coveredByDataPaths('SillyTavern2', ['SillyTavern']), false);
});

test('数据文件里的 dataPaths 必须是数组（写成 {} 会让客户端闸门静默失效）', () => {
  // 2026-12-10 真机：sillytavern 顶层写成 `dataPaths: {}`。
  // 客户端 `homeRelativeDataPaths` 用 `...doc.dataPaths` 展开 → TypeError →
  // S8Manage 的逐应用 try/catch 吞掉 → G1「会重建哪些目录」静默不弹，直接进重装，
  // 而它的脚本第一句就是 `rm -rf "$HOME/SillyTavern"`。
  // 客户端已经加了 asList 防御，这里再从数据侧钉一次：不许出现非数组写法。
  const bad = [];
  for (const app of apps) {
    if ('dataPaths' in app && !Array.isArray(app.dataPaths)) bad.push(`${app.id}(顶层)`);
    const appLevel = app?.maintenance?.dataPaths;
    if (appLevel !== undefined && !Array.isArray(appLevel)) bad.push(`${app.id}(maintenance)`);
    for (const pkg of Array.isArray(app.packages) ? app.packages : []) {
      const pkgPaths = pkg?.dataPaths;
      if (pkgPaths !== undefined && !Array.isArray(pkgPaths)) bad.push(`${app.id}/${pkg.id}(包级)`);
      const args = pkg?.install?.args;
      if (args !== undefined && !Array.isArray(args)) bad.push(`${app.id}/${pkg.id}(install.args)`);
      const platforms = pkg?.platforms;
      if (platforms !== undefined && !Array.isArray(platforms)) bad.push(`${app.id}/${pkg.id}(platforms)`);
    }
  }
  assert.deepEqual(bad, []);
});
