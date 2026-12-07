# Codex install guide

## Before you start
- **OS**: Windows 10/11 x64, or macOS (separate dmgs for Apple silicon / Intel)
- **Disk**: ~400MB (single 382MB binary)
- **Permissions**: no admin rights
- **Required**: a ChatGPT account (Plus/Pro/Team) or an OpenAI API key

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **Codex** → Install
2. The single binary downloads (CN gateways auto-fallback), is hash-verified and placed in your user folder (macOS: the app folder at `/Applications/Codex`)
3. Open a terminal (Windows: PowerShell or Windows Terminal; macOS: Terminal)

## Manual install
- **Windows**: download `codex-x86_64-pc-windows-msvc.exe` from GitHub Releases, rename to `codex.exe` and keep it anywhere (e.g. `%LOCALAPPDATA%\Programs\Codex\`).
- **macOS**: download the dmg for your chip (arm64 = Apple silicon, x64 = Intel), open it and copy its contents into `/Applications/Codex` (that is where the AiBOX route puts it); run it as `/Applications/Codex/codex`.

## Configure (make it actually work)
1. Run `codex login` in a terminal and sign in with your ChatGPT account (or configure an API key) — Windows: `codex.exe login`; macOS: `/Applications/Codex/codex login`
2. **Credentials stay on this machine** (`~/.codex/`) — neither AiBOX nor Codex uploads them

## Verify success
From a project folder run `codex "write a hello world and run it"` (Windows: `codex.exe`; macOS: `/Applications/Codex/codex`). If it edits code, executes commands and reports back, you're done.

## Troubleshooting
- **'codex' is not recognized**: use the full path (Windows `%LOCALAPPDATA%\Programs\Codex\codex.exe`, macOS `/Applications/Codex/codex`), or add the folder to PATH
- **Login fails**: check that chatgpt.com / api.openai.com are reachable
- **Slow from CN**: ChatGPT login and the API need a directly reachable network

## Uninstall
Delete the install folder (Windows `%LOCALAPPDATA%\Programs\Codex`; macOS `/Applications/Codex`) and `~/.codex` (the latter holds your login token — remove it to clear credentials).
