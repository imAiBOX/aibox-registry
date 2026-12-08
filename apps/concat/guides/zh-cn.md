# Concat 安装指南

## 开始之前
- **系统**：Windows 10/11 x64（Inno Setup 安装包，不需要管理员），或 macOS（Intel 与 Apple 芯片各一个 dmg）
- **磁盘**：应用 83–115MB，另外首次要在应用内下载 AI 模型（字幕 / 人声分离 / 文字转语音 / 抠像，体积在应用内可见）
- **不要账号、没有水印、不需要 key**：剪辑与 AI 处理都在本机完成，素材不会上传
- **安装包未签名——第一次打开会有一次系统警告**（见下一节）。这是上游的现状，不是下载失败：仓库里的 CODE_SIGNING.md 说明了为什么 Windows 包暂时不签名

## 一次性「未签名」处理
- **Windows（SmartScreen）**：出现蓝色「Windows 已保护你的电脑」→ 点**更多信息**→**仍要运行**。用 AiBOX 静默安装不会弹这个框；手动装才会遇到
- **macOS（Gatekeeper）**：提示「无法打开 Concat.app，因为无法验证开发者」→ 在应用上右键 →**打开**→**打开**；或者终端执行一次：
  `xattr -dr com.apple.quarantine /Applications/Concat.app`

## 用 AiBOX 安装（推荐）
1. 打开 AiBOX → 应用列表 → **Concat** → 安装
2. AiBOX 自动选最快通道下载（国内网关自动回退），校验哈希后静默安装（`/VERYSILENT`，装到 `%LOCALAPPDATA%\Programs\Concat`），macOS 则把 Concat.app 拷进 /Applications
3. 装完从开始菜单（Windows）或 /Applications（macOS）启动

## 手动安装
- **Windows**：在 GitHub Releases 下载 `Concat-0.2.13-windows-x86_64-setup.exe` 运行（装到用户目录，不弹 UAC；也提供 `.msi`）
- **macOS**：Apple 芯片下 `Concat-0.2.13-macos-arm64.dmg`，Intel 下 `Concat-0.2.13-macos-x86_64.dmg`，打开后把 **Concat** 拖进 /Applications

## 配置
1. 首次启动先打开**设置 → AI 模型**，把要用的模型下下来（字幕、人声分离、TTS、抠像）。只需下载一次，之后离线可用
2. **设置 → 通用**：选好字幕识别语言；排查问题时才把日志级别调到 Debug
3. 导入素材拖到时间线，用法和常见剪辑软件一致：「生成字幕」自动上字幕，「分离人声」把说话与背景音乐拆开

## 验证是否成功
导入一段短片，生成字幕，导出一个 1080p 文件。字幕跟得上声音、导出没有水印，就说明一切正常。

## 常见问题
- **SmartScreen / Gatekeeper 不让打开**：按上面「一次性『未签名』处理」那节操作
- **窗口变成彩色方块（显卡驱动问题）**：Windows 从开始菜单启动「Concat (safe graphics)」，或执行 `concat --software`；也可以在设置 → 通用里关掉「用 GPU 绘制」
- **模型下载失败**：回到设置 → AI 模型重试；代理/网络把模型站点挡住就会一直卡住
- **日志**：设置 → 关于 → 显示日志。Windows 在 `%LOCALAPPDATA%\app.concat.editor\logs`，macOS 在 `~/Library/Application Support/app.concat.editor/logs`（保留最近十个；`CONCAT_LOG=debug` 可提高日志级别）

## 卸载
Windows：设置 → 应用 → Concat（或运行 `%LOCALAPPDATA%\Programs\Concat` 里的卸载器）。macOS：退出 Concat，把 /Applications 里的 Concat.app 拖进废纸篓。
工程、设置、日志与下载好的模型都在 `%LOCALAPPDATA%\app.concat.editor`（Windows）或 `~/Library/Application Support/app.concat.editor`（macOS）——**删掉这个目录工程和模型就没了，建议先备份**。AiBOX → 管理 → 卸载会自动备份。
