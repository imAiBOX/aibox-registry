# Buzz 安装与配置指南

一句话：**Buzz 用本地 Whisper 把音频/视频转成文字**——会议录音、播客、课程视频离线生成可搜索的文字稿与字幕（TXT / SRT / VTT），媒体文件不离开本机。

## 你能得到什么
- 本机离线转写与翻译（支持 Whisper / Faster Whisper / Whisper.cpp）
- 导入音视频文件，导出 TXT / SRT / VTT 字幕
- 不需要 API Key；模型下载一次后可断网使用

## 开始前准备
- **Windows** 或 **macOS**（Apple Silicon 或 Intel）。Windows 安装包由三个文件组成（exe + 两个 .bin 分卷），AiBOX 会自动下载并准备齐全。
- 预留几 GB 磁盘空间放 Whisper 模型（先用 tiny/base；更大的模型占更多磁盘和内存）
- 首次打开是未签名应用：**macOS** 若被 Gatekeeper 拦住，到 系统设置 → 隐私与安全性 → 仍要打开；**Windows** SmartScreen 选“更多信息 → 仍要运行”

## 安装
### 路线 A：用 AiBOX 安装（推荐）
1. 打开 AiBOX → 应用目录 → **Buzz** → **安装**
2. AiBOX 校验 Windows 的 exe + 两个 .bin 分卷（或 macOS 的 .dmg）的 sha256，按原文件名暂存后静默安装
3. 开始菜单出现 Buzz（macOS 为 /Applications/Buzz.app）

### 路线 B：手动安装
- 到 GitHub Releases 下载发布文件：Windows 必须把 **三个文件**（Buzz-1.4.5-windows.exe 与两个 .bin）放在同一个文件夹再运行 exe；macOS 挂载对应 .dmg 后把 Buzz.app 拷到 /Applications
- 官方备用下载：SourceForge 镜像（同一版本）

## 配置与转写
1. 打开 Buzz → 偏好设置 → 选择 Whisper 模型，在应用内下载一次
2. 选择任务（转写 / 翻译）与语言
3. 把音频或视频拖进窗口 → 开始 → 查看文字稿
4. 文件 → 导出 TXT / SRT / VTT

## 验证
1. Buzz 窗口能打开，偏好设置能列出模型
2. 转写一段 10 秒测试音频，确认文字出现且能导出
3. 可选命令行检查：

```powershell
# Windows PowerShell
(Get-Item (Join-Path $env:LOCALAPPDATA 'Programs/Buzz/Buzz.exe')).VersionInfo.ProductVersion
```

```bash
# macOS
defaults read /Applications/Buzz.app/Contents/Info.plist CFBundleShortVersionString
```

## 常见问题
- **Windows 安装器提示缺 .bin**：三个文件必须在同一个文件夹并保持原文件名（用 AiBOX 会自动处理好）
- **转写太慢**：换小模型（tiny/base），或在偏好设置里开启可用的 GPU 加速
- **模型下载失败**：在偏好设置里重试；模型体积较大，注意磁盘空间与网络/代理
- **隐私**：音频只在本机处理；除非你主动配置云端模型，否则不会上传

## 卸载
- **Windows**：设置 → 应用 → Buzz → 卸载（或运行 %LOCALAPPDATA%\Programs\Buzz 下的卸载程序）
- **macOS**：把 /Applications/Buzz.app 拖到废纸篓
- Whisper 模型与设置可能仍留在磁盘（可达数 GB），不需要请手动清理

更多：[Buzz GitHub](https://github.com/chidiwilliams/buzz)
