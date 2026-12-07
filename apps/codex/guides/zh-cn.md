# Codex 安装教程

## 准备
- **系统**：Windows 10/11 x64，或 macOS（Apple 芯片 / Intel 各有专用 dmg）
- **磁盘**：约 400MB（单文件 382MB）
- **权限**：全程免管理员
- **必配**：ChatGPT 账号（Plus/Pro/Team）或 OpenAI API key

## 用 AiBOX 安装（推荐）
1. 打开 AiBOX → 目录找到 **Codex** → 点「安装」
2. 下载单文件（国内自动走加速通道，哈希校验后放进用户目录；macOS 放到 `/Applications/Codex`）
3. 完成后**打开终端**（Windows：PowerShell 或 Windows Terminal；macOS：终端）

## 手动安装
- **Windows**：从 GitHub Releases 下载 `codex-x86_64-pc-windows-msvc.exe`，改名为 `codex.exe` 放到任意目录（如 `%LOCALAPPDATA%\Programs\Codex\`）。
- **macOS**：下载对应芯片的 dmg（arm64 = Apple 芯片，x64 = Intel），打开后把内容拷进 `/Applications/Codex`（AiBOX 走的就是这个位置）；用 `/Applications/Codex/codex` 运行。

## 配置（让它真正干活）
1. 终端里运行 `codex login` —— 按提示用 ChatGPT 账号登录（或配置 API key）；Windows 用 `codex.exe login`，macOS 用 `/Applications/Codex/codex login`
2. **凭据只保存在本机** `~/.codex/`，AiBOX 与 Codex 都不会上传它

## 验证成功
在项目目录运行 `codex "写一个 hello world 并运行"`（Windows：`codex.exe`；macOS：`/Applications/Codex/codex`），看到它自己改代码、执行命令并汇报结果，即安装配置成功。

## 常见问题
- **`codex` 不是内部或外部命令**：用完整路径运行（Windows `%LOCALAPPDATA%\Programs\Codex\codex.exe`，macOS `/Applications/Codex/codex`），或把目录加进 PATH
- **登录失败**：检查网络能否访问 chatgpt.com / api.openai.com
- **国内访问慢**：ChatGPT 登录与 API 需要可直连的网络环境

## 卸载
删除安装目录（Windows `%LOCALAPPDATA%\Programs\Codex`；macOS `/Applications/Codex`）与 `~/.codex`（后者含登录 token，建议删除）。
