# Open WebUI Desktop 安装教程

## 准备
- **系统**：Windows 10/11 x64，或 macOS 12+（Apple 芯片与 Intel 分开打包）
- **磁盘**：应用约 400MB，另外**要给几个 GB** 留给它首次启动时下载的后端运行时和模型
- **权限**：全程免管理员，装在你的用户目录（Windows `%LOCALAPPDATA%\Programs`、macOS `/Applications`）
- **网络**：**首次启动必须联网** —— 先看下一节
- **可选**：模型提供方（本机 Ollama 不需要 key；任意 OpenAI 兼容 key 也行）

## 网络前提（务必先看）
Open WebUI Desktop 是「Electron 外壳 + Open WebUI 服务端」两个部分。**第一次启动**时它会联网把后端装好（自带的 Python 运行时和依赖包），这期间窗口会一直停在「installing backend」。

- 网络慢、不稳、或者被墙，是首次启动失败最常见的原因。
- 国内网络下，这次首启通常需要能访问 `pypi.org` / `github.com` 的代理；或者先在一台有代理的机器装好，再把数据目录拷过来。
- 窗口一闪就没了、或者一直转圈没反应：先换个网络重试，别急着判定「装坏了」。
- 后端装好一次之后就能离线启动，只有用远程模型时才需要再联网。

## 用 AiBOX 安装（推荐）
1. 打开 AiBOX → 目录找到 **Open WebUI Desktop** → 点「安装」
2. 下载安装包（国内自动走加速通道，哈希校验通过后才会执行）
3. 从开始菜单 / 应用程序启动——**这一次运行请保持联网**

## 手动安装
- **Windows**：从 GitHub Releases 下载 `open-webui-x64-setup.exe`，双击安装（用户级，不弹管理员）
- **macOS**：Apple 芯片下 `open-webui-arm64.dmg`、Intel 下 `open-webui-x64.dmg`，打开后把「Open WebUI.app」拖进「应用程序」

## 配置
1. 首启先等后端装完，随后应用会在自己的窗口里打开聊天界面
2. 本地模型：装好 Ollama，在 Open WebUI 的 **设置 → 连接 → Ollama** 里保持 `http://127.0.0.1:11434` —— 不用 key，可离线用
3. 远程模型：**设置 → 连接 → OpenAI API**，粘贴 key；如果走第三方网关（例如 TokensHubs：一个 key 通吃所有模型），把 base URL 填成它的 `/v1` 地址
4. key 只留在本机——AiBOX 不会把它写到磁盘上

## 验证成功
新建对话发一句「你好，简单介绍一下你自己」。能回复就说明后端和模型连接都通了。如果模型列表是空的，就是上面第 2/3 步还没配。

## 常见问题
- **一直卡在 installing backend**：网络问题，挂代理/换网络重试，或先在好网络下装好运行时
- **能打开但没有模型**：还没配提供方（Ollama 没启动，或者没粘 key）
- **识别不到 Ollama**：先启动 Ollama，确认 `http://127.0.0.1:11434` 能应答
- **macOS 提示「应用已损坏」**：dmg 没拷全，重装一次
- **知识库回答不准**：多半是向量模型太小，在管理设置里换个更好的 embedding 模型

## 卸载
Windows：设置 → 应用 → 卸载（用户级安装，默认目录 `%LOCALAPPDATA%\Programs\Open WebUI`）。macOS：退出应用后，把「Open WebUI.app」从「应用程序」拖到废纸篓。
聊天记录、上传的文档、知识库索引和首启下载的后端运行时都在数据目录（Windows `%APPDATA%\open-webui`、macOS `~/Library/Application Support/open-webui`）——**删了就没了，后端还得重新下载，请先备份**。走 AiBOX → 管理 → 卸载会自动备份。
