# Upscayl install guide (blurry photo → sharp, in one click)

## What it does
Upscayl enlarges an image 2x / 3x / 4x and rebuilds the detail instead of just stretching pixels. Everything runs on your own machine: no account, no API key, no upload — the models ship inside the app.

## Before you start
- **OS**: Windows 10/11 x64, or macOS 12+ (the dmg is a universal build: Apple silicon and Intel both work)
- **Disk**: ~1.2GB (Windows installer 249MB + installed program; macOS dmg 367MB)
- **GPU**: a modern graphics driver (Vulkan) makes this fast. If the graphics driver is very old, upscaling can fail with an error instead of running — update the driver first. There is no cloud fallback: the work happens on your GPU/CPU.
- **Permissions**: the Windows installer installs machine-wide and therefore asks for administrator rights; macOS installs into /Applications without admin.

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **Upscayl** → Install
2. The installer is verified against the recorded hash and downloaded through the fastest reachable channel (CN gateways fall back automatically)
3. Launch Upscayl from the Start menu (Windows) or from Applications (macOS)
4. Important: **you do not install anything else afterwards** — the models are already inside the app

## Manual install
- **Windows**: download `upscayl-2.15.0-win.exe` from GitHub Releases, run it, and confirm the administrator prompt (it installs to `C:\Program Files\Upscayl`). The installer lets you change the folder; keep the default if you are unsure.
- **macOS**: download `upscayl-2.15.0-mac.dmg`, open it, and drag **Upscayl.app** into Applications

## Do the first upscale (30 seconds)
1. Click **SELECT IMAGE** and pick a photo (a small or blurry one works well for a first test)
2. Click **SELECT FOLDER** and pick an empty folder — results are written there, the original is never overwritten
3. Model: keep **Upscayl Standard** for a first try; **UltraSharp** adds detail on real photos, **Remacri** suits textures and artwork
4. Scale: 2x is a safe start on a laptop
5. Click **UPSCAYL** and wait — the progress bar stays on the image until it finishes

## Verify success
Open the output folder: there is a new file with the same name plus a scale suffix (for example `photo_upscayl_4x.png`). Zoom in — edges should be smoother than the original, not just bigger.

## Troubleshooting
- **"Error" right after clicking Upscayl**: almost always the graphics driver. Update the GPU driver (Windows: the vendor's own updater; macOS: system update), then retry.
- **Very slow / fan spins up**: that is the GPU working. Start with 2x and smaller images.
- **Nothing appears in the output folder**: the output folder was not selected — pick it again and re-run.
- **The app is old (v2.15.0 from 2024)**: correct, upstream has not shipped a newer release since December 2024 even though development continues. This build is stable and fully usable; AiBOX will offer a newer build as soon as one is published.
- **Windows shows an unknown publisher**: the installer is unsigned upstream; the AiBOX route verifies the file hash before running it.

## Uninstall
- **Windows**: Apps settings → Upscayl → Uninstall (administrator prompt), then delete `%APPDATA%\upscayl` if you also want the settings gone. Anything you copied into `C:\Program Files\Upscayl`'s models folder goes with the uninstall — back it up first.
- **macOS**: quit Upscayl, drag **Upscayl.app** from Applications to the Trash, then delete `~/Library/Application Support/upscayl`.
- AiBOX → Manage → Uninstall backs up the data folder automatically before removing anything.
