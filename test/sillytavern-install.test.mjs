// Guard: sillytavern 安装脚本必须「用缓存 tarball + 不启服务」。
// 回归套件（2026-12-02 mac 第三批问题7）：
//   a) `git clone` 直连 github 在本网络 75s 超时必挂，而下载步已有同源 tarball（内容寻址）；
//   b) 尾部 `./start.sh` 是服务器启动器，永不退出 → AiBOX 15 分钟超时假失败；
//   c) probe expect 写死 `1\.19\.0` → auto-bump 只改 sha 不改 expect，下次 bump 必失谐。
// 2026-12-05 拆双包：单包 bash -lc + $HOME 在 Windows 解析到 WSL HOME=/root 必挂（真机实锤），
//   → sillytavern-mac（bash 链，原样）/ sillytavern-win（PowerShell 链）两个包，守卫覆盖两边。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const app = JSON.parse(
  readFileSync(resolve(here, '..', 'apps', 'sillytavern', 'app.json'), 'utf8'),
);
const mac = app.packages.find((p) => p.id === 'sillytavern-mac');
const win = app.packages.find((p) => p.id === 'sillytavern-win');

test('双包按平台拆分（mac=bash 原样链，win=PowerShell 链；旧 sillytavern-src 不复存在）', () => {
  assert.ok(mac, '必须有 sillytavern-mac 包');
  assert.ok(win, '必须有 sillytavern-win 包');
  assert.deepEqual(mac.platforms, ['macos']);
  assert.deepEqual(win.platforms, ['windows']);
  assert.ok(!app.packages.some((p) => p.id === 'sillytavern-src'), '旧单包 id 必须移除');
  // routes/routePlans 的 steps 引用必须是真实包 id（validate 也会查，这里锁拆分不回退）
  for (const plan of Object.values(app.routePlans)) {
    for (const step of plan.steps) {
      assert.ok(app.packages.some((p) => p.id === step), `steps 引用未知包 ${step}`);
    }
  }
});

for (const pkg of [mac, win]) {
  const script = pkg.install.args.join(' ');

  test(`[${pkg.id}] 脚本用内容寻址缓存 tarball（<sha>.gz），不 git clone`, () => {
    // Cache name follows the digest mode: content mode addresses by contentSha256
    // (matches aibox-app plan.ts cacheFileName + scripts/lib/cache-name.mjs).
    const digest = pkg.hashMode === 'content' ? pkg.contentSha256 : pkg.sha256;
    const expected = `${digest}.gz`;
    assert.ok(
      script.includes(expected),
      `脚本必须引用缓存名 ${expected}（下载步已 sha 校验）`,
    );
    assert.ok(!script.includes('git clone'), '不许 git clone（github 直连超时）');
    assert.ok(script.includes('tar -xzf'), '解包缓存 tarball');
    assert.match(script, /--strip-components[= ]1/, '顶层目录 SillyTavern-<tag>/ 要剥掉');
  });

  test(`[${pkg.id}] 脚本不启服务（start.sh / server.js 一律不出现）`, () => {
    assert.ok(!script.includes('start.sh'), 'start.sh 永不退出 → 15 分钟超时假失败');
    assert.ok(!script.includes('server.js'), '不许顺手起服务');
    // Managed Node runtime: install runs through AIBOX_NPM (absolute path) instead of a bare npm.
    assert.match(script, /(?:\$env:)?AIBOX_NPM["']?\s+install|npm install/, '依赖安装留在脚本里（退出即结束）');
  });

  test(`[${pkg.id}] probe expect 通配版本（auto-bump 不更新 expect，写死必失谐）`, () => {
    const { cmd, expect } = pkg.install.probe;
    assert.ok(cmd.length > 0, 'probe cmd 必填');
    assert.ok(!expect.includes('1\\.19\\.0'), 'expect 里不许写死当前版本');
    assert.doesNotThrow(() => new RegExp(expect));
    const sample = JSON.stringify({ name: 'SillyTavern', version: '2.4.1' }, null, 2);
    assert.equal(new RegExp(expect).test(sample), true, '通配必须能命中别的版本');
  });

  test(`[${pkg.id}] 声明 requires.node（npm install 需要主机 Node；schema 认单段版本）`, () => {
    assert.deepEqual(pkg.requires, { node: '>=18,<25' });
    const schema = JSON.parse(
      readFileSync(resolve(here, '..', 'schemas', 'app.schema.json'), 'utf8'),
    );
    const pattern = new RegExp(schema.definitions.package.properties.requires.properties.node.pattern);
    assert.equal(pattern.test('>=18,<25'), true);
    assert.equal(pattern.test('>=18'), true, '单段版本必须合法（app 侧 versionSatisfies 已能判）');
  });
}

// 两包 probe 形态锁（2026-12-05 实测：外层双引号 + \" 经 cmd /C 引号链必解析错，
// 单引号路径 + 无外层引号形态才能在 aibox probe 链（cmd /C）下求值）
test('probe 形态：mac=bash cat 原样；win=PowerShell 无管道嵌套 ConvertFrom-Json', () => {
  assert.equal(mac.install.probe.cmd, 'bash -lc "cat $HOME/SillyTavern/package.json"');
  assert.equal(
    win.install.probe.cmd,
    "powershell -NoProfile -Command (ConvertFrom-Json (Get-Content -Raw '%USERPROFILE%\\SillyTavern\\package.json')).version",
  );
  assert.equal(mac.install.type, 'script');
  assert.equal(win.install.type, 'script');
  assert.equal(win.install.args[0], 'powershell');
});
