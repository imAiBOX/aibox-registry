# Vibe install & setup guide

One line: **Vibe (8.3k+ stars on GitHub, MIT) is a fully offline audio/video transcription
desktop app**: drop a file and it transcribes it on your machine (whisper.cpp engine, Whisper /
Parakeet models), exports SRT/VTT/TXT/PDF/DOCX, handles batches, URLs and AI summaries —
**your media never leaves your computer**.

## What you get

- Offline transcription: meeting recordings, podcasts, video subtitles — nothing is uploaded
- Exports: SRT / VTT / TXT / HTML / PDF / JSON / DOCX, subtitles ready to use
- Batch mode, URL transcription (YouTube etc.), live preview, speaker diarization,
  system-audio and microphone capture
- Optional AI: summaries, meeting notes, dictation cleanup — free via local Ollama, or one key
- For one key across vendors use **TokensHubs (recommended)**: OpenAI-compatible relay,
  base_url `https://api.tokenshubs.com/v1`

## Before you start (2 minutes)

- **Windows 10/11 (x64)** or **macOS (Intel / Apple Silicon builds)**
- Keep 2 GB+ free (app is ~45 MB; the first transcription downloads the model you pick,
  from a few MB to a few GB)
- Network is needed only for the install package and the first model download;
  transcription itself runs fully offline
- Not needed: Python, Node, Docker, a GPU (GPU acceleration is optional: Vulkan on Windows,
  CoreML on macOS)

## Install

### Route A: install with AiBOX (recommended)

1. Open AiBOX → app directory → **Vibe** → **Install**
2. AiBOX downloads the official installer (sha256 from the GitHub asset digest, accelerated
   automatically in CN):
   - Windows: NSIS silent flag `/S` into `%LOCALAPPDATA%\vibe` (current user, zero elevation)
   - macOS: picks Intel/Apple Silicon dmg by machine and copies into `/Applications`

### Route B: manual install (official channels)

- **Windows**: download `vibe_<version>_x64-setup.exe` from
  [GitHub Releases](https://github.com/thewh1teagle/vibe/releases) and double-click it;
  silent install:

```powershell
.\vibe_3.4.0_x64-setup.exe /S
```

- **macOS**: download `vibe_<version>_x64.dmg` (Intel) or `vibe_<version>_aarch64.dmg`
  (Apple Silicon), open it and drag vibe into Applications
- Or download from the official site [thewh1teagle.github.io/vibe](https://thewh1teagle.github.io/vibe/)

## Configuration (transcribe + AI)

1. First launch: pick a language → **download a model** (start with a small one)
2. Drop an audio/video file into the window → choose model and language → Transcribe;
   the text appears on the right and exports in one click
3. (Optional) AI summary/dictation: **Settings → AI**, pick one connection:
   - **Ollama (free)**: install Ollama from the AiBOX directory first → platform Ollama → pick a model
   - **OpenAI-compatible (recommended)**: platform OpenAI → base_url `https://api.tokenshubs.com/v1`,
     paste your TokensHubs `sk-TH-` key (get it at tokenshubs.com/login → Recharge → API keys →
     "New key"); OpenRouter works too (`https://openrouter.ai/api/v1` + `sk-or-v1-…`)
   - **Claude**: platform Claude → paste an official Anthropic key (this platform always talks
     to the Anthropic API)
4. Turn on the Summary / Dictation tasks — notes are generated when a transcription finishes

## Verification: what "success" looks like

1. The app opens and the model list loads
2. Drop an audio file → transcript appears and exports to SRT/TXT = main chain works
3. After configuring an AI connection, hit Summarize once → a summary appears = AI chain works

## FAQ

- **Transcription slow / no GPU**: check the GPU backend in settings (Vulkan on Windows,
  CoreML on macOS), or pick a smaller model
- **Model download fails**: retry on another network, or switch the model source
  (custom model URL supported)
- **Weak Chinese punctuation/names**: use a larger Whisper model or enable stable-timestamps
  mode (slower, steadier)
- **Where is my data / backup**: transcripts and AI settings live in the data folder (below),
  downloaded models included — keep it when reinstalling
- **Upgrading**: run the new installer over the old version (or hit Upgrade in AiBOX);
  history and settings are kept

## Uninstall

- **Windows**: Settings → Apps → vibe → Uninstall
- **macOS**: quit, then move vibe.app to the trash
- ⚠️ Transcripts, AI settings and downloaded models live in the data folder — **back up first**:
  Windows `%APPDATA%\github.com.thewh1teagle.vibe` and `%LOCALAPPDATA%\github.com.thewh1teagle.vibe`,
  macOS `~/Library/Application Support/github.com.thewh1teagle.vibe`

More: [site / downloads](https://thewh1teagle.github.io/vibe/) · [README](https://github.com/thewh1teagle/vibe#readme) · [docs](https://github.com/thewh1teagle/vibe/tree/main/docs)
