# AiDog install & setup guide

AiDog is a private AI companion that runs on your own computer: built-in skills, scheduled tasks and evolving memory, reachable from its local web console as well as Telegram, Feishu and DingTalk. Keys and chat data stay on your machine.

## One-click install in AiBOX

1. Open AiBOX → app catalog → **AiDog** → **Install**.
2. AiBOX downloads the official portable build (Windows 10/11 x64 or the matching macOS architecture), with Python bundled (plus the voice runtime on Windows). No WSL, system Python, Node, tmux or administrator rights are required.
   - Windows install folder: `%LOCALAPPDATA%\Programs\AiDog` (a Start Menu shortcut is created)
   - macOS install folder: `~/Applications/AiDog`
3. The installer ends with a console self-check. Re-run Install to upgrade; personal data and settings are preserved.

## Open the console

- **Windows**: open **AiDog** from the Start Menu, or run `%LOCALAPPDATA%\Programs\AiDog\Start AiDog.cmd`
- **macOS**: open `~/Applications/AiDog/Start AiDog.command`
- Your browser opens the local web console at `http://127.0.0.1:19167/` by default; if that port is taken it automatically picks a free loopback port.

## Configure a model

Open the console → **Settings → Model**, then choose either:

- **AiBOX local gateway**: enter `http://127.0.0.1:19266/v1` and copy the key from AiBOX;
- or any OpenAI-compatible provider's `base_url`, API key and model name.

Settings live in `web/settings.json` inside the install folder and keys in `secrets.env` beside it — both stay on your machine.

## Everyday use

- The console includes chat, skills, scheduled tasks and memory; add Telegram (create a bot with @BotFather) and other channels under **Settings → Bot & Service**.
- Open the console any time; data and settings stay inside the install folder.
- Uninstall: quit the console and delete the install folder. To keep your history, back up `secrets.env`, `data/`, `profiles/` and `web/settings.json` first.

More: [official installation docs](https://github.com/AiDog-im/AiDog/blob/main/docs/installation.md) · [aidog.im](https://aidog.im)
