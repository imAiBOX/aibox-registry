// Guard: git-clone 型安装脚本必须改走「下载步缓存 tarball」（B2 回归套件）。
// 背景（mac 第三批实测）：github.com 直连 git clone 75s 超时、代理 git 协议
// early EOF / invalid index-pack；同一时段 codeload tarball 秒下，且下载步已按
// 内容寻址（<sha256>.gz）落盘并 sha 校验 —— install 脚本只需解包，不碰网络/git。
// 覆盖：fooocus、stable-diffusion-webui（audit 后仅此两包 install.args 含 git clone）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { expectedCacheName } from '../scripts/lib/cache-name.mjs';

const here = dirname(fileURLToPath(import.meta.url));

function app(name) {
  return JSON.parse(readFileSync(resolve(here, '..', 'apps', name, 'app.json'), 'utf8'));
}

for (const name of ['fooocus', 'stable-diffusion-webui']) {
  const a = app(name);
  const pkgs = a.packages.filter((p) => p.install?.type === 'script' && p.install.args.join(' ').includes('tar -xzf'));
  assert.equal(pkgs.length, 2, `${name} must ship separate Windows/macOS script packages`);

  for (const pkg of pkgs) {
    const script = pkg.install.args.join(' ');

    test(`${name}/${pkg.id}: install 脚本解包内容寻址缓存 tarball，不 git clone`, () => {
      const expected = expectedCacheName(pkg);
      assert.ok(expected, 'channels + sha256 必须能算出缓存名');
      assert.ok(
        script.includes(`cache/downloads/${expected}`) || script.includes(`cache\\downloads\\${expected}`),
        `脚本必须引用缓存名 ${expected}（下载步已 sha 校验）`,
      );
      assert.ok(!script.includes('git clone'), '不许 git clone（github 直连/代理 git 协议均不可靠）');
      assert.ok(script.includes('tar -xzf'), '解包缓存 tarball');
      assert.match(script, /--strip-components[= ]1/, '顶层目录 <repo>-<tag>/ 要剥掉');
    });

    test(`${name}/${pkg.id}: probe 不依赖 .git（tarball 树无 .git 也能出版本）`, () => {
      const { cmd, expect } = pkg.install.probe;
      assert.ok(!/\bgit\b/.test(cmd), `probe 不许调 git: ${cmd}`);
      assert.doesNotThrow(() => new RegExp(expect), 'expect 必须能编译');
      const current = String(pkg.version).replace(/\./g, '\\.');
      assert.ok(!expect.includes(current), `expect 不许钉死当前版本 ${pkg.version}`);
    });
  }
}

test('stable-diffusion-webui: upgrade probe 不依赖 .git 且 expect 可编译', () => {
  const a = app('stable-diffusion-webui');
  const upgrade = a.maintenance.upgrade.probe;
  assert.ok(!/\bgit\b/.test(upgrade.cmd), 'upgrade probe 不许调 git');
  assert.doesNotThrow(() => new RegExp(upgrade.expect));
});
