# Cursor install & usage guide

Cursor is an AI-native code editor (a VS Code fork) with built-in completion, chat and agent workflows that read and edit files in your project. It is closed-source and requires a Cursor account sign-in.

## Install

### Option A: install with AiBOX (recommended)

1. Open AiBOX → App catalog → **Cursor** → click Install
2. AiBOX downloads the official vendor installer (SHA-256 verified) and runs it:
   - **Windows**: the official Inno Setup user installer runs silently (`/VERYSILENT`) and installs per-user to `%LOCALAPPDATA%\Programs\cursor\Cursor.exe` — no administrator prompt and no system PATH changes.
   - **macOS**: AiBOX mounts the official `.dmg`, copies the app bundle into `/Applications/Cursor.app`, and detaches the image.
3. Launch Cursor and sign in with your Cursor account (or add your own model provider keys in Cursor Settings → Models).

### Option B: manual install

- Download the installer for your platform from the official site: https://cursor.com
- Windows: run the user setup `.exe`; macOS: open the `.dmg` and drag Cursor to `/Applications`.

## First run

1. Sign in with a Cursor account (email/Google/GitHub) or set up a team account.
2. Open a project folder, then try Cursor Chat or Agent (Composer) on a small file change.
3. If you prefer your own keys, add them in Settings → Models.

## File locations

- Windows app: `%LOCALAPPDATA%\Programs\cursor\Cursor.exe`
- macOS app: `/Applications/Cursor.app`
- User data: `%APPDATA%\Cursor` (Windows) or `~/Library/Application Support/Cursor` (macOS), plus `~/.cursor`

## FAQ

- **Why does AiBOX show Cursor as guided?** It is a closed-source vendor app and needs a Cursor account sign-in; the installer itself needs no administrator rights on Windows.
- **Windows silent switches**: Cursor uses Inno Setup, so `/SILENT`-style config uses `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART` (the NSIS `/S` flag does not work).
- **Uninstall**: Windows Settings → Apps → Cursor; macOS: move Cursor.app to the Trash. Chats and settings are kept until you delete the data folders.

More: https://cursor.com/docs
