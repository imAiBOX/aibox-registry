// V6 rules: catalog tiers + managed runtimes (schemas/app.schema.json).
//
// The schema can only express shapes (optional fields, enum members). The
// invariants that make the catalog honest live here so validate.mjs and the
// unit tests share one implementation:
//
//   V6.1  runtime-archive packages are always kind=runtime and carry a runtime
//         spec. Legacy kind=runtime dependency packages (pre-Runtime-Manager
//         npm/script installs, e.g. openclaw's old node step) stay valid until
//         they are migrated; once a package has a runtime spec it must be a
//         runtime-archive.
//   V6.2  runtime-archive sources are .zip / .tar.gz on https, no templated URLs,
//         no install args (no post-install hook in v1).
//   V6.3  runtime.version === package.version; binDirs/env are safe relative
//         paths (no absolute paths, no `..`, env keys are identifiers).
//   V6.4  a green tier cannot declare an external blocker, and a green platform
//         may not contain a WSL installer route step.
//   V6.5  ide-extension/plugin apps must declare their host (vscode).
//   V6.6  an app with a catalog whose package declares requires.python/node must
//         route a matching managed runtime package before that app package
//         (matching platform, compatible arch, concrete runtime version within
//         the requires constraint).
//
// Apps without `catalog` are legacy recipes and stay valid (backward compatible)
// — but runtime packages themselves are always checked.

const GREEN_BLOCKERS = ['vscode', 'admin', 'gpu', 'cuda', 'wsl2', 'xcode-clt', 'docker', 'login-account'];

const CONSTRAINT_RE = /^(>=|<=|>|<|=)\d+(\.\d+){0,2}(\s*,\s*(>=|<=|>|<|=)\d+(\.\d+){0,2})*$/;

const safeRelative = (p) =>
  typeof p === 'string' &&
  !p.startsWith('/') &&
  !p.startsWith('\\') &&
  !/^[A-Za-z]:/.test(p) &&
  !p.includes('..') &&
  !/[\r\n\0]/.test(p);

const splitVersion = (v) => {
  const s = String(v ?? '').trim().replace(/^v/i, '');
  if (!/^\d+(\.\d+)*$/.test(s)) return null;
  return s.split('.').map(Number);
};

const cmpVersion = (a, b) => {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
};

/** Same comparison as state/plan.ts::versionSatisfies (concrete version vs constraint). */
export function versionSatisfies(version, requirement) {
  const have = splitVersion(version);
  if (!have || typeof requirement !== 'string') return false;
  for (const clause of requirement.split(',')) {
    const m = clause.trim().match(/^(>=|<=|>|<|=)\s*(\d+(?:\.\d+)*)$/);
    if (!m) continue;
    const want = splitVersion(m[2]);
    if (!want) continue;
    const c = cmpVersion(have, want);
    const ok = m[1] === '>=' ? c >= 0 : m[1] === '>' ? c > 0 : m[1] === '<=' ? c <= 0 : m[1] === '<' ? c < 0 : c === 0;
    if (!ok) return false;
  }
  return true;
}

const archCompatible = (pkgArch, runtimeArch) => {
  const a = String(pkgArch ?? 'any').toLowerCase();
  const b = String(runtimeArch ?? 'any').toLowerCase();
  if (a === 'any' || a === 'universal' || b === 'any' || b === 'universal') return true;
  return a === b;
};

const isRuntimeArchiveUrl = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && /\.(zip|tar\.gz)$/i.test(u.pathname);
  } catch {
    return false;
  }
};

const isWslStep = (pkg) => {
  const args = Array.isArray(pkg?.install?.args) ? pkg.install.args : [];
  return args.some((a) => typeof a === 'string' && /(^|[\\/\s"'])wsl(\.exe)?(["']|\s|$)/i.test(a));
};

/**
 * Validate V6 rules for one app document.
 * @param {any} app parsed app.json
 * @param {string} label display label used in error messages
 * @param {(msg: string) => void} fail error sink
 */
export function checkCatalogAndRuntime(app, label, fail) {
  const packages = Array.isArray(app?.packages) ? app.packages : [];
  const byId = new Map(packages.map((p) => [p.id, p]));

  // ── per-package runtime invariants ──────────────────────────────────────
  for (const pkg of packages) {
    const isRuntimeKind = pkg?.kind === 'runtime';
    const isArchive = pkg?.install?.type === 'runtime-archive';
    const where = `${label}: package "${pkg?.id}"`;

    if (isArchive && !isRuntimeKind) {
      fail(`${where}: install.type=runtime-archive requires kind=runtime (V6.1)`);
    }
    if (isRuntimeKind && !isArchive && pkg.runtime !== undefined) {
      fail(`${where}: kind=runtime with a runtime spec must use install.type=runtime-archive (V6.1)`);
    }
    if (!isArchive && !(isRuntimeKind && pkg.runtime !== undefined)) continue;

    const rt = pkg.runtime;
    if (!rt || typeof rt !== 'object') {
      fail(`${where}: runtime-archive package is missing the runtime spec (V6.1)`);
      continue;
    }
    if (rt.version !== pkg.version) {
      fail(`${where}: runtime.version "${rt.version}" must equal package version "${pkg.version}" (V6.3)`);
    }
    const args = Array.isArray(pkg.install?.args) ? pkg.install.args : [];
    if (args.length > 0) {
      fail(`${where}: runtime-archive install.args must be empty (no post-install hook in v1) (V6.2)`);
    }
    if (!Array.isArray(rt.binDirs) || rt.binDirs.length === 0) {
      fail(`${where}: runtime.binDirs must list at least one directory (V6.3)`);
    } else {
      for (const d of rt.binDirs) {
        if (typeof d !== 'string' || (d !== '' && d !== '.' && !safeRelative(d))) {
          fail(`${where}: runtime.binDirs entry ${JSON.stringify(d)} is not a safe relative path (V6.3)`);
        }
      }
    }
    if (rt.env && typeof rt.env === 'object') {
      for (const [k, v] of Object.entries(rt.env)) {
        if (!/^[A-Z][A-Z0-9_]*$/.test(k)) {
          fail(`${where}: runtime.env key ${JSON.stringify(k)} must be an uppercase identifier (V6.3)`);
        }
        if (typeof v !== 'string' || !safeRelative(v)) {
          fail(`${where}: runtime.env.${k} must be a safe relative path (V6.3)`);
        }
      }
    }
    if (rt.satisfies && typeof rt.satisfies === 'object') {
      for (const [k, v] of Object.entries(rt.satisfies)) {
        if (k !== 'python' && k !== 'node') {
          fail(`${where}: runtime.satisfies only supports python/node (got "${k}") (V6.3)`);
        }
        if (typeof v !== 'string' || !CONSTRAINT_RE.test(v)) {
          fail(`${where}: runtime.satisfies.${k} "${v}" is not a version constraint (V6.3)`);
        }
      }
    }
    for (const ch of pkg.channels || []) {
      if (typeof ch?.url !== 'string' || !isRuntimeArchiveUrl(ch.url)) {
        fail(`${where}: runtime-archive channel "${ch?.url}" must be an https .zip or .tar.gz URL (V6.2)`);
      }
      if (/[{}<>]|\$\{/.test(String(ch?.url))) {
        fail(`${where}: runtime-archive channel URL must be fixed (no template placeholders) (V6.2)`);
      }
    }
  }

  // ── catalog rules ───────────────────────────────────────────────────────
  const catalog = app?.catalog;
  if (!catalog || typeof catalog !== 'object') return;

  const kind = catalog.kind;
  const external = Array.isArray(catalog.requiresExternal) ? catalog.requiresExternal : [];
  if (kind === 'ide-extension' || kind === 'plugin') {
    if (!external.includes('vscode')) {
      fail(`${label}: catalog.requiresExternal must include "vscode" for kind=${kind} (V6.5)`);
    }
  }
  const blockers = external.filter((e) => GREEN_BLOCKERS.includes(e));
  const greenDeclared = catalog.tier === 'green';
  const platforms = catalog.platforms && typeof catalog.platforms === 'object' ? catalog.platforms : {};
  if (greenDeclared && blockers.length > 0) {
    fail(`${label}: catalog.tier=green cannot declare external blocker(s) ${blockers.join(', ')} (V6.4)`);
  }
  for (const [platform, info] of Object.entries(platforms)) {
    if (!info || typeof info !== 'object') continue;
    const platExternal = Array.isArray(info.requiresExternal) ? info.requiresExternal : external;
    const platBlockers = platExternal.filter((e) => GREEN_BLOCKERS.includes(e));
    if (info.tier === 'green' && platBlockers.length > 0) {
      fail(`${label}: catalog.platforms.${platform}.tier=green cannot declare external blocker(s) ${platBlockers.join(', ')} (V6.4)`);
    }
  }

  // Platform-filtered plan checks.
  const platformsInPlans = new Set(['windows', 'macos']);
  for (const [platform] of Object.entries(platforms)) platformsInPlans.add(platform);
  for (const platform of platformsInPlans) {
    const tier = platforms?.[platform]?.tier ?? catalog.tier;
    const archList = Array.isArray(platforms?.[platform]?.arch) ? platforms[platform].arch : ['x64', 'arm64'];
    const routes = app.routes?.[platform] ?? app.routes?.global ?? [];
    const routeNames = Array.isArray(routes) && routes.length ? routes : Object.keys(app.routePlans || {});

    // V6.4 green platform must not contain a WSL installer step anywhere in its routes.
    if (tier === 'green') {
      for (const rn of routeNames) {
        const steps = app.routePlans?.[rn]?.steps || [];
        for (const stepId of steps) {
          const pkg = byId.get(stepId);
          if (!pkg || !(pkg.platforms || []).includes(platform)) continue;
          if (isWslStep(pkg)) {
            fail(`${label}: green platform ${platform} route "${rn}" step "${stepId}" uses a WSL installer (V6.4)`);
          }
        }
        for (const stepId of steps) {
          const pkg = byId.get(stepId);
          if (pkg && external.includes('admin') && /perMachine|Program Files|msiexec.*ALLUSERS/i.test((pkg.install?.args || []).join(' '))) {
            fail(`${label}: green platform ${platform} route "${rn}" step "${stepId}" looks admin-only (V6.4)`);
          }
        }
      }
    }

    // V6.6 requires.python/node must be satisfied by a routed managed runtime.
    for (const rn of routeNames) {
      const steps = app.routePlans?.[rn]?.steps || [];
      const resolvedSteps = steps.map((id) => {
        const pkg = byId.get(id);
        if (!pkg) return null;
        if (archList.includes('arm64') && !archList.includes('x64') && id.endsWith('-x64')) {
          const alt = byId.get(`${id.slice(0, -4)}-arm64`);
          if (alt) return { id: alt.id, pkg: alt, index: steps.indexOf(id) };
        }
        return { id, pkg, index: steps.indexOf(id) };
      }).filter(Boolean);

      for (const appStep of resolvedSteps) {
        const pkg = appStep.pkg;
        if (pkg.kind !== 'app' || !(pkg.platforms || []).includes(platform)) continue;
        for (const tool of ['python', 'node']) {
          const req = pkg.requires?.[tool];
          if (!req) continue;
          const wantedArch = pkg.arch ?? 'any';
          const ok = resolvedSteps.some((cand) => {
            if (cand.index >= appStep.index) return false;
            const rp = cand.pkg;
            if (rp.kind !== 'runtime' || !(rp.platforms || []).includes(platform)) return false;
            if (!archCompatible(wantedArch, rp.arch)) return false;
            if (rp.runtime?.id !== tool) return false;
            // runtime package carries its concrete tool version (runtime.version === pkg.version).
            const v = tool === 'python' || tool === 'node' ? rp.version : null;
            if (!v || !versionSatisfies(v, req)) return false;
            return true;
          });
          if (!ok) {
            fail(`${label}: package "${pkg.id}" requires ${tool} "${req}" on ${platform} but route "${rn}" has no compatible managed runtime step before it (V6.6)`);
          }
        }
      }
    }
  }
}
