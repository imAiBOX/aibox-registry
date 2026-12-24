# Qwen Code install & setup guide

Open-source terminal coding agent from the Qwen team: works with Qwen models and OpenAI-compatible endpoints for code edits, command execution and long-context tasks; sign in with a Qwen account or add a model API key.

Qwen Code is an open-source terminal coding agent from the Qwen team. AiBOX installs it into the user-directory prefix `~/.aibox/prefix` with the managed Node.js 22 runtime and never changes the system PATH.

## Install

### Route A: AiBOX (recommended)

1. Open AiBOX → app directory → **Qwen Code** → **Install**
2. AiBOX first adds a managed Node.js 22 runtime (stored in `~/.aibox/runtimes/`), then downloads the official npm tarball (SHA-256 verified) and installs it into `~/.aibox/prefix`, a user-directory prefix owned by AiBOX
3. Run `qwen` in a new terminal (or open it from AiBOX) and follow the sign-in prompt

### Route B: manual install

- Requires Node.js 22+ on your machine: `npm install -g @qwen-code/qwen-code@0.31.1`


## First run

1. Run `qwen` in your project folder
2. Sign in with your account or paste the provider API key when prompted
3. Ask it to explain or edit a file to confirm it works

## Where things live

- Config folder: `~/.qwen` (settings, login state)
- Launcher: `~/.aibox/prefix/bin/qwen` (macOS) or `%USERPROFILE%\.aibox\prefix\qwen.cmd` (Windows)
- Managed runtime: `~/.aibox/runtimes/node/22.24.0/` (shared, not on system PATH)

## FAQ

- **`qwen` not found**: open a new terminal, or call the launcher path above directly.
- **Login required**: this CLI needs an account or API key before first use; installation itself succeeds without signing in.
- **CN network is slow**: use the official npm registry mirror (`npm_config_registry=https://registry.npmmirror.com`) if npm fetches native optional packages slowly.

More: [https://github.com/QwenLM/qwen-code](https://github.com/QwenLM/qwen-code)
