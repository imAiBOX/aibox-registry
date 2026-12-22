# Buzz install & setup guide

One line: **Buzz turns audio and video into text locally with Whisper** — meetings, podcasts, lectures and screen recordings become searchable transcripts and subtitles (TXT / SRT / VTT) without uploading media.

## What you get
- Offline transcription and translation on your own machine (Whisper / Faster Whisper / Whisper.cpp)
- Import audio/video files and export TXT, SRT or VTT subtitles
- No API key required; models download once and can run without internet

## Before you start
- **Windows** or **macOS** (Apple Silicon or Intel). The Windows installer ships as three files (exe + two .bin parts); AiBOX downloads and stages all three automatically.
- A few GB of free disk space for Whisper models (start with tiny/base, larger models need more disk/RAM)
- First launch is unsigned: on **macOS** allow it in System Settings → Privacy & Security → Open Anyway if Gatekeeper blocks it; on **Windows** SmartScreen may ask for "More info → Run anyway"

## Install
### Route A: AiBOX (recommended)
1. Open AiBOX → app directory → **Buzz** → **Install**
2. AiBOX verifies sha256 for the Windows exe + both .bin parts (or the macOS .dmg), stages them with their original names and silently installs
3. Buzz appears in the Start menu / /Applications/Buzz.app

### Route B: manual
- Download the release files from GitHub Releases: on Windows download **all three** (Buzz-1.4.5-windows.exe and both .bin files) into one folder, then run the .exe; on macOS mount the matching .dmg and copy Buzz.app to /Applications
- Official alternative: SourceForge mirror (same release)

## Configure and transcribe
1. Open Buzz → Preferences → choose a Whisper model; download it once inside the app
2. Pick a transcription task (Transcribe / Translate) and language
3. Drag an audio/video file into the window → Start → review the transcript
4. Export with File → Export as TXT/SRT/VTT

## Verify
1. Buzz window opens and Preferences lists models
2. Transcribe a short 10-second test clip and confirm text appears and export works
3. Optional command-line check:

```powershell
# Windows PowerShell
(Get-Item (Join-Path $env:LOCALAPPDATA 'Programs/Buzz/Buzz.exe')).VersionInfo.ProductVersion
```

```bash
# macOS
defaults read /Applications/Buzz.app/Contents/Info.plist CFBundleShortVersionString
```

## FAQ
- **Windows installer asks for the .bin files**: all three files must be in the same folder with their original names (AiBOX does this for you)
- **Transcription is slow**: use a smaller model (tiny/base) or enable GPU acceleration in Preferences if available
- **Model download failed**: retry in Preferences; models are large, check disk space and proxy/network
- **Privacy**: audio stays on your machine; no cloud upload unless you explicitly configure a cloud model

## Uninstall
- **Windows**: Settings → Apps → Buzz → Uninstall (or %LOCALAPPDATA%\Programs\Buzz uninstaller)
- **macOS**: drag /Applications/Buzz.app to Trash
- Whisper models and settings can stay on disk (several GB) — remove them manually if you do not need them

More: [Buzz on GitHub](https://github.com/chidiwilliams/buzz)
