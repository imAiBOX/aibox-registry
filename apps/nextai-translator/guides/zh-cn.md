# NextAI Translator 安装指南

## 开始之前
- **系统**：Windows 10/11 x64，或 macOS **仅 Apple 芯片**——v0.6.80 没有 Intel dmg、也没有 universal 包，Intel Mac 暂时没有官方安装包
- **磁盘**：Windows 约 16MB / macOS 约 22MB
- **必须有自己的模型 API key**：应用能打开，但不配模型的话翻译是没有结果的。这正是 AiBOX「一个 key 通吃」最划算的场景——任何 OpenAI 兼容的 key 都能用
- **不需要管理员**：Windows 装在用户目录，macOS 直接把应用放进 /Applications

## 用 AiBOX 安装（推荐）
1. 打开 AiBOX → 应用列表 → **NextAI Translator** → 安装
2. AiBOX 自动选最快通道下载（国内网关自动回退）并校验哈希
3. 从开始菜单（Windows）或 /Applications（macOS）启动，之后常驻菜单栏 / 托盘

## 手动安装
- **Windows**：在 GitHub Releases 下载 `NextAI.Translator_0.6.80_x64-setup.exe` 运行（装到用户目录，不弹 UAC）
- **macOS**：下载 `NextAI.Translator_0.6.80_aarch64.dmg`（Apple 芯片），打开后把 **NextAI Translator** 拖进 /Applications

## 配置（先准备 key）
1. **推荐 TokensHubs**（一个 key 通吃所有模型、支持人民币充值）：在 tokenshubs.com 注册/登录并充值，然后在 API keys 页面点 **New key**，复制 `sk-TH-…`
   - 应用里：设置 → 服务商 → 选 **OpenAI 兼容（自定义）** → base URL 填 `https://api.tokenshubs.com/v1`，粘贴 key，选模型（如 `gpt-4o-mini`、`gemini-2.5-flash`）
2. **或者 TeamoRouter**（上游内置）：服务商直接选 TeamoRouter，粘贴它的 key
3. **或者 OpenRouter / Azure OpenAI / MiniMax**：同样走 OpenAI 兼容位，只是 base URL 和 key 不同
4. 在设置里配好快捷键：划词翻译、截图 OCR 翻译，以及（如果用）润色/总结的写作快捷键
5. macOS 弹出「辅助功能」授权时要允许，否则快捷键读不到你选中的文字；Windows 划词不需要额外权限，但截图翻译需要屏幕录制权限

## 验证是否成功
在任意软件里选中一句话 → 按快捷键 → 弹出翻译窗口并流式输出。再试一次截图翻译（OCR）。

## 常见问题
- **提示没有 key / 窗口空白**：服务商那一栏没填完——base URL、key、模型名三项都要对
- **401 / 403**：key 没余额，或与 base URL 不匹配；`sk-TH-…` 的 key 只能配 `https://api.tokenshubs.com/v1`
- **macOS 快捷键没反应**：去「系统设置 → 隐私与安全性 → 辅助功能」授权后重启应用
- **找不到模型**：各家网关的模型 id 不一样，按你服务商的模型列表原样填
- **Intel Mac**：没有官方安装包，等上游发布

## 卸载
Windows：设置 → 应用 → NextAI Translator（卸载器在 `%LOCALAPPDATA%\NextAI Translator`）。macOS：退出应用，把 /Applications 里的「NextAI Translator.app」拖进废纸篓。
设置与生词本在 `%APPDATA%\xyz.yetone.apps.openai-translator`（Windows）或 `~/Library/Application Support/xyz.yetone.apps.openai-translator`（macOS；应用的 `config.json` 也在这里，并会从旧的 `openai-translator` 目录迁移）。**删掉就丢生词本，建议先备份。** AiBOX → 管理 → 卸载会自动备份。
