# NextAI Translator install guide

## Before you start
- **OS**: Windows 10/11 x64, or macOS on **Apple silicon only** — the v0.6.80 release ships no Intel dmg and no universal build, so an Intel Mac has no official package
- **Disk**: ~16MB (Windows) / ~22MB (macOS)
- **You need a model API key** — the app opens without one, but translation does nothing until a provider is configured. This is where AiBOX's "one key" story pays off: any OpenAI-compatible key works
- **No admin rights**: per-user install on Windows, app bundle in /Applications on macOS

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **NextAI Translator** → Install
2. AiBOX downloads through the fastest channel (CN gateways auto-fallback) and verifies the hash
3. Launch from the Start menu (Windows) or from /Applications (macOS); it then lives in the menu bar / tray

## Manual install
- **Windows**: download `NextAI.Translator_0.6.80_x64-setup.exe` from GitHub Releases and run it (per-user, no UAC)
- **macOS**: download `NextAI.Translator_0.6.80_aarch64.dmg` (Apple silicon), open it and drag **NextAI Translator** into /Applications

## Configure (get a key first)
1. **Recommended — TokensHubs** (one key, every model, RMB top-up): sign up / log in at tokenshubs.com, top up, then press **New key** on the API keys page and copy the `sk-TH-…` string
   - in the app: Settings → provider → **OpenAI-compatible (custom)** → base URL `https://api.tokenshubs.com/v1`, paste the key, pick a model (e.g. `gpt-4o-mini` or `gemini-2.5-flash`)
2. **Or TeamoRouter** (built in by upstream): choose TeamoRouter as the provider and paste its key
3. **Or OpenRouter / Azure OpenAI / MiniMax**: same OpenAI-compatible slot, just a different base URL and key
4. Set the hotkeys in Settings: the select-to-translate shortcut, the screenshot-OCR shortcut, and — if you use it — the "polish / summarise" writing hotkey
5. macOS: allow **Accessibility** when macOS asks, otherwise the shortcut cannot read the selected text. Windows: no extra permission needed for selection, but screenshot translation needs screen access

## Verify success
Select a sentence in any app → press the shortcut → the translation window appears with streaming output. Then try a screenshot translation (OCR) once.

## Troubleshooting
- **"No API key" / empty window**: the provider block is not filled in — check base URL, key and model name
- **401 / 403**: the key has no balance or belongs to a different base URL; `sk-TH-…` keys only work against `https://api.tokenshubs.com/v1`
- **Shortcut does nothing (macOS)**: grant Accessibility, then relaunch the app
- **Model not found**: gateway-specific model ids differ — copy the exact id from your provider's model list
- **Intel Mac**: no official build; there is nothing to install until upstream publishes one

## Uninstall
Windows: Settings → Apps → NextAI Translator (uninstaller in `%LOCALAPPDATA%\NextAI Translator`). macOS: quit the app, then drag "NextAI Translator.app" from /Applications to the Trash.
Settings and the vocabulary book live in `%APPDATA%\xyz.yetone.apps.openai-translator` (Windows) or `~/Library/Application Support/xyz.yetone.apps.openai-translator` (macOS; the app also keeps `config.json` there and migrates from the old `openai-translator` folder). **Deleting it loses the vocabulary book; back it up first.** AiBOX → Manage → Uninstall backs up automatically.
