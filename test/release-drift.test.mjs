// Regression: LobeHub v2.3.4 shipped a metadata-only release (one 301-byte
// json) while desktop packaging moved to nightly prereleases — the probe must
// NOT report an installable upgrade in that case, or the run stays red with
// nothing to bump.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasInstallableAsset, urlExt } from '../scripts/lib/release-drift.mjs';

const PKG_URLS = [
  'https://github.com/lobehub/lobehub/releases/download/v2.3.3/LobeHub-2.3.3-setup.exe',
  'https://github.com/lobehub/lobehub/releases/download/v2.3.3/LobeHub-2.3.3-arm64.dmg',
];

test('urlExt handles query/hash and missing extension', () => {
  assert.equal(urlExt('https://x/y/App.exe?x=1'), '.exe');
  assert.equal(urlExt('https://x/y/archive.tar.gz'), '.gz');
  assert.equal(urlExt('https://x/y/llamafile-0.10.6'), '.6');
  assert.equal(urlExt('https://x/y/noext'), '');
});

test('metadata-only release is NOT an installable upgrade', () => {
  assert.equal(hasInstallableAsset([{ name: 'desktop-sources.v1.json' }], PKG_URLS), false);
});

test('empty release is NOT an installable upgrade', () => {
  assert.equal(hasInstallableAsset([], PKG_URLS), false);
});

test('release with matching exe/dmg IS an installable upgrade', () => {
  assert.equal(hasInstallableAsset([{ name: 'LobeHub-2.3.4-setup.exe' }], PKG_URLS), true);
  assert.equal(hasInstallableAsset([{ name: 'notes.txt' }, { name: 'LobeHub-2.3.4-arm64.dmg' }], PKG_URLS), true);
});

test('unrelated artifacts (source tarball only) are NOT installable', () => {
  assert.equal(hasInstallableAsset([{ name: 'source.zip' }], ['https://x/y/Setup.exe']), false);
});

test('fails open when package urls carry no extension info', () => {
  assert.equal(hasInstallableAsset([{ name: 'anything.bin' }], ['https://x/y/noext']), true);
});

test('fails open when release assets are missing entirely (API shape change)', () => {
  assert.equal(hasInstallableAsset(undefined, PKG_URLS), true);
});

// ---------------------------------------------------------------- coverage fix (2026-12-03)
// Root cause: the release-asset gate was applied to EVERY app, but apps that
// never consume `github.com/<repo>/releases/download/` (source archives,
// vendor endpoints) have empty `release.assets` forever → every future
// upstream release was silently suppressed ("staying on") with no drift, no
// issue, no PR — the aidog/hermes/sillytavern staleness hole.

import { shouldReportVersionDrift, packagingChanged, tracksTagToken } from '../scripts/lib/release-drift.mjs';

const AIDOG_URLS = [
  'https://github.com/AiDog-im/AiDog/archive/7f1864f4da5689484f8ea647e74b4b508ebe7984.tar.gz',
  'https://gh-proxy.com/https://github.com/AiDog-im/AiDog/archive/7f1864f4da5689484f8ea647e74b4b508ebe7984.tar.gz',
];
const aidogApp = { version: '0.5.92', packages: [{ version: '0.5.92', channels: AIDOG_URLS.map((u) => ({ url: u })) }] };

test('source-archive app with empty release assets MUST report the tag bump (aidog regression)', () => {
  // pre-fix: hasInstallableAsset([], …) → false → suppressed forever
  assert.equal(shouldReportVersionDrift([], AIDOG_URLS, 'AiDog-im/AiDog', { app: aidogApp, tag: 'v0.5.92' }), true);
});

test('vendor-endpoint app with empty release assets MUST report (hermes regression)', () => {
  const urls = ['https://hermes-agent.nousresearch.com/install.sh'];
  const app = { version: '0.23.6', packages: [{ version: '0.23.6', channels: urls.map((u) => ({ url: u })) }] };
  assert.equal(shouldReportVersionDrift([], urls, 'NousResearch/hermes-agent', { app, tag: 'v0.23.6' }), true);
});

test('release-asset consumer + metadata-only release stays suppressed (lobechat regression)', () => {
  assert.equal(shouldReportVersionDrift([{ name: 'desktop-sources.v1.json' }], PKG_URLS, 'lobehub/lobehub'), false);
});

test('release-asset consumer + empty release stays suppressed', () => {
  assert.equal(shouldReportVersionDrift([], PKG_URLS, 'lobehub/lobehub'), false);
});

test('packaging format change IS reported (moneyprinterturbo .7z → .zip)', () => {
  const urls = ['https://github.com/harry0703/MoneyPrinterTurbo/releases/download/v1.3.10/MoneyPrinterTurbo-Portable-Windows-1.3.10.7z'];
  const assets = [
    { name: 'MoneyPrinterTurbo-Desktop-macos-arm64.zip' },
    { name: 'MoneyPrinterTurbo-Desktop-ubuntu-x64.zip' },
    { name: 'MoneyPrinterTurbo-Desktop-windows-x64.zip' },
  ];
  assert.equal(packagingChanged(assets, urls), true);
  assert.equal(shouldReportVersionDrift(assets, urls, 'harry0703/MoneyPrinterTurbo'), true);
  // metadata-only is NOT a packaging change
  assert.equal(packagingChanged([{ name: 'checksums.txt' }], urls), false);
});

test('matching release asset reports normally', () => {
  assert.equal(shouldReportVersionDrift([{ name: 'LobeHub-2.3.4-setup.exe' }], PKG_URLS, 'lobehub/lobehub'), true);
});

test('non-consumer whose data does NOT track the GH tag stream stays suppressed (continue ↔ open-vsx)', () => {
  const urls = ['https://open-vsx.org/api/Continue/continue/win32-x64/2.1.0/file/Continue.continue-2.1.0@win32-x64.vsix'];
  const app = { version: '2.1.0', packages: [{ version: '2.1.0', channels: urls.map((u) => ({ url: u })) }] };
  // old tag v2.0.0-vscode shares no token with version 2.1.0 / the vsix URL
  assert.equal(shouldReportVersionDrift([], urls, 'continuedev/continue', { app, tag: 'v2.0.0-vscode' }), false);
});

test('non-consumer tracking the tag reports (sillytavern archive carries the tag)', () => {
  const urls = ['https://github.com/SillyTavern/SillyTavern/archive/refs/tags/1.19.0.tar.gz'];
  const app = { version: '1.19.0', packages: [{ version: '1.19.0', channels: urls.map((u) => ({ url: u })) }] };
  assert.equal(shouldReportVersionDrift([], urls, 'SillyTavern/SillyTavern', { app, tag: '1.19.0' }), true);
});

test('tracksTagToken matches version field, package versions and URLs', () => {
  assert.equal(tracksTagToken({ version: '0.5.92' }, 'v0.5.92'), true);
  assert.equal(tracksTagToken({ version: '1.2.3', packages: [{ version: '9.9.9' }] }, '9.9.9'), true);
  assert.equal(tracksTagToken({ version: '1.2.3', packages: [{ channels: [{ url: 'https://x/v4.5.6/y.tar.gz' }] }] }, 'v4.5.6'), true);
  assert.equal(tracksTagToken({ version: '1.2.3' }, 'v7.8.9'), false);
  assert.equal(tracksTagToken({ version: '1.2.3' }, ''), true); // unparseable → don't suppress
});
