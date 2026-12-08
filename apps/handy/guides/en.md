# Handy install guide

## Before you start
- **OS**: Windows 10/11 x64, or macOS 12+ (separate Intel and Apple silicon dmg — AiBOX picks the right one)
- **Disk**: ~30MB for the app **plus the speech model**: Whisper Small ≈487MB by default (Turbo ≈1.6GB, Parakeet V3 ≈731MB)
- **Permissions**: no admin rights (per-user install). On macOS Handy needs **Microphone** and **Accessibility** (sometimes Input Monitoring) approval before it can type into other apps
- **No account, no API key**: transcription runs fully offline on your own machine

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **Handy** → Install
2. AiBOX downloads the installer through the fastest channel (CN gateways auto-fallback) and verifies its hash
3. Launch Handy from the Start menu (Windows) or from /Applications (macOS)

## Manual install
- **Windows**: download `Handy_0.10.3_x64-setup.exe` from GitHub Releases and run it (per-user, no UAC)
- **macOS**: download the dmg matching your chip (`_aarch64.dmg` for Apple silicon, `_x64.dmg` for Intel), open it and drag **Handy** into /Applications

## Configure (make it actually work)
1. First launch downloads **Whisper Small** (~487MB) in the background — on a normal connection this takes a minute or two; wait for it in Settings → Models before your first dictation
2. **Restricted network / behind a firewall?** Handy's README documents the manual route:
   - download the model file yourself (Whisper `.bin` GGML, or a Parakeet `.gguf`) from the official URLs in the README
   - create the models folder — Windows: `%APPDATA%\com.pais.handy\models`; macOS: `~/Library/Application Support/com.pais.handy/models`
   - drop the file in **without renaming it**, restart Handy, then open Settings → Models: it should show as "Downloaded"
   - Handy also picks up models already present in the shared Hugging Face cache (`~/.cache/huggingface/hub`)
3. macOS only: allow **Microphone** and **Accessibility** (System Settings → Privacy & Security). If the permission prompt never appears, remove Handy from the list and launch it again
4. Open Settings → Shortcuts and note the push-to-talk key; pick your language (or let Parakeet detect it)

## Verify success
Click into any text field (browser, editor, chat), hold the shortcut, say a sentence, release. The words should appear where the cursor is.

## Troubleshooting
- **Nothing is typed (macOS)**: almost always a missing Accessibility / Input Monitoring permission — re-grant it and relaunch
- **Stuck on "downloading model"**: use the manual models folder route above
- **Windows SmartScreen blocks the installer**: More info → Run anyway (the build is per-user and unsigned-updater packaged)
- **Wrong language / garbled text**: pick the language explicitly in Settings, or switch to a bigger Whisper model

## Uninstall
Windows: Settings → Apps → Handy (uninstaller in `%LOCALAPPDATA%\Handy`). macOS: quit Handy, then drag Handy.app from /Applications to the Trash.
Transcripts, the dictionary and the downloaded models live in `%APPDATA%\com.pais.handy` (Windows) or `~/Library/Application Support/com.pais.handy` (macOS) — **deleting that folder loses the models (up to 1.6GB) and your history; back it up first**. AiBOX → Manage → Uninstall backs up automatically.
