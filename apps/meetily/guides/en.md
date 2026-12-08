# Meetily install guide

## Before you start
- **OS**: Windows 10/11 x64 — the packaged Whisper build needs an **AVX2-capable CPU** (AVX-512 is not required); or macOS on **Apple silicon only** (v0.5.0 ships no Intel dmg, Linux is source-only)
- **Disk**: 40–48MB for the app, plus the Whisper model it downloads on first use, plus your recordings
- **No account, no key for the core job**: recording + transcription run fully locally. Summaries need either a local **Ollama** model (recommended, no key) or an OpenAI-compatible key
- **Permissions (macOS)**: **Microphone** plus **Screen & System Audio Recording** — without the second one Meetily can hear you but not the other participants

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **Meetily** → Install
2. AiBOX downloads through the fastest channel (CN gateways auto-fallback) and verifies the hash
3. Launch from the Start menu (Windows) or from /Applications (macOS)

## Manual install
- **Windows**: download `meetily_0.5.0_x64-setup.exe` from GitHub Releases and run it (per-user, no UAC; an `.msi` is also published)
- **macOS**: download `meetily_0.5.0_aarch64.dmg` (Apple silicon), open it and drag **Meetily** into /Applications
  - upstream builds are ad-hoc signed, so if Gatekeeper refuses: right-click the app → **Open** → **Open**, or run `xattr -dr com.apple.quarantine /Applications/meetily.app`

## Configure
1. First launch asks to download a Whisper transcription model — let it finish before the first meeting
2. macOS: approve **Microphone** and **Screen & System Audio Recording** in System Settings → Privacy & Security, then restart Meetily
3. **Summaries, local (free, recommended)**: install **Ollama** from this catalog, pull a model (e.g. `llama3.1:8b` or `qwen2.5:7b` for Chinese), then pick that model in Meetily's summary settings — Meetily talks to `http://localhost:11434`
4. **Summaries, cloud (optional)**: Settings → summary provider → OpenAI-compatible, base URL `https://api.tokenshubs.com/v1`, paste your `sk-TH-…` key (TokensHubs: sign up, top up, press New key). Claude / Groq / OpenRouter are also supported upstream. Only transcript text is sent; audio never is

## Verify success
Record a 30-second test: start a recording, speak, stop. The transcript should appear while recording, and "Generate summary" should return bullet points. Then open the saved meeting again after a restart to confirm the local database works.

## Troubleshooting
- **Old Windows CPU / the app closes immediately**: the packaged Whisper build needs AVX2 — there is no workaround short of a source build
- **Only your own voice is transcribed**: macOS screen/system-audio permission is missing (that is the audio capture path)
- **Summary is empty or errors**: no summary model configured — install Ollama and pull a model, or fill in the cloud key; a running recorder alone does not summarise
- **First transcription is slow**: the model is still downloading, or the machine is below the comfortable RAM floor for the chosen model
- **Intel Mac**: no official build for this release

## Uninstall
Windows: Settings → Apps → Meetily (uninstaller in `%LOCALAPPDATA%\meetily`). macOS: quit the app, then drag meetily.app from /Applications to the Trash.
Meetings, transcripts and summaries live in a local SQLite database under `%APPDATA%\com.meetily.ai` (Windows) or `~/Library/Application Support/com.meetily.ai` (macOS) — **that folder is the only copy of your meeting archive; back it up before deleting anything.** AiBOX → Manage → Uninstall backs up automatically.
