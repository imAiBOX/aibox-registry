# DeepChat install & setup guide

One line: **DeepChat (6.4k+ stars on GitHub, Apache-2.0) is an open-source, local-first AI agent
desktop client**: one app for OpenAI / Anthropic / Google and local Ollama models, with MCP,
Skills, recoverable sessions and remote control from Telegram / Feishu / Discord — your keys stay
on your own machine.

## What you get

- One client for many providers: cloud keys and local Ollama side by side, switch anytime
- Agent abilities: MCP tools, installable/importable Skills, ACP agent entries
- Recoverable sessions: context, tool calls and results stay inspectable (Tape philosophy)
- Privacy-friendly: local data storage, network proxy support; Apache-2.0, commercial use OK
- For one key across vendors use **TokensHubs (recommended)**: OpenAI-compatible relay,
  base_url `https://api.tokenshubs.com/v1`

## Before you start (2 minutes)

- **Windows 10/11 (x64 or ARM64)** or **macOS (Intel / Apple Silicon builds)**
- Windows needs the **Microsoft Visual C++ Redistributable** (already present on most
  Win10/11 machines; if missing, the installer offers to fetch it)
- Keep 1 GB+ free; models run in the cloud or via local Ollama, installed on demand
- Not needed: Python, Node, Docker

## Install

### Route A: install with AiBOX (recommended)

1. Open AiBOX → app directory → **DeepChat** → **Install**
2. AiBOX downloads the official installer (sha256 taken from the GitHub asset digest,
   accelerated automatically in CN):
   - Windows: vendor silent flag `/S` into `%LOCALAPPDATA%\Programs\DeepChat`
     (current user, zero elevation)
   - macOS: picks Intel/Apple Silicon dmg by machine and copies into `/Applications`

### Route B: manual install (official channels)

- **Windows**: grab `DeepChat-<version>-windows-x64.exe` (`-windows-arm64.exe` for ARM64) from
  [GitHub Releases](https://github.com/ThinkInAIXYZ/deepchat/releases) and double-click it;
  silent install:

```powershell
.\DeepChat-1.1.4-windows-x64.exe /S
```

- **macOS**: download `DeepChat-<version>-mac-arm64.dmg` (M-series) or `-mac-x64.dmg` (Intel),
  open it and drag DeepChat into Applications

## Configuration (connect a model)

1. First launch → settings icon → **Model Providers**
2. Pick one:
   - **One key across vendors (recommended)**: **TokensHubs** — sign up or log in at
     tokenshubs.com/login → top up on the Recharge page (USDT-TRC20 / WeChat / Alipay) →
     press "New key" on the API keys page and copy the `sk-TH-…` string; in DeepChat add it as an
     **OpenAI-compatible custom provider** with base_url `https://api.tokenshubs.com/v1`
   - **OpenRouter**: get an `sk-or-v1-…` key at openrouter.ai/keys and add it the same way
     (base_url `https://openrouter.ai/api/v1`)
   - **Vendor direct**: paste an OpenAI / Anthropic / Google key
   - **Local & free**: install Ollama from the AiBOX directory first → choose Ollama in
     Model Providers → pick a model
3. Back in the chat, send a message — a normal reply means the setup works

## Verification: what "success" looks like

1. The app opens and shows the Model Providers list
2. One provider reports connected and chats reply normally = key configured correctly
3. (Optional) install an MCP server / Skill in settings — tools listed = agent abilities ready

## FAQ

- **Installer asks for the Visual C++ Redistributable**: accept it (needs network to aka.ms),
  or install the [VC++ runtime](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist)
  manually first, then re-run the installer
- **Download slow or stuck**: AiBOX switches to the CN acceleration channel automatically;
  for manual installs you can prefix the URL with the gh-proxy mirror
- **Model replies say 401/403**: wrong key or protocol mismatch — make sure base_url and key
  belong to the same provider
- **Backup / moving data**: everything lives in the data folder (below) — copy it wholesale
- **Upgrading**: run the new installer over the old version (or hit Upgrade in AiBOX);
  sessions and settings are kept

## Uninstall

- **Windows**: Settings → Apps → DeepChat → Uninstall
- **macOS**: quit, then move DeepChat.app to the trash
- ⚠️ Session history, Skills and model settings live in the data folder — **back up first**:
  Windows `%APPDATA%\DeepChat`, macOS `~/Library/Application Support/DeepChat`

More: [homepage](https://deepchatai.cn/) · [README](https://github.com/ThinkInAIXYZ/deepchat#readme) · [Releases](https://github.com/ThinkInAIXYZ/deepchat/releases)
