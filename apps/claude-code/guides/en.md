# Claude Code install & setup guide

Anthropic’s official terminal coding agent: describe a task in your project and it reads code, edits files, runs tests and completes multi-step work; sign in with a Claude account or add an API key.

Claude Code is Anthropic’s official CLI coding agent. AiBOX installs it into the user-directory prefix (`~/.aibox/prefix`) using the managed Node.js 22 runtime — no system directories and no system PATH changes.

## Install

### Route A: AiBOX (recommended)

1. Open AiBOX → app directory → **Claude Code** → **Install**
2. AiBOX first adds a managed Node.js 22 runtime (stored in `~/.aibox/runtimes/`), then downloads the official npm tarball (SHA-256 verified) and installs it into `~/.aibox/prefix`, a user-directory prefix owned by AiBOX
3. Run `claude` in a new terminal (or open it from AiBOX) and follow the sign-in prompt

### Route B: manual install

- Requires Node.js 22+ on your machine: `npm install -g @anthropic-ai/claude-code@2.1.358`


## First run

1. Run `claude` in your project folder
2. Sign in with your account or paste the provider API key when prompted
3. Ask it to explain or edit a file to confirm it works

## Where things live

- Config folder: `~/.claude` (settings, login state)
- Launcher: `~/.aibox/prefix/bin/claude` (macOS) or `%USERPROFILE%\.aibox\prefix\claude.cmd` (Windows)
- Managed runtime: `~/.aibox/runtimes/node/22.24.0/` (shared, not on system PATH)

## FAQ

- **`claude` not found**: open a new terminal, or call the launcher path above directly.
- **Login required**: this CLI needs an account or API key before first use; installation itself succeeds without signing in.
- **CN network is slow**: use the official npm registry mirror (`npm_config_registry=https://registry.npmmirror.com`) if npm fetches native optional packages slowly.

More: [https://claude.com/product/claude-code](https://claude.com/product/claude-code)
