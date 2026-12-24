# Gemini CLI install & setup guide

Google’s open-source terminal AI agent (Apache-2.0): built-in Gemini models with local file access, command execution, web grounding and MCP tools; sign in with a Google account or a Gemini API key.

Gemini CLI is Google’s official open-source terminal agent (Apache-2.0). AiBOX installs it into the user-directory prefix `~/.aibox/prefix` with the managed Node.js 22 runtime, leaving system directories and PATH untouched.

## Install

### Route A: AiBOX (recommended)

1. Open AiBOX → app directory → **Gemini CLI** → **Install**
2. AiBOX first adds a managed Node.js 22 runtime (stored in `~/.aibox/runtimes/`), then downloads the official npm tarball (SHA-256 verified) and installs it into `~/.aibox/prefix`, a user-directory prefix owned by AiBOX
3. Run `gemini` in a new terminal (or open it from AiBOX) and follow the sign-in prompt

### Route B: manual install

- Requires Node.js 22+ on your machine: `npm install -g @google/gemini-cli@0.74.1`


## First run

1. Run `gemini` in your project folder
2. Sign in with your account or paste the provider API key when prompted
3. Ask it to explain or edit a file to confirm it works

## Where things live

- Config folder: `~/.gemini` (settings, login state)
- Launcher: `~/.aibox/prefix/bin/gemini` (macOS) or `%USERPROFILE%\.aibox\prefix\gemini.cmd` (Windows)
- Managed runtime: `~/.aibox/runtimes/node/22.24.0/` (shared, not on system PATH)

## FAQ

- **`gemini` not found**: open a new terminal, or call the launcher path above directly.
- **Login required**: this CLI needs an account or API key before first use; installation itself succeeds without signing in.
- **CN network is slow**: use the official npm registry mirror (`npm_config_registry=https://registry.npmmirror.com`) if npm fetches native optional packages slowly.

More: [https://geminicli.com](https://geminicli.com)
