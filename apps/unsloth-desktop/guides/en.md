# Unsloth Desktop install guide (small app, big downloads)

## What it is
Unsloth Desktop is the desktop front end for the Unsloth project: run GGUF / MLX models locally and fine-tune small ones. The installer is tiny (~21MB) because it is a **thin client** — the runtime and the models are downloaded on first use, so plan for internet on the first run.

Two honest warnings:
- this channel is a **beta** (the release tag itself says `-beta`)
- the first launch depends on a download from the internet; on a bad connection it can take a while

## Before you start
- **OS**: Windows 10/11 x64, or macOS on **Apple silicon** (there is no Intel Mac build)
- **Disk**: ~150MB for the app and runtime, plus **several GB per model** (a 7B model is roughly 4-5GB)
- **RAM**: 8GB for a 3B model, 16GB for a 7B model; a GPU makes it much faster
- **Network**: required on first launch (runtime download) and for each model you fetch
- **Permissions**: Windows installs per-user into `%LOCALAPPDATA%\Unsloth Studio (Desktop)` with no administrator prompt; macOS installs into /Applications

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **Unsloth Desktop** → Install
2. The download is hash-verified and uses the fastest reachable channel
3. Launch it from the Start menu (Windows) or Applications (macOS)

## Manual install
- **Windows**: download `Unsloth-Desktop-Windows-x64.exe` from GitHub Releases and run it (per-user, no admin). On an ARM64 PC take the ARM64 build instead.
- **macOS**: download `Unsloth-Desktop-MacOS.dmg`, open it, drag **Unsloth.app** into Applications

## First launch (needs internet)
1. Open the app. It shows a startup screen while it prepares its local runtime — let it finish; if your connection is slow this can take several minutes.
2. If the startup screen reports a download failure, check the proxy/network and retry from the same screen (there is a retry/repair action in the settings).
3. Once the shell is ready the chat screen opens with no model loaded.

## Get a model and chat
1. Open the model picker and download a small model first — a 3B GGUF is a good start on a laptop.
2. Wait for the download to finish (progress is shown), then load it.
3. Send a message. The first reply is slow while the model loads into memory; afterwards it streams normally.
4. Everything after this point runs offline — disconnect and it still answers.

## Fine-tuning (optional)
1. Pick one of the supported small models and a small dataset (the app ships preset recipes).
2. Start training and watch the loss; on a laptop, stick to the smallest presets first — a 7B fine-tune wants serious VRAM.
3. The result is written to the output folder shown in the training screen; it is not an API key or an account, just local files.

## Verify success
The model answers a question with the network switched off, and the app's settings screen shows the runtime as installed.

## Troubleshooting
- **Stuck on the startup screen**: the runtime download is blocked. Use a proxy or retry later; the app keeps partial downloads and resumes.
- **"No compatible model" / model fails to load**: pick a GGUF quantisation that fits your RAM (Q4_K_M is the usual compromise).
- **Very slow generation**: CPU-only inference. Lower the context length, use a smaller model, or accept the wait.
- **Windows SmartScreen / unknown publisher**: the installer is signed upstream but beta builds rotate often; the AiBOX route verifies the file hash before running it.
- **Intel Mac**: not supported — the upstream dmg is Apple silicon only. Use Ollama from the catalog instead.
- **App is beta**: keep an eye on the release notes; AiBOX will offer the next build as soon as upstream publishes one.

## Uninstall
- **Windows**: Apps settings → **Unsloth Studio (Desktop)** → Uninstall (per-user, no admin), then delete `%APPDATA%\ai.unsloth.studio`. Model weights live in your home-directory cache (for example `%USERPROFILE%\.cache\huggingface`) and stay behind — delete them by hand to reclaim the space.
- **macOS**: quit Unsloth from its tray icon, drag **Unsloth.app** from Applications to the Trash, then delete `~/Library/Application Support/ai.unsloth.studio` and the model cache under `~/.cache/`.
- AiBOX → Manage → Uninstall backs up the data folder first; the models are the big part and are not part of that folder.
