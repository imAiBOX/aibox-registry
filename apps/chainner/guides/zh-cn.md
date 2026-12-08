# chaiNNer 安装教程（手把手版 —— 这个需要一点耐心）

## 先看清楚
chaiNNer 是给进阶用户的「节点式」图像流水线，**不是** Upscayl 那种一键放大：

- 第一次使用处理节点时，它会要求安装 **Python 依赖（PyTorch 等）**，这是**几个 GB** 的下载，网络要好
- 用法是自己搭一条小链（读图 → 放大 → 存图），不是按一个按钮
- 有显卡快很多（Windows 用 NVIDIA CUDA，macOS 用 Apple Metal），纯 CPU 会很慢

如果你只是想「把这张糊图放大」，请用 Upscayl。如果你想「一整个文件夹按我的模型链批量处理」，chaiNNer 才是对的工具。

## 准备
- **系统**：Windows 10/11 x64，或 macOS 11+（dmg 是通用包：Apple 芯片和 Intel 都行）
- **磁盘**：程序约 1.5GB，**另外还要几个 GB** 放 Python 依赖和模型
- **网络**：首次运行必须联网（下依赖 + 下模型），之后可以离线用
- **权限**：Windows 是装到 `%LOCALAPPDATA%\chaiNNer`（当前用户，不弹管理员）；macOS 装进「应用程序」

## 用 AiBOX 安装（推荐）
1. 打开 AiBOX → 目录找到 **chaiNNer** → 点「安装」
2. 下载会做哈希校验，并自动选当前网络最快的通道（国内会切加速通道）
3. Windows：安装器是 Squirrel 打包，装完**可能会自己把 chaiNNer 打开一次** —— 正常现象
4. macOS：chaiNNer.app 会出现在「应用程序」里

## 手动安装
- **Windows**：从 GitHub Releases 下载 `chaiNNer-0.26.1-windows-setup.exe` 并运行，它会装到 `%LOCALAPPDATA%\chaiNNer`（不需要管理员），并在开始菜单建快捷方式。
- **macOS**：下载 `chaiNNer-0.26.1-macos-universal.dmg`，打开后把 **chaiNNer.app** 拖进「应用程序」。如果被 Gatekeeper 拦住，右键点应用 →「打开」。

## 首次运行：先把依赖装上（最关键的一步）
1. 启动 chaiNNer，界面是一个空画布。
2. 第一次添加处理节点时，它会提示 **Python 依赖缺失** 并询问是否安装。点同意，然后等它跑完 —— 这就是那个大下载，中途不要关窗口。
3. 装完后 chaiNNer 会重启后端，节点从灰色/报错变成可用。
4. 如果依赖安装失败（受限网络很常见）：打开应用设置里的依赖管理器重试；换家用网络或加代理通常就能过。

## 第一条流水线（批量放大一个文件夹）
1. 拖出 **Load Image**、**Upscale Image (Models)**、**Save Image** 三个节点，从左到右连起来。
2. 在放大节点点 **Select Model** 下载一个模型，例如 `4x-UltraSharp`（真实照片）或 `2x-RealPLKSR`（快、干净）。
3. 想批量处理整个文件夹：右键 Load Image 节点 → **Convert to iterator**，选输入文件夹；Save Image 里选好输出文件夹。
4. 点 **Run**。进度会按图片走，结果写到输出文件夹。

## 验证成功
Save Image 节点输出的一张图，边缘明显更干净、细节更多；放大节点不再显示「依赖缺失」警告。

## 遇到问题
- **一直提示「依赖缺失」**：上次安装被打断了。打开依赖管理器让它跑完，再重启 chaiNNer。
- **macOS 报「后端起不来」**：应用需要运行自带的 Python；把 chaiNNer.app 放到「应用程序」里再从那儿启动（别在「下载」目录里直接跑）。
- **大图崩 / 内存不足**：关掉其它吃显存的程序，或改用 2x；4K 图跑 4x 很吃显存。
- **特别慢**：你跑在 CPU 上。用依赖管理器装 CUDA/Metal 版 PyTorch（检测到受支持的显卡时它会自动选对 wheel）。
- **模型下载卡住**：OpenModelDB 走普通外网，稍后重试，或手动下载模型文件再从模型选择器里添加。

## 卸载
- **Windows**：在「应用」里卸载 chaiNNer（或直接删 `%LOCALAPPDATA%\chaiNNer`），然后删 `%APPDATA%\chainner` —— Python 环境和模型都在这个目录。
- **macOS**：退出 chaiNNer，把「应用程序」里的 chaiNNer.app 拖进废纸篓，再删 `~/Library/Application Support/chainner`。
- AiBOX →「管理」→ 卸载会先备份数据目录；里面的模型有几个 GB，不需要的话别留备份。
