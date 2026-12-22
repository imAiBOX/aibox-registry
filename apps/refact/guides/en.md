# Refact install & setup guide

One line: **Refact is an open-source AI coding agent and chat extension for VS Code** — completion, refactoring, agent mode and repo-wide context, using cloud, self-hosted or local models.

## What you get
- Inline code completion and multi-line edits in VS Code
- Agent / chat panel that reads your repository context and proposes code changes
- Supports many languages (JavaScript/TypeScript, Python, Java, PHP, Go and more)
- Bring your own key: TokensHubs (recommended), Anthropic, OpenAI, OpenRouter, or local Ollama

## Before you start
- **Visual Studio Code 1.69 or newer** on **Windows** or **macOS** (Apple Silicon and Intel builds are provided)
- One model source: TokensHubs key, provider key, or local Ollama
- On macOS run `Shell Command: Install 'code' command in PATH` from VS Code's Command Palette once
- No administrator rights, Docker, or Node.js needed

## Install
### Route A: AiBOX (recommended)
1. Open AiBOX → app directory → **Refact** → **Install**
2. AiBOX picks the official VSIX for your OS/architecture, verifies sha256, downloads it (CN accelerated channels available) and installs with `code --install-extension`
3. The Refact icon appears in the VS Code sidebar

### Route B: manual
- VS Code → Extensions (`Ctrl/Cmd+Shift+X`) → search **Refact** → Install
- Or CLI: `code --install-extension smallcloud.codify`
- Offline/advanced: download the matching `codify-*.vsix` from GitHub Releases

## Configure a model
1. Click the Refact icon in the activity bar
2. Sign in or choose a provider:
   - **TokensHubs (recommended)**: get a key at tokenshubs.com, configure an OpenAI-compatible endpoint with base URL `https://api.tokenshubs.com/v1`
   - Anthropic / OpenAI / OpenRouter: paste your API key
   - **Ollama**: point Refact at your local Ollama endpoint

## Verify
1. The Refact panel opens and shows the model/provider configuration
2. Open a small project, ask it to explain a function and propose an edit → suggestion/diff appears
3. Terminal check on Windows PowerShell or macOS zsh:

```bash
code --list-extensions --show-versions | grep -i codify
# expect smallcloud.codify@8.0.4
```

## FAQ
- **`code` is not recognized**: macOS — run `Shell Command: Install 'code' command in PATH`; Windows — reinstall VS Code with "Add to PATH" checked
- **Where are keys stored**: VS Code SecretStorage (OS-encrypted), never plaintext config
- **Updates**: Update in the Extensions panel or reinstall a newer VSIX through AiBOX (`--force` overwrites)
- **Self-hosting**: Refact supports a self-hosted server for teams; see the official docs

## Uninstall
- Extensions panel → Refact → **Uninstall**, or `code --uninstall-extension smallcloud.codify`
- Leftovers: only the `smallcloud.codify-*` folder under `~/.vscode/extensions` (never delete the whole folder)
- ⚠️ Cached context and stored keys go with it — back up first if needed

More: [Refact docs](https://docs.refact.ai) · [Installation](https://docs.refact.ai/installation/)
