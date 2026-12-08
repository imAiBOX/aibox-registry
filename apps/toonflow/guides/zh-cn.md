# Toonflow 安装教程

## 准备
- **系统**：Windows 10/11 x64，或 **macOS 14+**（Apple 芯片与 Intel 的 pkg 分开）
- **磁盘**：安装包约 40MB，另外生成的图片/视频和下载的运行时可能要几个 GB
- **权限**：Windows 用户级安装、不弹管理员；macOS 的 pkg 有个 preinstall 脚本，可能要输入管理员密码，而且**必须在已登录的桌面会话里装**（远程/无人值守时上游会提示「请登录 Mac 桌面后重新安装 Toonflow」）
- **必配**：至少一个模型提供方——不配它出不了任何内容（见下面的配置）
- **网络**：调用在线模型、以及应用内下载运行时都需要联网

## 用 AiBOX 安装（推荐）
1. 打开 AiBOX → 目录找到 **Toonflow** → 点「安装」
2. 下载安装包 / pkg（国内自动走加速通道，哈希校验通过后才会执行）
3. 从开始菜单 / 应用程序启动 Toonflow

## 手动安装
- **Windows**：从 GitHub Releases 下载 `toonflow-2.0.12-Setup.exe`，双击安装（用户级，装在 `%LOCALAPPDATA%\local.toonflow.desktop\stable`）
- **macOS**：Apple 芯片下 `toonflow-2.0.12-macos-arm64.pkg`、Intel 下 `toonflow-2.0.12-macos-x64.pkg`，双击安装——上游只发 pkg，没有 dmg

## 配置（必须做）
1. 打开模型设置，添加提供方：
   - **OpenAI 兼容（一个 key 通吃）**：粘贴 key；走第三方网关（例如 TokensHubs）时把 base URL 填成它的 `/v1` 地址。剧本、分镜这类文字活都靠它。
   - **内置的图片/视频提供方**（Seedance、Seedream、MiniMax、Wan）：每个都要去对应厂商开账号、拿自己的 key。
   - **本地文本模型**：把 `http://127.0.0.1:11434` 当成 OpenAI 兼容接口加上（免费、离线、不用 key）。本地模型只能干文字活，出图/出片还得靠在线提供方或 ComfyUI。
2. **接 ComfyUI**（可选）：如果本机跑着 ComfyUI，把它的地址填进 Toonflow（默认 `http://127.0.0.1:8188`），它就会拿你的工作流当出图后端——这样不需要图片 API 的 key。
3. key 只留在本机——AiBOX 不会把它写到磁盘上。

## 验证成功
新建一个项目，让它写一小段剧本，再生成一张图。文字通了 → 剧本能出来；图片通了 → 分镜里出现缩略图。哪一步报错，就是对应的提供方（文字 / 图片）没配好。

## 常见问题
- **Windows 打开是白屏**：缺 WebView2，装一下 Evergreen WebView2 Runtime（Win11 和新版 Win10 自带）
- **macOS 装不上**：需要 macOS 14 或更高
- **提示「请登录 Mac 桌面后重新安装 Toonflow」**：pkg 的 preinstall 需要交互式桌面会话——直接在那台 Mac 上登录后重装，别用 SSH
- **剧本生成失败**：没有文字提供方、key 没余额，或 base URL 少了 `/v1`
- **图片生成失败**：图片提供方没配，或者 ComfyUI 没启动
- **生成很慢**：在线图片模型要排队，草稿阶段把分辨率/步数调低

## 卸载
Windows：设置 → 应用 → 卸载（用户级安装，目录 `%LOCALAPPDATA%\local.toonflow.desktop\stable`）。macOS：退出应用后，把 toonflow.app 从「应用程序」（或 `~/Applications`）拖到废纸篓。
项目工程、生成的分镜/图片/视频、下载的运行时和模型设置都在安装根目录的数据文件夹里（Windows `%LOCALAPPDATA%\local.toonflow.desktop\stable`；macOS 在 app bundle 旁边）——**删了就没了，运行时和模型还得重新下载，请先备份**。走 AiBOX → 管理 → 卸载会自动备份。
