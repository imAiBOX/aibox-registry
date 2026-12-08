# Concat install guide

## Before you start
- **OS**: Windows 10/11 x64 (Inno Setup installer, no admin), or macOS on Intel **and** Apple silicon (separate dmgs)
- **Disk**: 83–115MB for the app, plus the AI models you download once from inside the app (captions / vocal separation / TTS / cutout — sizes are listed in-app)
- **No account, no watermark, no key**: editing and AI processing run on your machine; your footage never leaves the disk
- **Unsigned build — expect one warning the first time** (see the next section). This is a documented upstream state, not a download problem: the repo's CODE_SIGNING.md explains why the Windows builds are not signed yet

## The one-time "unsigned app" step
- **Windows (SmartScreen)**: a blue "Windows protected your PC" dialog appears → **More info** → **Run anyway**. Silent installs from AiBOX skip the dialog; if you install manually, this is the click
- **macOS (Gatekeeper)**: "Concat.app cannot be opened because the developer cannot be verified" → either right-click the app → **Open** → **Open**, or run once in Terminal:
  `xattr -dr com.apple.quarantine /Applications/Concat.app`

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **Concat** → Install
2. AiBOX downloads through the fastest channel (CN gateways auto-fallback), verifies the hash, then runs the installer silently (`/VERYSILENT`, per-user → `%LOCALAPPDATA%\Programs\Concat`) or copies Concat.app into /Applications
3. Launch Concat from the Start menu (Windows) or from /Applications (macOS)

## Manual install
- **Windows**: download `Concat-0.2.13-windows-x86_64-setup.exe` from GitHub Releases and run it (per-user, no UAC — you can also take the `.msi` if you prefer MSI)
- **macOS**: download `Concat-0.2.13-macos-arm64.dmg` (Apple silicon) or `Concat-0.2.13-macos-x86_64.dmg` (Intel), open it and drag **Concat** into /Applications

## Configure
1. First launch: open **Settings → AI models** and download the models you need (captions, vocal separation, TTS, cutout). One-time download, offline afterwards
2. **Settings → General**: pick your language for captions and set the log level to Debug only while troubleshooting
3. Drop in footage → the timeline works like any NLE; "Generate captions" fills subtitles, "Separate vocals" splits speech from music

## Verify success
Import a short clip, generate captions, and export a 1080p file. If the subtitles follow the audio and the export finishes without a watermark, everything works.

## Troubleshooting
- **SmartScreen / Gatekeeper refuses to open it**: see "The one-time unsigned app step" above
- **Window renders as coloured squares (graphics driver)**: launch "Concat (safe graphics)" from the Start menu on Windows, or run `concat --software`; you can also turn off Settings → General → "Draw on the GPU"
- **Model download fails**: retry from Settings → AI models; a proxy/VPN that blocks the model host will stall it
- **Logs**: Settings → About → Show logs. On Windows that is `%LOCALAPPDATA%\app.concat.editor\logs`, on macOS `~/Library/Application Support/app.concat.editor/logs` (the newest ten are kept; `CONCAT_LOG=debug` raises the level)

## Uninstall
Windows: Settings → Apps → Concat (or run the Inno uninstaller under `%LOCALAPPDATA%\Programs\Concat`). macOS: quit Concat, then drag Concat.app from /Applications to the Trash.
Projects, settings, logs and downloaded models live in `%LOCALAPPDATA%\app.concat.editor` (Windows) or `~/Library/Application Support/app.concat.editor` (macOS) — **deleting that folder removes your projects and models; back it up first**. AiBOX → Manage → Uninstall backs up automatically.
