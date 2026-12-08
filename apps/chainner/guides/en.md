# chaiNNer install guide (step by step — this one needs patience)

## Read this first
chaiNNer is a professional node-based image pipeline. It is **not** a one-click upscaler like Upscayl:

- the first time you use a processing node it downloads its Python dependencies (PyTorch and friends) — that is a **multi-gigabyte** download, so use a good connection
- you build a small graph (load image → upscale → save image) instead of pressing one button
- a GPU helps a lot (NVIDIA CUDA on Windows, Apple Metal on macOS); on CPU it is slow

If you only want "make this blurry photo bigger", use Upscayl instead. If you want to batch-process a folder with your own model chain, chaiNNer is the right tool.

## Before you start
- **OS**: Windows 10/11 x64, or macOS 11+ (the dmg is universal: Apple silicon and Intel)
- **Disk**: ~1.5GB for the app plus **several GB** for the Python dependencies and models
- **Network**: needed on first run (dependencies + models); afterwards it works offline
- **Permissions**: Windows installs per-user into `%LOCALAPPDATA%\chaiNNer` with no administrator prompt; macOS installs into /Applications

## Install with AiBOX (recommended)
1. Open AiBOX → catalog → **chaiNNer** → Install
2. The download is hash-verified and uses the fastest reachable channel (CN gateways fall back automatically)
3. Windows: the setup is a Squirrel installer and it may **open chaiNNer by itself** when it finishes — that is normal
4. macOS: chaiNNer.app lands in Applications

## Manual install
- **Windows**: download `chaiNNer-0.26.1-windows-setup.exe` from GitHub Releases and run it. It installs under `%LOCALAPPDATA%\chaiNNer` (no admin) and creates a Start-menu shortcut.
- **macOS**: download `chaiNNer-0.26.1-macos-universal.dmg`, open it, drag **chaiNNer.app** into Applications. If Gatekeeper blocks it, right-click the app → Open.

## First run: install the dependencies (the important part)
1. Launch chaiNNer. It opens with an empty canvas.
2. The first time you add a node, chaiNNer tells you the **Python dependencies** are missing and offers to install them. Accept it and let it run — this is the long download. Do not close the window while it works.
3. When it finishes, chaiNNer restarts its backend and the node becomes usable (it turns from red/grey to active).
4. If the dependency install fails (common on restricted networks), open the dependency manager from the app's settings and retry; a proxy/VPN or a normal home connection is usually enough.

## Your first pipeline (batch upscale a folder)
1. Drag in an **Load Image** node, a **Upscale Image (Models)** node and a **Save Image** node, then connect them left to right.
2. On the upscale node click **Select Model** and download one, for example `4x-UltraSharp` (general photos) or `2x-RealPLKSR` (fast, clean).
3. To process a whole folder, right-click the Load Image node → **Convert to iterator**, point it at a folder, and set Save Image to write into an output folder.
4. Press **Run**. The progress shows per image; results appear in the output folder.

## Verify success
One image comes out of the Save Image node with visibly cleaner edges and more detail than the input, and the upscale node no longer shows a dependency warning.

## Troubleshooting
- **"Missing dependencies" keeps coming back**: the install was interrupted. Open the dependency manager, let it finish, then restart chaiNNer.
- **"Failed to start backend" on macOS**: the app must be allowed to run its bundled Python; move chaiNNer.app to /Applications (not a Downloads folder) and launch it from there.
- **Out of memory / crash on big images**: close other GPU apps, or process 2x instead of 4x; large 4x chains on 4K inputs need serious VRAM.
- **Everything is very slow**: you are on CPU. Install the CUDA/Metal build of PyTorch through the dependency manager (it picks the right wheel when a supported GPU is present).
- **Model download stalls**: OpenModelDB is fetched over the normal internet — retry later or download the model file and add it manually from the model selector.

## Uninstall
- **Windows**: remove chaiNNer from Windows Apps settings (or delete `%LOCALAPPDATA%\chaiNNer`), then delete `%APPDATA%\chainner` — that folder holds the Python environment and the models.
- **macOS**: quit chaiNNer, drag chaiNNer.app from Applications to the Trash, then delete `~/Library/Application Support/chainner`.
- AiBOX → Manage → Uninstall backs up the data folder first; the models inside it are several gigabytes, so keep the backup only if you want them.
