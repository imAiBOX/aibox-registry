# Anarlog install guide

## Before you start
- **OS**: Windows 10/11 x64, or **macOS 15+** (Apple silicon and Intel dmgs are separate) — the macOS build refuses to launch on older systems
- **Disk**: ~110–190MB installer, plus room for recordings (roughly 1GB per 10 hours)
- **Permissions**: no admin rights for the install itself; on first recording you must grant **Microphone** and **System Audio Capture** (macOS asks in System Settings → Privacy & Security)
- **Network**: only for optional cloud summaries — recording and transcription run offline
- **Optional**: a model provider — local Ollama needs no key, any OpenAI-compatible key also works

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **Anarlog** → Install
2. The installer/download is hash-verified before it runs (CN mirrors auto-fallback)
3. Launch Anarlog from the Start menu / Applications

## Manual install
- **Windows**: download `anarlog-windows-x86_64-setup.exe` from GitHub Releases and run it (per-user, no UAC prompt)
- **macOS**: download `anarlog-macos-aarch64.dmg` (Apple silicon) or `anarlog-macos-x86_64.dmg` (Intel), open it and drag Anarlog.app into Applications

## First launch (permissions)
1. Windows may show a SmartScreen prompt → More info → Run anyway
2. macOS: open the app once via right-click → Open, then grant the microphone permission when asked
3. For meeting audio, grant **System Audio Capture** as well — without it you only record your own microphone
4. Grant the calendar permission only if you want automatic meeting detection

## Configure (summaries are optional)
1. Recording, local transcription and the notes editor need no setup
2. For **summaries, action items and Q&A**: local — install Ollama and add `http://127.0.0.1:11434/v1` under Settings → Models and providers (free, offline, no key); cloud — paste an OpenAI-compatible key, and for a gateway (e.g. TokensHubs, one key for many models) set the base URL to its `/v1` endpoint
3. The key stays on this machine — AiBOX never writes it to disk

## Verify success
Record 30 seconds of speech, stop, and wait for the transcript. Text appearing means capture and transcription work; a summary appearing means the provider step above is done too.

## Troubleshooting
- **No audio captured**: check Microphone (and System Audio Capture) in OS privacy settings, then restart the app
- **Transcript is empty**: the speech model is still downloading, or the recording had no audible speech
- **No summary**: no model provider configured, or Ollama is not running
- **macOS won't open the app**: you need macOS 15+ — this is an upstream minimum, not an AiBOX limitation
- **Meeting not auto-detected**: calendar permission not granted (detection is optional anyway)

## Uninstall
Windows: Settings → Apps → Uninstall (per-user install into `%LOCALAPPDATA%\Anarlog`). macOS: quit the app, then drag Anarlog.app from Applications to the Trash.
Notes, transcripts, recordings and the local database live in the data folder (`%APPDATA%\com.hyprnote.stable` on Windows, `~/Library/Application Support/com.hyprnote.stable` on macOS) — **deleting loses them, and recordings usually have no second copy; back up first**. AiBOX → Manage → Uninstall backs up automatically.
