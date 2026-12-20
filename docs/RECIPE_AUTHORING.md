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
