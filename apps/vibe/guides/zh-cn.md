# Vibe 安装与使用教程

一句话：**Vibe（GitHub 8.3k+ Star，MIT）是完全离线的音视频转录桌面应用**：
把音频/视频拖进去，就在你电脑上转成文字（whisper.cpp 引擎，Whisper / Parakeet 等模型），
可导出 SRT/VTT/TXT/PDF/DOCX 等格式，支持批量、网页链接转录与 AI 总结——**媒体文件不出本机**。

## 你将得到

- 离线转写：会议录音、播客、视频字幕，全部本地完成，不上传任何文件
- 多格式导出：SRT / VTT / TXT / HTML / PDF / JSON / DOCX，字幕一步到位
- 批量转录、链接转录（YouTube 等）、实时预览、说话人分离、系统声音/麦克风直录
- AI 加成（可选）：转录摘要、会议纪要、听写润色——本地 Ollama 免费用，或接一个 key
- 想一个 key 通吃就用 **TokensHubs（主推）**：OpenAI 兼容中继，base_url `https://api.tokenshubs.com/v1`

## 准备（2 分钟）

- **Windows 10/11（x64）** 或 **macOS（Intel / Apple Silicon 各有安装包）**
- 磁盘留 2 GB 以上（应用约 45 MB，首次转录要下载所选模型，几 MB～几 GB 不等）
- 需要联网的只有两处：下载安装包、首次下载模型；转录本身可完全离线
- 不需要：Python、Node、Docker、显卡（有 GPU 可在设置里开加速：Windows Vulkan / macOS CoreML）

## 安装

### 路线 A：用 AiBOX 安装（推荐）

1. 打开 AiBOX → 应用目录 → **Vibe** → 点「安装」
2. AiBOX 下载官方安装包（sha256 取自 GitHub 官方摘要，国内自动走加速通道）：
   - Windows：NSIS 静默参数 `/S`，装到 `%LOCALAPPDATA%\vibe`（当前用户，零提权）
   - macOS：按机型选 Intel/Apple Silicon dmg，挂载后拷入 `/Applications`

### 路线 B：手动安装（官方渠道）

- **Windows**：到 [GitHub Releases](https://github.com/thewh1teagle/vibe/releases) 下载
  `vibe_<版本>_x64-setup.exe` 双击安装；静默安装：

```powershell
.\vibe_3.4.0_x64-setup.exe /S
```

- **macOS**：下载 `vibe_<版本>_x64.dmg`（Intel）或 `vibe_<版本>_aarch64.dmg`（M 系列），
  打开后把 vibe 拖进 Applications
- 也可从官网 [thewh1teagle.github.io/vibe](https://thewh1teagle.github.io/vibe/) 下载

## 配置（转录与 AI）

1. 首次启动：选语言 → **下载模型**（推荐先下一个小的试跑，例如 Whisper small/medium）
2. 把音频/视频拖进窗口 → 选模型与语言 → 点转录；完成后右侧就是文字，可一键导出
3. （可选）AI 总结/听写：**Settings → AI**，连接平台三选一：
   - **Ollama（免费）**：先用 AiBOX 装好 Ollama → 平台选 Ollama → 挑模型
   - **OpenAI 兼容（主推）**：平台选 OpenAI → base_url 填 `https://api.tokenshubs.com/v1`，
     key 粘贴 TokensHubs 的 `sk-TH-`（在 tokenshubs.com/login → Recharge 充值 → API keys 页
     「New key」获取）；也可填 OpenRouter 的 `https://openrouter.ai/api/v1` + `sk-or-v1-…`
   - **Claude**：平台选 Claude → 粘贴 Anthropic 官方 key（该平台固定连官方接口）
4. 打开 Summary / Dictation 任务开关，转录完成后自动生成纪要

## 验证：怎样算成功

1. 应用能打开，模型列表能下载
2. 拖一段音频进去转录 → 出文字且能导出 SRT/TXT = 主链路通
3. 配好 AI 连接后点一次总结 → 生成摘要 = AI 链路通

## 常见问题

- **转录很慢 / 没用上显卡**：设置里确认 GPU 后端（Windows Vulkan、macOS CoreML）已开；
  或换更小的模型
- **模型下载失败**：换网络重试；也可在设置里换模型源（支持自定义模型 URL）
- **中文标点/人名不准**：换更大的 Whisper 模型或开「稳定时间戳」模式（更慢但更稳）
- **数据在哪 / 备份**：转录记录与 AI 设置在数据目录（见下），模型文件也在其中，重装可保留
- **升级**：下载新版安装包覆盖安装（AiBOX 里直接点升级），历史与设置保留

## 卸载

- **Windows**：设置 → 应用 → vibe → 卸载
- **macOS**：退出后把 vibe.app 移到废纸篓
- ⚠️ 转录记录、AI 设置与已下载模型在数据目录——**删除前先备份**：
  Windows `%APPDATA%\github.com.thewh1teagle.vibe` 与 `%LOCALAPPDATA%\github.com.thewh1teagle.vibe`，
  macOS `~/Library/Application Support/github.com.thewh1teagle.vibe`

更多：[官网/下载](https://thewh1teagle.github.io/vibe/) · [README](https://github.com/thewh1teagle/vibe#readme) · [文档](https://github.com/thewh1teagle/vibe/tree/main/docs)
