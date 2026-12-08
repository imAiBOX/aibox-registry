# Toonflow install guide

## Before you start
- **OS**: Windows 10/11 x64, or **macOS 14+** (Apple silicon and Intel pkgs are separate)
- **Disk**: ~40MB installer, plus several GB for generated images/videos and downloaded runtime
- **Permissions**: Windows installs per-user with no admin; on macOS the pkg's preinstall script may ask for your admin password and **needs a logged-in desktop session** (upstream prints 请登录 Mac 桌面后重新安装 Toonflow if you install headlessly)
- **Required**: a model provider — Toonflow produces nothing without one (see Configure)
- **Network**: needed for every hosted model call and for the in-app runtime download

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **Toonflow** → Install
2. The installer/pkg downloads (CN mirrors auto-fallback) and is hash-verified before it runs
3. Launch Toonflow from the Start menu / Applications

## Manual install
- **Windows**: download `toonflow-2.0.12-Setup.exe` from GitHub Releases and run it (per-user, `%LOCALAPPDATA%\local.toonflow.desktop\stable`)
- **macOS**: download `toonflow-2.0.12-macos-arm64.pkg` (Apple silicon) or `toonflow-2.0.12-macos-x64.pkg` (Intel) and run it — upstream ships no dmg, only pkg

## Configure (you must do this)
1. Open the model settings and add a provider:
   - **OpenAI-compatible (one key, many models)**: paste your key; for a gateway such as TokensHubs set the base URL to its `/v1` endpoint. This covers all script/storyboard text work.
   - **Built-in image/video providers** (Seedance, Seedream, MiniMax, Wan): each needs its own account and key from that vendor.
   - **Local text models**: add `http://127.0.0.1:11434` as an OpenAI-compatible endpoint (free, offline, no key). Local models do text only — image/video still needs a hosted provider or ComfyUI.
2. **ComfyUI** (optional): if you run ComfyUI on this machine, point Toonflow at its address (default `http://127.0.0.1:8188`) and it will use your workflows as the image backend — no image-API key needed.
3. The keys stay on this machine — AiBOX never writes them to disk.

## Verify success
Create a project, let it draft a short script, then generate one image. Text works → a script appears; image works → a thumbnail appears in the storyboard. If either stage errors, the matching provider (text vs image) is not configured.

## Troubleshooting
- **Blank window on Windows**: WebView2 missing — install the Evergreen WebView2 Runtime (ships with Windows 11 and current Windows 10)
- **macOS refuses to install**: you need macOS 14 or newer
- **"请登录 Mac 桌面后重新安装"**: the pkg preinstall needs an interactive desktop session — log in on the Mac itself (no SSH) and run it again
- **Script generation fails**: no text provider, key out of balance, or a base URL missing `/v1`
- **Image generation fails**: image provider not configured, or ComfyUI not running
- **Generation is slow**: hosted image models queue; lower resolution/steps for drafts

## Uninstall
Windows: Settings → Apps → Uninstall (per-user install under `%LOCALAPPDATA%\local.toonflow.desktop\stable`). macOS: quit the app, then drag toonflow.app from Applications (or `~/Applications`) to the Trash.
Projects, generated storyboards/images/videos, the downloaded runtime and model settings all live in the install root's data folder (`%LOCALAPPDATA%\local.toonflow.desktop\stable` on Windows; next to the app bundle on macOS) — **deleting loses them and forces a re-download; back up first**. AiBOX → Manage → Uninstall backs up automatically.
