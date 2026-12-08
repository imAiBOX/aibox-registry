# LocalAI Launcher install guide (a local model server for your other apps)

## What you get
LocalAI is a model **server**, not a chat app. Install it once, download one model, and then every other tool that speaks the OpenAI or Anthropic API can use it — for free, offline, on your own machine. The launcher is the desktop front end: it installs the server binary, starts and stops it, and opens its web UI.

## Before you start
- **OS**: Windows 10/11 x64 (upstream marks the Windows launcher build as **experimental**), or macOS on Apple silicon — there is **no Intel Mac build** upstream
- **Disk**: ~250MB for the launcher plus the server binary, then **several GB** per model you download
- **Network**: the first start downloads the model server, and models come from the internet afterwards; local inference itself is fully offline
- **RAM**: 8GB is enough for a 3B model, 16GB for a 7B model
- **Permissions**: Windows installs per-user into `%LOCALAPPDATA%\Programs\LocalAI Launcher` (no administrator prompt); macOS installs into /Applications

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **LocalAI Launcher** → Install
2. The download is hash-verified and uses the fastest reachable channel
3. Launch it from the Start menu (Windows) or Applications (macOS)

## Manual install
- **Windows**: download `LocalAI-Launcher-Setup-x64.exe` from GitHub Releases and run it (per-user, no admin)
- **macOS**: download `LocalAI.dmg`, open it, drag **LocalAI.app** into Applications

## First start (this is where the waiting happens)
1. Open the launcher. On the first run it downloads the **LocalAI server binary** — let it finish; the window shows progress.
2. Go to the models view and install a small model first, for example `llama-3.2-3b-instruct` or `qwen2.5-7b-instruct`. Models are pulled from the LocalAI gallery and can be several gigabytes.
3. Press **Start** (or Start server). The status turns green and the web UI button becomes active.
4. Open the web UI — it listens on `http://127.0.0.1:8080` by default. Send one message to confirm the model answers.

## Use it from another app (the real point)
1. In any OpenAI-compatible tool set the base URL to `http://127.0.0.1:8080/v1`
2. API key: LocalAI accepts any placeholder value (it is your own server) — type `local` if the field is required
3. Model name: the model id you installed in the launcher
4. Keep the launcher running (or leave the server started) while the other app uses it

## Verify success
The web UI answers a question, and your other app (Continue, Cursor, any chat client) lists the model and completes a reply without hitting the internet.

## Troubleshooting
- **"Server binary download failed"**: restricted network. Retry, or start the launcher with a proxy running; the download resumes from the launcher's own downloads folder.
- **Server starts then immediately stops**: usually the port is taken. Change the port in the launcher settings and start again.
- **Model download stalls**: the gallery pulls from the internet; retry later or import a GGUF file you already have.
- **Very slow replies**: model too big for your RAM — the server swaps and crawls. Use a 3B model on 8GB machines.
- **Windows build feels rough**: upstream labels it experimental. If the launcher misbehaves, `%LOCALAPPDATA%\LocalAI` holds the server, models and launcher.json — you can start the server binary by hand from there.
- **Intel Mac**: not supported by the upstream dmg (Apple silicon only). Use Ollama from the catalog instead.

## Uninstall
- **Windows**: Apps settings → **LocalAI Launcher** → Uninstall (per-user, no admin). The uninstaller keeps `%LOCALAPPDATA%\LocalAI` on purpose — delete that folder to remove models, the server binary and `launcher.json`.
- **macOS**: quit the launcher, drag **LocalAI.app** from Applications to the Trash, then delete `~/.localai`.
- Models are the big part; move them aside if you plan to reinstall. AiBOX → Manage → Uninstall backs up the data folder first.
