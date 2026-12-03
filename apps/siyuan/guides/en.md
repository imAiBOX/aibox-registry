# SiYuan install & setup guide

One line: **SiYuan (47k+ stars on GitHub, AGPL-3.0) is a local-first, block-storage notes and
knowledge base**: Markdown backlinks, outliner, databases and kanban, plus a built-in AI
assistant (OpenAI-compatible endpoint, OpenRouter or local Ollama/LM Studio) — everything stays
on your machine.

## What you get

- Notes as a database: block references, backlinks, outliner, attribute tables, kanban, canvas
- Local-first: your workspace is a plain folder on disk — back it up, sync it, version it
- Built-in AI: polish, summarize, Q&A, translate — one cloud key or free local models
- For one key across vendors use **TokensHubs (recommended)**: OpenAI-compatible relay,
  base_url `https://api.tokenshubs.com/v1`
- Plugin marketplace, browser extension, mobile and web clients

## Before you start (2 minutes)

- **Windows 10/11 (x64 or ARM64)** or **macOS 12.0+ (Intel / Apple Silicon builds)**
- Keep 1 GB+ free (app is ~250 MB; the workspace grows with your notes)
- Not needed: Python, Node, Docker, a database server
- ⚠️ Cloud sync and some advanced features are **paid membership** features;
  note editing and local AI are unaffected

## Install

### Route A: install with AiBOX (recommended)

1. Open AiBOX → app directory → **SiYuan** → **Install**
2. AiBOX downloads the official installer (sha256 from the GitHub asset digest, accelerated
   automatically in CN):
   - Windows: vendor silent flag `/S` into `%LOCALAPPDATA%\Programs\SiYuan`
     (current user, zero elevation)
   - macOS: picks Intel/Apple Silicon dmg by machine and copies into `/Applications`

### Route B: manual install (official channels)

- **Windows**: download `siyuan-<version>-win.exe` (`-win-arm64.exe` for ARM64) from
  [GitHub Releases](https://github.com/siyuan-note/siyuan/releases) and double-click it;
  silent install:

```powershell
.\siyuan-3.8.12-win.exe /S
```

- **macOS**: download `siyuan-<version>-mac-arm64.dmg` (Apple Silicon) or
  `siyuan-<version>-mac.dmg` (Intel), open it and drag SiYuan into Applications
- Or use a package manager: `winget install SiYuan` (Windows), `brew install --cask siyuan` (macOS)

## Configuration (create a vault + connect AI)

1. First launch creates a workspace — by default in **Documents/SiYuan** (path is changeable)
2. Create a notebook on the left and write Markdown; `[[` links other notes, `/` opens the block menu
3. Connect AI: **Settings → AI**, pick a preset:
   - **One key across vendors (recommended)**: choose the **custom** provider,
     base_url `https://api.tokenshubs.com/v1`, paste your TokensHubs `sk-TH-` key
     (get it at tokenshubs.com/login → Recharge → API keys → "New key")
   - **OpenRouter**: a ready-made preset — paste an `sk-or-v1-…` key
   - **Local & free**: install Ollama or LM Studio from the AiBOX directory → pick the preset
     (`http://localhost:11434/v1` / `http://localhost:1234/v1`) → choose a model
4. Select text or a whole note → right-click / shortcut to run AI polish, summary or Q&A

## Verification: what "success" looks like

1. The app opens and shows the default workspace (Documents/SiYuan)
2. Create two notes and link them — the backlink appears = notes chain works
3. Settings → AI replies normally = AI chain works

## FAQ

- **Installer refuses because the folder contains `data`**: the installer will not install into
  an existing workspace directory — use the default folder (or move that `data` folder away)
- **AI says 401/403 or cannot connect**: make sure base_url and key match (TokensHubs/OpenRouter
  are OpenAI-compatible endpoints — don't pick the Anthropic preset); for local models confirm
  Ollama/LM Studio is running
- **Where is my data / backup**: the workspace defaults to `Documents/SiYuan` (copy the whole
  folder to back up); app settings live in `%APPDATA%\SiYuan`
  (macOS `~/Library/Application Support/SiYuan`)
- **Moving to another PC**: copy the workspace folder, open SiYuan on the new machine and
  choose "open existing workspace"
- **Upgrading**: run the new installer over the old version (or hit Upgrade in AiBOX);
  the workspace is untouched

## Uninstall

- **Windows**: Settings → Apps → SiYuan → Uninstall
- **macOS**: quit, then move SiYuan.app to the trash
- ⚠️ Note bodies, assets and databases live in the workspace — **back up first**
  (by default `Documents\SiYuan`)

More: [homepage](https://b3log.org/siyuan/) · [user guide](https://siyuan-en.b3log.org/) · [releases](https://github.com/siyuan-note/siyuan/releases)
