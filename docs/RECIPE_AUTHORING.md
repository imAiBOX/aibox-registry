# Recipe authoring guide

An AiBOX recipe is `apps/<id>/app.json`. It describes one desktop app well enough for the installer to download it, verify it, install it without admin rights, configure it, and clean up safely.

## Minimal structure

```json
{
  "id": "example-app",
  "name": "Example App",
  "category": "chat",
  "tagline": { "en": "Short description", "zh-CN": "简短说明" },
  "platforms": ["windows", "macos"],
  "packages": [
    {
      "id": "example-app-win-x64",
      "kind": "exe",
      "version": "1.2.3",
      "platforms": ["windows"],
      "arch": ["x64"],
      "sizeBytes": 12345678,
      "sha256": "<64 hex chars>",
      "install": {
        "type": "exe-silent",
        "args": ["/S"],
        "probe": { "cmd": ["~/.aibox/apps/example-app/Example.exe", "--version"], "expect": "\\d+\\.\\d+" }
      },
      "channels": [{ "url": "https://official.example/download/Example-1.2.3.exe" }]
    }
  ],
  "configTarget": "~/.config/example-app/config.json",
  "dataPaths": ["~/.config/example-app"],
  "residualPaths": ["~/.config/example-app"]
}
```

Field names follow `schemas/app.schema.json`; this snippet is illustrative. Validate before opening a PR:

```bash
node scripts/validate.mjs
node scripts/check-locales.mjs
npm test
```

## Safety rules

- **User-home paths only**: `configTarget`, `dataPaths`, `residualPaths` must be under `~/…`; no system paths, drive roots or `..` traversal.
- **Digest required**: every package that exposes a URL must have `sha256` and `sizeBytes`; all channels of a package share the same hash.
- **Probe required**: an install that cannot check its own version is not a finished install.
- **No secrets or private URLs**: only official/public download URLs.
- **Guides**: provide `guides/en.md` and `guides/zh-cn.md` at minimum; keep steps short, avoid asking users to disable antivirus or firewall.
- **Config templates**: document what file is written and include a backup/rollback path in `maintenance`.

## Schema evolution

If a new field is needed, update `schemas/app.schema.json` and the validator tests in the same PR, and explain backwards compatibility in the PR description.

## Catalog tiers and managed runtimes (V6)

Every **new or migrated** app declares a `catalog` object and every hard runtime dependency is a managed `runtime-archive` package instead of relying on the machine's Python/Node:

```json
{
  "catalog": {
    "kind": "app",
    "tier": "green",
    "requiresExternal": [],
    "firstRun": { "networkRequired": true, "downloadHint": "models download on first run", "credentials": "required" },
    "platforms": {
      "windows": { "tier": "green", "arch": ["x64"], "blockers": [] },
      "macos": { "tier": "green", "arch": ["arm64", "x64"], "blockers": [] }
    }
  },
  "packages": [
    {
      "id": "runtime-python-win-x64",
      "kind": "runtime",
      "version": "3.12.10",
      "platforms": ["windows"],
      "arch": "x64",
      "sha256": "<64 hex>",
      "sizeBytes": 45000000,
      "channels": [{ "type": "direct", "url": "https://official.example/python-3.12.10-win-x64.zip", "region": "global" }],
      "runtime": {
        "id": "python",
        "version": "3.12.10",
        "binDirs": ["", "Scripts"],
        "env": { "AIBOX_PYTHON": "python.exe" },
        "satisfies": { "python": ">=3.10,<3.13" }
      },
      "install": {
        "type": "runtime-archive",
        "args": [],
        "probe": { "cmd": "python --version", "expect": "Python \\d+\\.\\d+\\.\\d+" }
      }
    }
  ]
}
```

Rules enforced by `scripts/validate.mjs` (V6, see `scripts/lib/catalog-rules.mjs`):

- `tier: "green"` means AiBOX can install it without admin/UAC, external hosts, WSL2 or GPU/system drivers. Declaring any non-`none` `requiresExternal` forbids `green`; `ide-extension`/`plugin` must include `"vscode"` in `requiresExternal`.
- A `green` platform's route steps must not invoke a WSL installer or admin installers.
- `install.type: "runtime-archive"` is only valid on `kind: "runtime"` packages, requires a `runtime` spec, fixed `https` `.zip`/`.tar.gz` channels (no URL templates), empty `install.args`, and `runtime.version === package.version`.
- `runtime.binDirs` and `runtime.env` values are safe relative paths under the runtime root (no absolute paths, no `..`); env keys are uppercase identifiers. AiBOX injects them into child processes only — never the global PATH.
- An app with a `catalog` whose package declares `requires.python` or `requires.node` must route a managed runtime package for that platform/arch **before** the app package, and the runtime's concrete version must satisfy the declared constraint.
- **Backward compatibility**: apps without `catalog` stay valid during migration; newly added recipes must not omit it.
