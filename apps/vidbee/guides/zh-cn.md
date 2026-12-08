# VidBee 安装教程

## 准备
- **系统**：Windows 10/11 x64，或 macOS 12+（Apple 芯片与 Intel 分开打包）
- **磁盘**：安装包约 240MB，另外下载语音模型后要 1–3GB
- **权限**：全程免管理员，用户级安装（Windows `%LOCALAPPDATA%\Programs`、macOS `/Applications`）
- **网络**：只在抓取网络视频、以及首次下载语音模型时需要；转写本身是离线的
- **可选**：模型提供方——本机 Ollama 免 key，任意 OpenAI 兼容 key 也行

## 用 AiBOX 安装（推荐）
1. 打开 AiBOX → 目录找到 **VidBee** → 点「安装」
2. 下载安装包（国内自动走加速通道，哈希校验通过后才会执行）
3. 从开始菜单 / 应用程序启动 VidBee

## 手动安装
- **Windows**：从 GitHub Releases 下载 `vidbee-2.6.0-setup.exe`，双击安装（用户级，不弹管理员）。绿色版 exe 也能用，但没有卸载项
- **macOS**：Apple 芯片下 `vidbee-2.6.0-arm64.dmg`、Intel 下 `vidbee-2.6.0-x64.dmg`，打开后把 VidBee.app 拖进「应用程序」

## 首次启动
第一次转写时会下载你选的那个语音模型（几百 MB 到 2GB 左右），存在应用数据目录。之后转写完全在本机跑、可离线，不上传任何内容。

## 配置（只有摘要是可选的）
1. 转写、时间轴、说话人标注不需要任何配置就能用
2. 想要**摘要和对内容提问**：本地——装 Ollama 并让 VidBee 指向 `http://127.0.0.1:11434`（免费、离线、不用 key）；云端——粘贴 OpenAI 兼容 key，走第三方网关（例如 TokensHubs：一个 key 通吃所有模型）时把 base URL 填成它的 `/v1` 地址
3. key 只留在本机——AiBOX 不会把它写到磁盘上

## 验证成功
粘一个短视频链接转写，能看到带时间戳的文字就说明链路通了；再让它总结一下——配了 Ollama 或 key 会出摘要，没配也照样保留转写文本。

## 常见问题
- **视频下载失败**：多数站点需要新版 yt-dlp 或 Cookie——更新 VidBee，或者自己下好文件再导入
- **语音模型下载卡住**：网络问题，换网络重试（会从缓存续传）
- **没有摘要**：没配模型提供方，或者 Ollama 没启动
- **macOS 提示无法打开**：右键 → 打开一次，或在「系统设置 → 隐私与安全性」里放行
- **转写很慢**：换个小模型；长文件就算机器快也要几分钟

## 卸载
Windows：设置 → 应用 → 卸载（用户级安装，默认目录 `%LOCALAPPDATA%\Programs\VidBee`）。macOS：退出应用后，把 VidBee.app 从「应用程序」拖到废纸篓。
转写结果、设置和下载的语音模型都在数据目录（Windows `%APPDATA%\vidbee`、macOS `~/Library/Application Support/vidbee`）——**删了就没了，模型还得重新下载，请先备份**。你自己目录里保存的视频不会被删。走 AiBOX → 管理 → 卸载会自动备份。
