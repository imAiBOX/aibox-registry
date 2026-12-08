# LocalAI Launcher 安装教程（给别的软件用的本地模型服务）

## 它到底是什么
LocalAI 是一个模型**服务**，不是一个聊天软件。装一次、下一个模型，之后任何支持 OpenAI / Anthropic 接口的工具都能连它 —— 免费、离线、跑在你自己电脑上。Launcher 就是它的桌面外壳：帮你装好服务端、启动/停止它，并打开它的网页界面。

## 准备
- **系统**：Windows 10/11 x64（上游把 Windows 版 launcher 标注为**实验性**），或 Apple 芯片的 macOS —— 上游**没有 Intel Mac 的包**
- **磁盘**：launcher 约 250MB + 服务端二进制，之后每个模型**几个 GB**
- **网络**：首次启动要下载模型服务端；模型也要联网下；真正推理时完全离线
- **内存**：8GB 能跑 3B 模型，16GB 跑 7B 比较舒服
- **权限**：Windows 装到 `%LOCALAPPDATA%\Programs\LocalAI Launcher`（当前用户，不弹管理员）；macOS 装进「应用程序」

## 用 AiBOX 安装（推荐）
1. 打开 AiBOX → 目录找到 **LocalAI Launcher** → 点「安装」
2. 下载会做哈希校验，并自动选当前网络最快的通道
3. 装完从开始菜单（Windows）或「应用程序」（macOS）启动

## 手动安装
- **Windows**：从 GitHub Releases 下载 `LocalAI-Launcher-Setup-x64.exe` 运行（当前用户，不需要管理员）
- **macOS**：下载 `LocalAI.dmg`，打开后把 **LocalAI.app** 拖进「应用程序」

## 第一次启动（等的就是这一步）
1. 打开 launcher。首次运行它会下载 **LocalAI 服务端二进制** —— 让它跑完，界面上有进度。
2. 到模型页面先装一个小模型，例如 `llama-3.2-3b-instruct` 或 `qwen2.5-7b-instruct`。模型从 LocalAI 的模型库拉取，可能好几个 GB。
3. 点 **启动**（Start server）。状态变绿、网页界面按钮变成可点。
4. 打开网页界面 —— 默认地址是 `http://127.0.0.1:8080`。随便发一句话，确认模型能答。

## 让别的软件用上它（这才是重点）
1. 在任意「OpenAI 兼容」工具里把接口地址改成 `http://127.0.0.1:8080/v1`
2. API key：本地服务，随便填一个占位值就行（必填的话填 `local`）
3. 模型名：填你在 launcher 里装的那个模型 id
4. 别的软件用它的时候，launcher 要保持运行（或让服务保持启动状态）

## 验证成功
网页界面能答题；你的另一个工具（Continue、Cursor 或任意聊天客户端）能列出这个模型并正常回复，而且全程没走外网。

## 遇到问题
- **「下载服务端失败」**：网络受限。重试，或开着代理启动 launcher；下载会从它自己的 downloads 目录续传。
- **服务刚起来就停**：通常是端口被占。在 launcher 设置里换个端口再启动。
- **模型下载卡住**：模型库走外网，稍后重试，或导入你已有的 GGUF 文件。
- **回复特别慢**：模型超过本机内存，服务在拿硬盘当内存用。8GB 机器就用 3B 模型。
- **Windows 版不太稳**：上游自己标了实验性。真出问题，`%LOCALAPPDATA%\LocalAI` 里就有服务端、模型和 launcher.json，可以手动把服务端跑起来。
- **Intel Mac**：上游 dmg 不支持（只发 Apple 芯片版）。这种情况用目录里的 Ollama 替代。

## 卸载
- **Windows**：设置 →「应用」→ **LocalAI Launcher** → 卸载（当前用户，不需要管理员）。卸载器**故意保留** `%LOCALAPPDATA%\LocalAI` —— 想连模型、服务端二进制和 `launcher.json` 一起清掉，就手动删这个目录。
- **macOS**：退出 launcher，把「应用程序」里的 **LocalAI.app** 拖进废纸篓，再删 `~/.localai`。
- 模型是最占地方的部分，打算重装的话先挪走。AiBOX →「管理」→ 卸载会先自动备份数据目录。
