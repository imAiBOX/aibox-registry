# Handy 安装指南

## 开始之前
- **系统**：Windows 10/11 x64，或 macOS 12+（Intel 与 Apple 芯片各一个 dmg，AiBOX 会自动选对）
- **磁盘**：应用本身 ~30MB，**外加语音模型**：默认 Whisper Small 约 487MB（Turbo 约 1.6GB，Parakeet V3 约 731MB）
- **权限**：Windows 不需要管理员（装在用户目录）。macOS 必须授权**麦克风**与**辅助功能**（有的系统还要「输入监控」），否则它没法往别的软件里打字
- **不要账号、不要 API key**：转写完全在本机离线完成

## 用 AiBOX 安装（推荐）
1. 打开 AiBOX → 应用列表 → **Handy** → 安装
2. AiBOX 自动走最快通道下载（国内网关自动回退）并校验哈希
3. 装完从开始菜单（Windows）或 /Applications（macOS）启动

## 手动安装
- **Windows**：在 GitHub Releases 下载 `Handy_0.10.3_x64-setup.exe` 直接运行（装到用户目录，不弹 UAC）
- **macOS**：按芯片下载 dmg（Apple 芯片用 `_aarch64.dmg`，Intel 用 `_x64.dmg`），打开后把 **Handy** 拖进 /Applications

## 配置（关键几步）
1. 首次启动会在后台下载 **Whisper Small**（约 487MB），正常网络一两分钟；等到「设置 → 模型」里显示已下载再做第一次听写
2. **网络受限 / 墙内下不动模型？** Handy README 专门写了手动安装法：
   - 自己按 README 里的官方链接下载模型文件（Whisper 的 `.bin` GGML，或 Parakeet 的 `.gguf`）
   - 建好 models 目录 —— Windows：`%APPDATA%\com.pais.handy\models`；macOS：`~/Library/Application Support/com.pais.handy/models`
   - 文件**不要改名**直接放进去，重启 Handy，然后看「设置 → 模型」：应显示为已下载
   - Handy 也会自动识别共享的 Hugging Face 缓存（`~/.cache/huggingface/hub`）里已有的模型
3. 仅 macOS：在「系统设置 → 隐私与安全性」里允许**麦克风**与**辅助功能**；如果授权弹窗一直没出现，把 Handy 从列表里删掉再重新启动
4. 打开「设置 → 快捷键」记住说话快捷键；语言可选（Parakeet 支持自动识别）

## 验证是否成功
点进任意输入框（浏览器、编辑器、聊天窗口），按住快捷键说一句话再松开，文字应该直接出现在光标处。

## 常见问题
- **macOS 上打了快捷键没反应**：基本都是「辅助功能 / 输入监控」没授权，重新授权后重启应用
- **一直卡在下载模型**：走上面的手动放模型目录办法
- **Windows 提示 SmartScreen 拦截**：点「更多信息」→「仍要运行」（安装到用户目录，不需要管理员）
- **识别成别的语言 / 出错字**：在设置里手动指定语言，或换更大的 Whisper 模型

## 卸载
Windows：设置 → 应用 → Handy（卸载器在 `%LOCALAPPDATA%\Handy`）。macOS：退出 Handy，把 /Applications 里的 Handy.app 拖进废纸篓。
听写历史、自定义词典和已下载的模型都在 `%APPDATA%\com.pais.handy`（Windows）或 `~/Library/Application Support/com.pais.handy`（macOS）——**删掉这个目录模型（最大到 1.6GB）和记录就没了，建议先备份**。AiBOX → 管理 → 卸载会自动备份。
