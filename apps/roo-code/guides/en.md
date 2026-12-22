# Roo Code install & setup guide

One line: **Roo Code is a multi-mode AI coding agent team inside VS Code** — Architect plans, Code edits files, Debug tracks bugs, Ask explains code; every tool action asks for approval.

## What you get
- Multiple built-in modes (Architect / Code / Debug / Ask) plus custom modes, switchable per task
- Reads and edits multiple files, runs terminal commands, uses a browser, and shows reviewable diffs
- Bring your own key: TokensHubs (recommended), Anthropic, OpenAI, OpenRouter, or local Ollama

## Before you start
- **Visual Studio Code 1.84 or newer** on **Windows** or **macOS**
- One model source (TokensHubs one-key, provider key, or local Ollama)
- On macOS run `Shell Command: Install 'code' command in PATH` from VS Code's Command Palette once
- No administrator rights, Docker, or Node.js needed (runs inside VS Code)

## Install
### Route A: AiBOX (recommended)
1. Open AiBOX → app directory → **Roo Code** → **Install**
2. AiBOX downloads the official GitHub Release VSIX (sha256 verified; CN auto-uses accelerated channels) and installs through `code --install-extension`
3. The Roo Code icon appears in the VS Code sidebar

### Route B: manual
- VS Code → Extensions (`Ctrl/Cmd+Shift+X`) → search **Roo Code** → Install
- Or CLI: `code --install-extension RooVeterinaryInc.roo-cline`
- Advanced/pre-release builds: install from the VSIX on the GitHub Releases page

## Configure a model
1. Click the Roo Code icon in the activity bar
2. Choose a provider:
   - **TokensHubs (recommended)**: get a key at tokenshubs.com, use the OpenAI-compatible provider with base URL `https://api.tokenshubs.com/v1`
   - Anthropic / OpenAI / OpenRouter: paste your API key
   - **Ollama**: pick the local Ollama provider for offline models
3. Optional: create `.roorules` or `.roomodes` in your project to define team conventions

## Verify
1. The Roo Code panel opens and lists your models
2. Open a small project, ask "summarize this repo and add one unit test" → plan appears → approve → edits arrive as diffs
3. Terminal check on Windows PowerShell or macOS zsh:

```bash
code --list-extensions --show-versions | grep -i roo
# expect rooveterinaryinc.roo-cline@3.54.0
```

## FAQ
- **`code` is not recognized**: macOS — run VS Code Command Palette → `Shell Command: Install 'code' command in PATH`; Windows — reinstall VS Code with "Add to PATH" checked
- **Where are keys stored**: VS Code SecretStorage (OS-encrypted), never a plaintext config file
- **Updates**: Update in the Extensions panel or reinstall the newer VSIX through AiBOX (`--force` overwrites)
- **Limits / cost**: switch to a cheaper mode/model, or use local Ollama for offline work

## Uninstall
- Extensions panel → Roo Code → **Uninstall**, or `code --uninstall-extension RooVeterinaryInc.roo-cline`
- Leftovers: `~/.vscode/extensions/` folder for Roo Code only (never delete the whole extensions folder)
- ⚠️ Task history, checkpoints and stored keys go with it — back up first if needed

More: [Roo Code docs](https://docs.roocode.com) · [Installing](https://docs.roocode.com/getting-started/installing)
