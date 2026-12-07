// Same bounds/policy as aibox-net::digest. Content mode hashes ALL gzip members.
import crypto from 'node:crypto';
import { crc32, inflateRawSync } from 'node:zlib';

// --------------------------------------------------------------------------
// Content-mode (source archive) size limits — two DIFFERENT limits on purpose.
//
// 1. INSTALLER_MAX_GZIP_BYTES — NOT a measurement limit, a *publishability*
//    limit: it mirrors `aibox-net::digest::MAX_GZIP_BYTES`
//    (aibox-app/crates/aibox-net/src/digest.rs) and the matching guard in the
//    download layer (download.rs: `digest_mode == Content && total > MAX_GZIP_BYTES`
//    → "gzip input limit exceeded"). A `hashMode: "content"` package whose
//    archive is bigger than this CANNOT be verified by a released client, so
//    the value must move in lockstep with the installer. Raise it there first;
//    only then should a registry package rely on a bigger archive.
//    2026-12-06: installer raised to 64 MiB (aibox-app v0.1.36 `1f8246d`,
//    `MAX_GZIP_BYTES`), so this constant mirrors 64 MiB from that release on.
//    Clients older than 0.1.36 still enforce 32 MiB → any package flipped to a
//    32–64 MiB content archive must wait until old clients are effectively gone.
// 2. CONTENT_MEASURE_MAX_BYTES — the CI/local measurement ceiling (default
//    64 MiB, override with AIBOX_CONTENT_MAX_BYTES). This one exists only for
//    runner memory/time: measuring streams the gzip through a bounded inflate,
//    so a runaway archive must not be able to exhaust the runner. It is
//    deliberately larger than the installer limit so the tooling can still
//    *diagnose* an oversized archive ("38 MiB, installer allows 32 MiB")
//    instead of failing with an unexplained download error.
//
// Both the bump flow (scripts/auto-bump.mjs) and the probe path
// (scripts/probe.mjs → probePackage → downloadFullPackage/packageDigest) read
// the SAME constants from here, so the two can never disagree.
export const INSTALLER_MAX_GZIP_BYTES = 64 * 1024 * 1024;
export const DEFAULT_CONTENT_MEASURE_MAX_BYTES = 128 * 1024 * 1024;
export const MAX_CONTENT_BYTES = 128 * 1024 * 1024;

/** Resolve the measurement ceiling (invalid values fall back to the default). */
export function resolveContentMeasureMaxBytes(raw = process.env.AIBOX_CONTENT_MAX_BYTES) {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : DEFAULT_CONTENT_MEASURE_MAX_BYTES;
}

/** Measurement ceiling (env-overridable). */
export const MAX_GZIP_BYTES = resolveContentMeasureMaxBytes();

/**
 * Publishability gate for a content-mode archive: refuse sizes the installer
 * cannot verify (see INSTALLER_MAX_GZIP_BYTES above). Returns the error string
 * or null, so callers can decide between "skip this package" and "throw".
 */
export function contentSizeProblem(bytes, { installerMax = INSTALLER_MAX_GZIP_BYTES } = {}) {
  if (!Number.isFinite(bytes) || bytes <= installerMax) return null;
  return `archive is ${bytes} bytes (${(bytes / 1024 / 1024).toFixed(1)} MiB), above the ` +
    `${(installerMax / 1024 / 1024).toFixed(0)} MiB installer content-digest limit ` +
    `(aibox-net::digest::MAX_GZIP_BYTES; the download layer rejects it as "gzip input limit exceeded") — ` +
    `Manual PR needed: raise that installer limit first, or keep the package in bytes mode`;
}
const MAX_GZIP_HEADER_FIELD_BYTES = 65_535; // flate2's maximum, excluding the terminating NUL

export function digestPolicy(pkg) {
  const mode = pkg.hashMode ?? 'bytes';
  if (!['bytes', 'content'].includes(mode)) throw new Error('unknown hashMode');
  const expected = mode === 'content' ? pkg.contentSha256 : pkg.sha256;
  if (!/^[a-f0-9]{64}$/.test(expected ?? '')) throw new Error(`missing/invalid ${mode === 'content' ? 'contentSha256' : 'sha256'}`);
  return { mode, expected };
}

// Node's gunzip accepts zero padding and can silently ignore data after it.
// Parse member boundaries explicitly to reject unauthenticated trailing bytes.
export function gzipContentDigest(buf, maxOutput = MAX_CONTENT_BYTES, maxInput = MAX_GZIP_BYTES) {
  if (buf.length > maxInput) throw new Error('gzip input limit exceeded');
  const hash = crypto.createHash('sha256');
  let pos = 0, total = 0, members = 0;
  const need = (n) => { if (pos + n > buf.length) throw new Error('truncated gzip'); };
  do {
    const start = pos;
    need(10);
    if (buf[pos] !== 31 || buf[pos + 1] !== 139 || buf[pos + 2] !== 8 || (buf[pos + 3] & 0xe0)) throw new Error('invalid gzip header/trailing data');
    const flags = buf[pos + 3];
    pos += 10;
    if (flags & 4) { need(2); const n = buf.readUInt16LE(pos); pos += 2; need(n); pos += n; }
    for (const flag of [8, 16]) { // FNAME and FCOMMENT have independent limits.
      if (!(flags & flag)) continue;
      const field = buf.subarray(pos, pos + MAX_GZIP_HEADER_FIELD_BYTES + 1);
      const end = field.indexOf(0);
      if (end === -1) {
        if (field.length > MAX_GZIP_HEADER_FIELD_BYTES) throw new Error('gzip header field too long');
        throw new Error('truncated gzip');
      }
      pos += end + 1;
    }
    if (flags & 2) {
      need(2);
      if ((crc32(buf.subarray(start, pos)) & 0xffff) !== buf.readUInt16LE(pos)) throw new Error('gzip header CRC mismatch');
      pos += 2;
    }
    // Bounded output allocation even for a hostile compression bomb.
    const { buffer, engine } = inflateRawSync(buf.subarray(pos), { info: true, maxOutputLength: Math.max(1, maxOutput - total + 1) });
    total += buffer.length;
    if (total > maxOutput) throw new Error('gzip expansion limit exceeded');
    pos += engine.bytesWritten;
    need(8);
    if (crc32(buffer) !== buf.readUInt32LE(pos) || (buffer.length >>> 0) !== buf.readUInt32LE(pos + 4)) throw new Error('gzip CRC/size mismatch');
    pos += 8;
    members++;
    hash.update(buffer);
  } while (pos < buf.length);
  if (!members) throw new Error('empty gzip');
  return hash.digest('hex');
}

export function packageDigest(buf, pkg) {
  const { mode, expected } = digestPolicy(pkg);
  const sha256 = mode === 'content' ? gzipContentDigest(buf) : crypto.createHash('sha256').update(buf).digest('hex');
  return { sha256, bytes: buf.length, matches: sha256 === expected, mode, expected };
}

// --------------------------------------------------------------------------
// Measurement budget for ONE channel attempt.
//
// 10 s was fine for a HEAD, but a full-archive GET (a content-mode source
// archive is ~36 MiB) through a CN accelerator routinely needs much longer than
// that. Aborting in the middle of the body then looked exactly like "this
// channel is dead" (issue #310: ghfast aborted at 10 s while direct + gh-proxy
// measured the same archive fine — the app was installable the whole time).
// So: a per-attempt deadline wide enough for a slow-but-working route, plus a
// small number of retries, so a single blip never condemns a channel.
export const DEFAULT_MEASURE_TIMEOUT_MS = 60_000;
export const DEFAULT_MEASURE_RETRIES = 2;

// Full-package GET only. The deadline covers headers and body.
//
// A missing Content-Length is LEGAL and must not fail the measurement: gateways
// stream archives with `Transfer-Encoding: chunked` (no length at all), and
// some answer with a short/rounded length. We therefore read the body to EOF
// and decide on what actually arrived — the digest is the authority, with a
// size sanity check on top (see transportSizeProblem). Only a length that is
// *present and contradictory* (short read / over-long body) is an error.
export async function downloadFullPackage(url, { timeoutMs = 10_000, maxInput = MAX_GZIP_BYTES, userAgent, onTransport } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const headers = { 'Accept-Encoding': 'identity' };
  if (userAgent) headers['User-Agent'] = userAgent;
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers, redirect: 'follow' });
    if (res.status !== 200) throw Object.assign(new Error(`GET ${res.status}`), { status: res.status });
    if (res.headers.has('content-range')) throw new Error('unexpected Content-Range on full-package GET');
    if (res.headers.get('content-encoding') && res.headers.get('content-encoding') !== 'identity') throw new Error('unexpected transport content-encoding');
    const rawLength = res.headers.get('content-length');
    const length = rawLength === null ? null : Number(rawLength);
    if (length !== null && (!Number.isSafeInteger(length) || length < 0 || length > maxInput)) throw new Error('invalid/excessive transport length');
    // Chunked / length-less transport: read to EOF, hash what arrived.
    if (onTransport) onTransport({ contentLength: length, chunked: length === null });
    const chunks = [];
    let bytes = 0;
    for await (const chunk of res.body) {
      bytes += chunk.length;
      if (bytes > maxInput) throw new Error('download input limit exceeded');
      chunks.push(chunk);
    }
    if (length !== null && length !== bytes) throw new Error('transport length mismatch');
    return Buffer.concat(chunks, bytes);
  } finally {
    ctrl.abort();
    clearTimeout(timer);
  }
}

export async function probePackage(url, pkg, options = {}) {
  digestPolicy(pkg);
  const transport = { contentLength: null, chunked: false };
  const buf = await downloadFullPackage(url, {
    ...options,
    onTransport: (t) => Object.assign(transport, t),
  });
  return { ...packageDigest(buf, pkg), ...transport };
}

/**
 * Is a measured byte count "obviously not" the recorded sizeBytes?
 * Returns null when acceptable, else an explanation. A chunked transport has no
 * Content-Length to compare against, so this is the only cheap completeness
 * guard left — hence a tolerance (1%, at least 4 KiB) instead of an exact
 * compare: re-gzipped/re-framed transports may differ by a few bytes without
 * meaning anything, while a truncated or padded body is off by far more.
 */
export function transportSizeProblem(bytes, sizeBytes, { toleranceRatio = 0.01, minToleranceBytes = 4096 } = {}) {
  if (!Number.isSafeInteger(bytes) || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) return null;
  const delta = Math.abs(bytes - sizeBytes);
  const allowed = Math.max(minToleranceBytes, Math.ceil(sizeBytes * toleranceRatio));
  if (delta <= allowed) return null;
  return `measured ${bytes} bytes vs recorded sizeBytes ${sizeBytes} (off by ${delta} > tolerance ${allowed})`;
}

/**
 * Measure one channel with its OWN deadline and a bounded number of retries.
 * The probe's HEAD budget (10 s / gateway 30 s) is not a download budget; this
 * is the call the channel check uses so one slow response cannot be reported as
 * "channel dead" (and, transitively, cannot file a drift issue on its own).
 */
export async function measurePackage(url, pkg, {
  timeoutMs = DEFAULT_MEASURE_TIMEOUT_MS,
  retries = DEFAULT_MEASURE_RETRIES,
  retryDelayMs = 1000,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  ...options
} = {}) {
  digestPolicy(pkg);
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const measured = await probePackage(url, pkg, { ...options, timeoutMs });
      return {
        ...measured,
        attempts: attempt + 1,
        sizeProblem: transportSizeProblem(measured.bytes, pkg.sizeBytes),
      };
    } catch (e) {
      lastErr = e;
      if (attempt === retries) break;
      if (retryDelayMs > 0) await sleep(retryDelayMs * (attempt + 1));
    }
  }
  throw lastErr;
}
