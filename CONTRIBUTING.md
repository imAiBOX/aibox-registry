# Contributing to aibox-registry

Thanks for helping keep the AiBOX app catalog accurate. This repository is data-only; changes are made through pull requests and validated in CI.

## Ways to contribute

1. **Fix an existing recipe** — an outdated version, download URL, SHA-256, config path, guide step or typo.
2. **Add a new app** — add `apps/<id>/app.json`, `apps/<id>/guides/en.md` and `guides/zh-cn.md`, an icon in `icons/` if available, and list it in `index.json`.
3. **Report a broken download or liveness failure** — open an issue with the app id and the failing URL/step. Do not paste secrets.
4. **Improve a guide or localisation** — keep instructions short and safe for beginners; never tell users to disable security software.

## Recipe requirements (summary)

Read `schemas/app.schema.json` and `docs/RECIPE_AUTHORING.md` before editing. The validator enforces:

- package-level `sha256` and `sizeBytes` on every downloadable package;
- an `install.probe` that can verify the installed version;
- `configTarget`, `dataPaths`, `residualPaths` must stay under the user home (`~/…`) — no system directories or `..`;
- guide files and referenced locales must exist.

## Submitting a pull request

1. Fork the repository and create a branch.
2. Edit the smallest set of files needed.
3. Run locally:

```bash
npm ci
node scripts/validate.mjs
node scripts/check-locales.mjs
node scripts/sign-index.mjs --check
npm test
```

If your PR changes `index.json`, a maintainer must re-sign it (`node scripts/sign-index.mjs`, signing key held offline by maintainers) before merge; CI fails when `index.sig.json` does not match.

4. Open a PR using the template; describe what changed and how you verified the download URL / checksum.
5. Never include API keys, cookies, private URLs or personal data in a PR, issue or commit.

## Adding a recipe from the website

Use the "Submit an app / contributing" links on AiBOX.im (Trust & verification page) or open an issue with the app name, official download URL and platform details. A maintainer or contributor can then prepare the recipe and run the CI validation.

## Review and liveness

CI validates schema and structure on every push/PR. A scheduled liveness probe checks package URLs and compares them with upstream latest versions. Recipes that fail repeatedly are flagged for review rather than silently removed.
