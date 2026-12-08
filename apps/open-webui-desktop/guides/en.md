# Open WebUI Desktop install guide

## Before you start
- **OS**: Windows 10/11 x64, or macOS 12+ (separate Apple silicon and Intel builds)
- **Disk**: ~400MB for the app, plus **several GB** for the backend runtime and models it downloads on first launch
- **Permissions**: no admin rights — installs into your user folder (Windows `%LOCALAPPDATA%\Programs`, macOS `/Applications`)
- **Network**: **required on first launch** — see the next section before you start
- **Optional**: a model provider (local Ollama needs no key; any OpenAI-compatible key also works)

## Network prerequisite (read this first)
Open WebUI Desktop is an Electron shell around the Open WebUI server. On the **first launch** it downloads and installs that backend (its own Python runtime and packages) from the internet — the app window stays at "installing backend" while it does.

- A slow, unstable or filtered network is the single most common reason a first launch fails.
- In mainland China, expect to need a working proxy for `pypi.org` / `github.com` **during that first launch**, or install it on a machine that already has one and copy the data folder over.
- The window closes but nothing appears: try again on a better network before assuming a broken install.
- After the backend is installed once, the app starts offline; only remote model providers need the network again.

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **Open WebUI Desktop** → Install
2. The installer downloads (CN mirrors auto-fallback) and is hash-verified before it runs
3. Launch it from the Start menu / Applications — and keep the network up for this first run

## Manual install
- **Windows**: download `open-webui-x64-setup.exe` from GitHub Releases and run it (per-user, no UAC prompt)
- **macOS**: download `open-webui-arm64.dmg` (Apple silicon) or `open-webui-x64.dmg` (Intel), open it and drag "Open WebUI.app" into Applications

## Configure
1. First launch: let the backend finish installing, then the app opens its own chat UI in a window
2. Local models: install Ollama, then in Open WebUI go to **Settings → Connections → Ollama** and keep `http://127.0.0.1:11434` — no key, works offline
3. Remote models: **Settings → Connections → OpenAI API**, paste your key; for a gateway (e.g. TokensHubs, one key for many models) also set the base URL to its `/v1` endpoint
4. The key stays on this machine — AiBOX never writes it to disk

## Verify success
Send "你好，简单介绍一下你自己" in a new chat. A reply means the backend and the model connection both work. If you only see an empty model list, the provider step above is what is missing.

## Troubleshooting
- **Stuck at "installing backend"**: network — retry on a proxy/VPN, or pre-install the runtime on a good network
- **App opens but no models**: no provider configured yet (Ollama not running, or no key pasted)
- **Ollama not detected**: start Ollama first, check it answers at `http://127.0.0.1:11434`
- **macOS: "app is damaged"**: the dmg was copied incompletely — reinstall
- **RAG answers are poor**: small embedding models; try a better embedding model in the admin settings

## Uninstall
Windows: Settings → Apps → Uninstall (per-user install, default folder `%LOCALAPPDATA%\Programs\Open WebUI`). macOS: quit the app, then drag "Open WebUI.app" from Applications to the Trash.
Chats, uploaded documents, knowledge-base indexes and the downloaded backend runtime live in the data folder (`%APPDATA%\open-webui` on Windows, `~/Library/Application Support/open-webui` on macOS) — **deleting loses them and forces a fresh backend download; back up first**. AiBOX → Manage → Uninstall backs up automatically.
