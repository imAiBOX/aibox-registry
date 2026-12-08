# VidBee install guide

## Before you start
- **OS**: Windows 10/11 x64, or macOS 12+ (separate Apple silicon and Intel builds)
- **Disk**: ~240MB installer, plus 1–3GB once speech models are downloaded
- **Permissions**: no admin rights — per-user install (Windows `%LOCALAPPDATA%\Programs`, macOS `/Applications`)
- **Network**: only for fetching online videos and for the one-time speech-model download; transcription itself runs offline
- **Optional**: a model provider — local Ollama needs no key, any OpenAI-compatible key also works

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **VidBee** → Install
2. The installer downloads (CN mirrors auto-fallback) and is hash-verified before it runs
3. Launch VidBee from the Start menu / Applications

## Manual install
- **Windows**: download `vidbee-2.6.0-setup.exe` from GitHub Releases and run it (per-user, no UAC prompt). The portable exe works too but has no uninstall entry.
- **macOS**: download `vidbee-2.6.0-arm64.dmg` (Apple silicon) or `vidbee-2.6.0-x64.dmg` (Intel), open it and drag VidBee.app into Applications

## First launch
The first transcription downloads the speech model you pick (a few hundred MB to ~2GB) and stores it in the app data folder. After that, transcription is fully local — nothing is uploaded, and it works offline.

## Configure (summaries are optional)
1. Transcripts, translation-free search and speaker labels work with no setup at all
2. For **summaries and Q&A**: local — install Ollama and point VidBee at `http://127.0.0.1:11434` (free, offline, no key); cloud — paste an OpenAI-compatible key, and for a gateway (e.g. TokensHubs, one key for many models) set the base URL to its `/v1` endpoint
3. The key stays on this machine — AiBOX never writes it to disk

## Verify success
Paste a short public video link, transcribe it and check that you get timed text. Then ask for a summary: with Ollama or a key configured you get one; without it, you still keep the transcript.

## Troubleshooting
- **Download of the video fails**: many sites need an updated yt-dlp / cookies — update VidBee, or download the file yourself and import it
- **Speech-model download stalls**: network; retry on a better connection (it resumes from the cache)
- **No summary appears**: no model provider configured, or Ollama is not running
- **macOS blocks the app**: open it once via right-click → Open, or allow it in System Settings → Privacy & Security
- **Very slow transcription**: pick a smaller model; long files take minutes even on fast machines

## Uninstall
Windows: Settings → Apps → Uninstall (per-user install, default folder `%LOCALAPPDATA%\Programs\VidBee`). macOS: quit the app, then drag VidBee.app from Applications to the Trash.
Transcripts, settings and downloaded speech models live in the data folder (`%APPDATA%\vidbee` on Windows, `~/Library/Application Support/vidbee` on macOS) — **deleting loses them and forces re-downloading the models; back up first**. Videos you saved into your own folder are not touched. AiBOX → Manage → Uninstall backs up automatically.
