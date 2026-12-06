// Size ceilings for NON-archive packages (GitHub release assets, vendor CDNs,
// npm tarballs) — the ones measured by a full download or by the GitHub API
// asset digest.
//
// Why a ceiling at all: an archive package is always downloaded and re-hashed
// on the runner (bounded by ARCHIVE_MAX_BYTES in scripts/auto-bump.mjs), but a
// release asset can be "measured" from the GitHub API `digest` field without
// touching a byte. That is what makes multi-GB portable builds (comfyui-win is
// a 2 GB 7z) possible in the registry — and it is also what would let an
// upstream silently publish a 40 GB asset that no CI runner can ever handle.
//
// Policy: above the ceiling auto-bump does NOT create a PR. The drift keeps its
// recorded tag, the run files the reason (with the measured size) and a human
// opens the PR — the artifact is big enough that a size/route change deserves a
// look. The limit is deliberately generous (1.5 GiB) so today's real packages
// stay automatic; it exists to catch the exception, not to slow the queue.
//
// Single source of truth: auto-bump measures with it, tests pin its boundary,
// and AIBOX_MAX_ASSET_BYTES can raise it for a one-off manual run.
export const DEFAULT_MAX_ASSET_BYTES = 1536 * 1024 * 1024; // 1.5 GiB

/** Resolve the ceiling (invalid values fall back to the default). */
export function resolveMaxAssetBytes(raw = process.env.AIBOX_MAX_ASSET_BYTES) {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : DEFAULT_MAX_ASSET_BYTES;
}

/** Ceiling in bytes (env-overridable). */
export const MAX_ASSET_BYTES = resolveMaxAssetBytes();

/** `1.96 GiB` / `812.4 MiB` — human-readable size for issue/PR text. */
export function humanBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return String(bytes);
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${i === 0 ? v : v.toFixed(2)} ${units[i]}`;
}

/**
 * Error text for an over-ceiling non-archive artifact (returns null when the
 * size is fine). Carries everything a human needs to act: which package, how
 * big, which ceiling, and the explicit "Manual PR needed" marker the drift
 * issue flow looks for.
 */
export function assetSizeProblem(label, bytes, { max = MAX_ASSET_BYTES } = {}) {
  if (!Number.isFinite(bytes) || bytes <= max) return null;
  return `${label}: asset is ${bytes} bytes (${humanBytes(bytes)}), above the ` +
    `${humanBytes(max)} auto-bump ceiling for non-archive assets — Manual PR needed: ` +
    `bump apps/<id>/app.json by hand (a size change this large deserves a human look, ` +
    `and CI must never pull it)`;
}
