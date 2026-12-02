// Guard: sillytavern 安装脚本必须「用缓存 tarball + 不启服务」。
// 回归套件（2026-12-02 mac 第三批问题7）：
//   a) `git clone` 直连 github 在本网络 75s 超时必挂，而下载步已有同源 tarball（内容寻址）；
//   b) 尾部 `./start.sh` 是服务器启动器，永不退出 → AiBOX 15 分钟超时假失败；
//   c) probe expect 写死 `1\.19\.0` → auto-bump 只改 sha 不改 expect，下次 bump 必失谐。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const app = JSON.parse(
  readFileSync(resolve(here, '..', 'apps', 'sillytavern', 'app.json'), 'utf8'),
);
const pkg = app.packages.find((p) => p.id === 'sillytavern-src');
const script = pkg.install.args.join(' ');

test('脚本用内容寻址缓存 tarball（<sha>.gz），不 git clone', () => {
  const expected = `${pkg.sha256}.gz`;
  assert.ok(
    script.includes(expected),
    `脚本必须引用缓存名 ${expected}（下载步已 sha 校验）`,
  );
  assert.ok(!script.includes('git clone'), '不许 git clone（github 直连超时）');
  assert.ok(script.includes('tar -xzf'), '解包缓存 tarball');
  assert.ok(script.includes('--strip-components=1'), '顶层目录 SillyTavern-<tag>/ 要剥掉');
});

test('脚本不启服务（start.sh / server.js 一律不出现）', () => {
  assert.ok(!script.includes('start.sh'), 'start.sh 永不退出 → 15 分钟超时假失败');
  assert.ok(!script.includes('server.js'), '不许顺手起服务');
  assert.ok(script.includes('npm install'), '依赖安装留在脚本里（退出即结束）');
});

test('probe expect 改通配版本（auto-bump 不更新 expect，写死必失谐）', () => {
  const { cmd, expect } = pkg.install.probe;
  assert.equal(cmd, 'bash -lc "cat $HOME/SillyTavern/package.json"');
  assert.ok(!expect.includes('1\\.19\\.0'), 'expect 里不许写死当前版本');
  assert.doesNotThrow(() => new RegExp(expect));
  const sample = JSON.stringify({ name: 'SillyTavern', version: '2.4.1' }, null, 2);
  assert.equal(new RegExp(expect).test(sample), true, '通配必须能命中别的版本');
});

test('声明 requires.node（npm install 需要主机 Node；schema 认单段版本）', () => {
  assert.deepEqual(pkg.requires, { node: '>=18,<25' });
  const schema = JSON.parse(
    readFileSync(resolve(here, '..', 'schemas', 'app.schema.json'), 'utf8'),
  );
  const pattern = new RegExp(schema.definitions.package.properties.requires.properties.node.pattern);
  assert.equal(pattern.test('>=18,<25'), true);
  assert.equal(pattern.test('>=18'), true, '单段版本必须合法（app 侧 versionSatisfies 已能判）');
});
