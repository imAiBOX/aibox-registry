# Security policy

## Scope

This public repository holds the **app catalog data** used by AiBOX.im: app recipes (`apps/<id>/app.json`), guides, localisation files, icons and JSON Schemas. It contains no server backend, no user database and no credentials.

AiBOX desktop client, the website source and the admin console are not published here. The **release binaries and SHA-256 digests** are published in `imAiBOX/aibox-app` releases and mirrored in `imAiBOX/aibox-releases`.

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

Use GitHub's private vulnerability reporting on this repository (Security → Report a vulnerability), or contact the maintainer listed on the GitHub profile of [@imAiBOX](https://github.com/imAiBOX). Include:

- what component is affected (catalog data, schema, a release digest, or a recipe);
- reproduction steps or a proof of concept;
- the affected app id / file / version if known.

We aim to acknowledge reports within 72 hours and will credit reporters unless asked otherwise.

## What we verify, and what we do not

- Every package URL in the catalog carries `sha256` and `sizeBytes`; the installer checks downloaded bytes against them before executing anything.
- `index.json` carries an Ed25519 detached signature in `index.sig.json` (`kid: release-k1`); the client embeds the public key and verifies the signature over `sha256(index.json)` before accepting a freshly fetched catalog. `node scripts/sign-index.mjs` signs and `node scripts/sign-index.mjs --check` verifies (CI runs the check).
- The release manifest served at `https://aibox.im/api/release` carries the same Ed25519 signature scheme; the client rejects unsigned or invalid manifests when checking for updates.
- Windows builds are not Authenticode-signed and macOS builds are ad-hoc signed (not notarized). Checksums and Ed25519 manifest signatures prove file integrity and authenticity of the metadata against the published key; they do not replace OS code signing.
- Never paste API keys, tokens or personal data into a public issue or a catalogue PR.

## Out of scope

- Third-party apps installed through AiBOX (report to their upstream projects).
- Issues that require physical access to a user's machine.
- Missing hardening headers on static marketing pages without a demonstrated impact.
