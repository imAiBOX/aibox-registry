# Kilo Code install & setup guide

One line: **Kilo Code is an open-source AI coding agent and copilot for VS Code** — Orchestrator, Architect, Code and Debug modes work together on multi-file edits, terminal commands and browser tasks, asking for approval at each step.

## What you get
- Multiple agent modes (Orchestrator / Architect / Code / Debug / Ask) with custom mode support
- Multi-file edits, command execution, browser automation and reviewable diffs with checkpoints
- Bring your own key: TokensHubs (recommended), Anthropic, OpenAI, OpenRouter, or local Ollama

## Before you start
- **Visual Studio Code 1.105 or newer** on **Windows** or **macOS** (Apple Silicon and Intel builds are provided)
- One model source (TokensHubs one-key, provider key, or local Ollama)
- On macOS run `Shell Command: Install 'code' command in PATH` from VS Code's Command Palette once
- No administrator rights, Docker, or Node.js required

## Install
### Route A: AiBOX (recommended)
1. Open AiBOX → app directory → **Kilo Code** → **Install**
2. AiBOX picks the official VSIX for your OS/architecture, verifies sha256, downloads it (CN accelerated channels available) and installs via `code --install-extension`
3. The Kilo Code icon appears in the VS Code sidebar

### Route B: manual
- VS Code → Extensions (`Ctrl/Cmd+Shift+X`) → search **Kilo Code** → Install
- Or CLI: `code --install-extension kilocode.kilo-code`
- Offline/advanced: download the matching `kilo-vscode-*.vsix` from GitHub Releases

## Configure a model
1. Click the Kilo Code icon in the activity bar
2. Choose a provider:
   - **TokensHubs (recommended)**: get a key at tokenshubs.com, use the OpenAI-compatible provider with base URL `https://api.tokenshubs.com/v1`
   - Anthropic / OpenAI / OpenRouter: paste your API key
   - **Ollama**: use local models offline
3. Optional: add `.kilocode/rules` in your project for shared conventions

## Verify
1. The Kilo Code panel opens and model selection works
2. Open a small project, ask "explain this module and add a test" → plan appears → approve → diffs are shown
3. Terminal check (Windows PowerShell / macOS zsh):

```bash
code --list-extensions --show-versions | grep -i kilo
# expect kilocode.kilo-code@7.10.0
```

## FAQ
- **`code` is not recognized**: macOS — run `Shell Command: Install 'code' command in PATH` from VS Code; Windows — reinstall VS Code with "Add to PATH" checked
- **Where are keys stored**: VS Code SecretStorage (OS-encrypted), not plaintext files
- **Updates**: Update in Extensions panel or reinstall the newer VSIX through AiBOX (`--force` overwrites)
- **Version too old**: Kilo Code 7.x requires VS Code 1.105.1+; update VS Code first

## Uninstall
- Extensions panel → Kilo Code → **Uninstall**, or `code --uninstall-extension kilocode.kilo-code`
- Leftovers: only the `kilocode.kilo-code-*` folder under `~/.vscode/extensions` (never delete the whole folder)
- ⚠️ Task history, checkpoints and stored keys go with it — back up first if needed

More: [Kilo Code docs](https://kilocode.ai/docs) · [Installing](https://kilocode.ai/docs/getting-started/installing)
