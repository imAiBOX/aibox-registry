// Should an upstream tag bump be treated as an installable upgrade?
//
// Upstreams sometimes publish a new tag with no desktop artifacts at all
// (metadata-only release, source tarball only, moved packaging to nightly).
// Reporting those as A-class upgrades would keep the probe red forever with
// nothing to bump — so for apps that distribute **this repo's release
// assets**, a bump is only "installable" when the new release carries at
// least one asset whose extension matches one of the registry package URLs
// (e.g. .exe / .dmg / .zip / .tar.gz).
//
// That gate must NOT apply to apps that don't consume the repo's release
// assets at all: source-archive distributions (aidog, sillytavern) and vendor
// endpoints (hermes) never appear in `release.assets`, so gating them
// suppressed every future release silently (probe logged "no installable
// assets — staying on" and filed nothing — the 2026-12 staleness hole).
// For those the tag bump is reported only when the registry's distribution
// actually tracks that tag (version field or a channel URL carries the tag's
// version token) — otherwise the GH tag is informational (continue tracks
// open-vsx, aider tracks PyPI) and a bump would corrupt unrelated versions.

/** Extension of a URL's file name (lowercased, includes the dot). '' if none. */
export function urlExt(url) {
  const dn = String(url || '').split('?')[0].split('#')[0].split('/').pop() || '';
  const i = dn.lastIndexOf('.');
  return i > 0 ? dn.slice(i).toLowerCase() : '';
}

/**
 * @param {Array<{name?: string}>} releaseAssets assets of the NEW upstream release
 * @param {string[]} packageUrls channels of the registry packages
 * @returns {boolean} true when at least one asset extension matches a package
 *                    URL extension (or there is nothing to compare — fail open,
 *                    so a weird layout still gets reported as a bump).
 */
export function hasInstallableAsset(releaseAssets, packageUrls) {
  const exts = [...new Set((packageUrls || []).map(urlExt).filter(Boolean))];
  if (exts.length === 0) return true; // no extension info — don't suppress
  if (releaseAssets == null) return true; // assets field missing (API shape change) — fail open
  const assets = Array.isArray(releaseAssets) ? releaseAssets : [];
  if (assets.length === 0) return false; // empty release — nothing to install
  return assets.some((a) => {
    const n = String(a?.name || '').toLowerCase();
    return exts.some((e) => n.endsWith(e));
  });
}

/** Extensions that look like a shipped installer/archive (uploadable artifact). */
const INSTALLER_EXTS = new Set([
  '.exe', '.msi', '.dmg', '.pkg', '.zip', '.7z', '.tar', '.gz', '.tgz',
  '.appimage', '.deb', '.rpm', '.apk', '.msix', '.appxbundle', '.iso', '.img', '.run',
]);

/**
 * True when the release ships real binaries/archives but none match the
 * registry's package extensions — i.e. upstream **changed packaging format**
 * (moneyprinterturbo: Portable `.7z` → Desktop `.zip`). That is a genuine
 * staleness needing a human, unlike a metadata-only release (json/checksum
 * assets only) which must stay suppressed.
 */
export function packagingChanged(releaseAssets, packageUrls) {
  const exts = [...new Set((packageUrls || []).map(urlExt).filter(Boolean))];
  if (exts.length === 0) return false;
  const assets = Array.isArray(releaseAssets) ? releaseAssets : [];
  const installerish = assets.filter((a) => {
    const n = String(a?.name || '').toLowerCase();
    return [...INSTALLER_EXTS].some((e) => n.endsWith(e));
  });
  if (installerish.length === 0) return false; // metadata-only release
  return !installerish.some((a) => {
    const n = String(a?.name || '').toLowerCase();
    return exts.some((e) => n.endsWith(e));
  });
}

/** `v0.5.92` / `0.5.92` / semver triple — the ways a tag can show up in data. */
function tagTokens(tag) {
  const t = String(tag || '');
  const out = new Set();
  if (t) {
    out.add(t);
    if (t.startsWith('v')) out.add(t.slice(1));
    const m = /(\d+)\.(\d+)\.(\d+)/.exec(t);
    if (m) out.add(`${m[1]}.${m[2]}.${m[3]}`);
  }
  return [...out].filter((s) => s.length >= 3);
}

/**
 * For apps that don't consume the repo's release assets: report the tag bump
 * only when the registry's own data carries the tag's version token — i.e.
 * the distribution genuinely tracks this tag. If neither the app version, any
 * package version, nor any channel URL mentions it, the GH tag is a separate
 * version stream (continue ↔ open-vsx, aider ↔ PyPI) and bumping would corrupt
 * the real versions.
 */
export function tracksTagToken(app, tag) {
  const toks = tagTokens(tag);
  if (toks.length === 0) return true; // unparseable tag — don't suppress
  const hay = [
    String(app?.version || ''),
    ...(app?.packages || []).map((p) => String(p?.version || '')),
    ...(app?.packages || []).flatMap((p) => (p?.channels || []).map((c) => String(c?.url || ''))),
  ].join('\n');
  return toks.some((t) => hay.includes(t));
}

/**
 * Should an upstream tag bump for `repo` be reported as an A-class drift?
 *
 * - App consumes `github.com/<repo>/releases/download/` → judge by the new
 *   release's assets: matching artifact → report; metadata-only → suppress
 *   (lobechat regression); installer assets in a different format → report
 *   (packaging changed — human must rewire, auto-bump fails loudly).
 * - App does NOT consume the repo's release assets (source archive, vendor
 *   endpoint, PyPI, open-vsx) → the asset list is irrelevant; report only
 *   when the registry's version/channels actually track this tag.
 *
 * @param {Array<{name?: string}>} releaseAssets assets of the NEW upstream release
 * @param {string[]} packageUrls every channel URL of the registry packages
 * @param {string} repo `owner/name` the drift is about
 * @param {{app?: object, tag?: string}} [ctx] app profile + drifting tag (non-consumer path)
 * @returns {boolean} true → report the version drift
 */
export function shouldReportVersionDrift(releaseAssets, packageUrls, repo, ctx = {}) {
  const mark = `github.com/${repo}/releases/download/`;
  const consumesReleaseAssets = (packageUrls || []).some((u) => String(u).includes(mark));
  if (consumesReleaseAssets) {
    if (hasInstallableAsset(releaseAssets, packageUrls)) return true;
    return packagingChanged(releaseAssets, packageUrls);
  }
  // Not a release-asset consumer — the asset list says nothing; fall back to
  // "does our distribution track this tag at all?".
  return tracksTagToken(ctx.app, ctx.tag);
}
