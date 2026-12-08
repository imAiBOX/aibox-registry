# Meetily 安装指南

## 开始之前
- **系统**：Windows 10/11 x64——官方打包的 Whisper 版本要求 CPU 支持 **AVX2**（不要求 AVX-512）；macOS **仅 Apple 芯片**（v0.5.0 没有 Intel dmg，Linux 只能源码编译）
- **磁盘**：应用 40–48MB，另外首次使用会下载 Whisper 模型，加上你自己的录音
- **核心功能不要账号、不要 key**：录音与转写全在本机完成。摘要需要本地 **Ollama** 模型（推荐，不需要 key）或一个 OpenAI 兼容的 key
- **macOS 权限**：**麦克风** + **屏幕与系统音频录制**——第二个不授权，Meetily 只能听到你说话、听不到其他人

## 用 AiBOX 安装（推荐）
1. 打开 AiBOX → 应用列表 → **Meetily** → 安装
2. AiBOX 自动选最快通道下载（国内网关自动回退）并校验哈希
3. 从开始菜单（Windows）或 /Applications（macOS）启动

## 手动安装
- **Windows**：在 GitHub Releases 下载 `meetily_0.5.0_x64-setup.exe` 运行（装到用户目录，不弹 UAC；也提供 `.msi`）
- **macOS**：下载 `meetily_0.5.0_aarch64.dmg`（Apple 芯片），打开后把 **Meetily** 拖进 /Applications
  - 上游是 ad-hoc 签名，Gatekeeper 拦的话：在应用上右键 →**打开**→**打开**，或终端执行 `xattr -dr com.apple.quarantine /Applications/meetily.app`

## 配置
1. 首次启动会提示下载 Whisper 转写模型，等它下完再去开会
2. macOS：在「系统设置 → 隐私与安全性」里允许**麦克风**与**屏幕与系统音频录制**，然后重启 Meetily
3. **本地摘要（免费，推荐）**：先在 AiBOX 里装 **Ollama**，拉一个模型（如 `llama3.1:8b`；中文可用 `qwen2.5:7b`），然后在 Meetily 的摘要设置里选这个模型——它默认连 `http://localhost:11434`
4. **云端摘要（可选）**：设置 → 摘要服务商 → OpenAI 兼容，base URL 填 `https://api.tokenshubs.com/v1`，粘贴 `sk-TH-…`（TokensHubs：注册、充值、点 New key）。上游还支持 Claude / Groq / OpenRouter。注意只发送转写文字，音频永远不上传

## 验证是否成功
录一段 30 秒测试：开始录音、说几句、停止。转写应该在录音过程中就出现；点「生成摘要」应能得到要点。重启应用后再打开这条会议，确认本地数据库读写正常。

## 常见问题
- **老 CPU 上应用一启动就退出**：官方 Whisper 版本需要 AVX2，除了自己源码编译没有别的办法
- **只转写了你自己的声音**：macOS 的「屏幕与系统音频录制」权限没给——那才是录制对方声音的通道
- **摘要空白或报错**：还没配摘要模型——装 Ollama 并拉模型，或填云端 key；只开录音是不会自动出纪要的
- **第一次转写很慢**：模型还在下载，或你的机器内存对所选模型偏小
- **Intel Mac**：这个版本没有官方安装包

## 卸载
Windows：设置 → 应用 → Meetily（卸载器在 `%LOCALAPPDATA%\meetily`）。macOS：退出应用，把 /Applications 里的 meetily.app 拖进废纸篓。
会议、转写文本与纪要在 `%APPDATA%\com.meetily.ai`（Windows）或 `~/Library/Application Support/com.meetily.ai`（macOS）下的本地 SQLite 数据库里——**这个目录是你会议档案的唯一一份，删任何东西之前先备份。** AiBOX → 管理 → 卸载会自动备份。
