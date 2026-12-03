# DeepChat 安装与使用教程

一句话：**DeepChat（GitHub 6.4k+ Star，Apache-2.0）是开源「本地优先」的 AI 智能体桌面客户端**：
一个应用同时接 OpenAI / Anthropic / 谷歌与本地 Ollama 模型，带 MCP、技能（Skills）、
可回溯会话，还能把 Telegram / 飞书 / Discord 接进来远程遥控——密钥只留在你自己电脑上。

## 你将得到

- 一个客户端管多家模型：云端 Key 与本地 Ollama 同时在线，随时切换
- 智能体能力：MCP 工具、可安装/导入导出的技能（Skills）、ACP 智能体接入
- 会话可回溯：上下文、工具调用、请求结果都能翻查（Tape 理念）
- 隐私友好：数据本地存储、支持网络代理；Apache-2.0 许可可商用
- 想一个 key 通吃就用 **TokensHubs（主推）**：OpenAI 兼容中继，base_url `https://api.tokenshubs.com/v1`

## 准备（2 分钟）

- **Windows 10/11（x64 或 ARM64）** 或 **macOS（Intel / Apple Silicon 各有安装包）**
- Windows 需要 **Microsoft Visual C++ Redistributable**（多数 Win10/11 已自带；缺了安装器会提示下载）
- 磁盘留 1 GB 以上；模型走云端或本地 Ollama，按需再装
- 不需要：Python、Node、Docker

## 安装

### 路线 A：用 AiBOX 安装（推荐）

1. 打开 AiBOX → 应用目录 → **DeepChat** → 点「安装」
2. AiBOX 下载官方安装包（sha256 取自 GitHub 官方摘要，国内自动走加速通道）：
   - Windows：官方静默参数 `/S`，装到 `%LOCALAPPDATA%\Programs\DeepChat`（当前用户，零提权）
   - macOS：按机型选 Intel/Apple Silicon dmg，挂载后拷入 `/Applications`

### 路线 B：手动安装（官方渠道）

- **Windows**：到 [GitHub Releases](https://github.com/ThinkInAIXYZ/deepchat/releases) 下载
  `DeepChat-<版本>-windows-x64.exe`（ARM64 选 `-windows-arm64.exe`），双击安装即可；
  静默安装：

```powershell
.\DeepChat-1.1.4-windows-x64.exe /S
```

- **macOS**：下载 `DeepChat-<版本>-mac-arm64.dmg`（M 系列）或 `-mac-x64.dmg`（Intel），
  打开后把 DeepChat 拖进 Applications

## 配置（连一个模型）

1. 首次启动 → 设置图标 → **Model Providers（模型服务商）**
2. 任选其一：
   - **一个 key 通吃（主推）**：用 **TokensHubs**——打开 tokenshubs.com/login 注册或登录 →
     Recharge 页充值（USDT-TRC20/微信/支付宝）→ API keys 页点「New key」，复制 `sk-TH-` 开头的 key；
     在 DeepChat 里按 **OpenAI 兼容自定义服务商**添加，base_url 填 `https://api.tokenshubs.com/v1`
   - **OpenRouter**：openrouter.ai/keys 申请 `sk-or-v1-…` key，同样按 OpenAI 兼容接入
     （base_url `https://openrouter.ai/api/v1`）
   - **官方直连**：OpenAI / Anthropic / 谷歌 各自申请 Key 粘贴
   - **本地免费**：先用 AiBOX 装好 Ollama → Model Providers 里选 Ollama → 挑模型
3. 回到对话页选个模型，发一句话能正常回复 = 配置成功

## 验证：怎样算成功

1. 应用能打开，设置里能看到 Model Providers 列表
2. 任一服务商状态为已连接、对话能正常回复 = Key 配置成功
3. （可选）设置里试一次 MCP / 技能安装，能列出工具 = 智能体能力就绪

## 常见问题

- **安装时提示要装 Visual C++ Redistributable**：点「是」让它下载安装（需联网到 aka.ms），
  或先手动装好 [VC++ 运行库](https://learn.microsoft.com/zh-cn/cpp/windows/latest-supported-vc-redist) 再重装
- **下载慢 / 卡住**：AiBOX 会自动换国内加速通道；手动安装可换 gh-proxy 镜像前缀重下
- **模型回复报 401/403**：Key 填错或服务商选错协议——确认 base_url 与 key 属于同一家
- **想换数据目录 / 备份**：会话与设置在数据目录（见下），整个拷走即可
- **升级**：下载新版安装包覆盖安装（AiBOX 里直接点升级），会话与设置保留

## 卸载

- **Windows**：设置 → 应用 → DeepChat → 卸载
- **macOS**：退出后把 DeepChat.app 移到废纸篓
- ⚠️ 会话历史、技能与模型配置在数据目录——**删除前先备份**：
  Windows `%APPDATA%\DeepChat`，macOS `~/Library/Application Support/DeepChat`

更多：[项目主页](https://deepchatai.cn/) · [README](https://github.com/ThinkInAIXYZ/deepchat#readme) · [Release 下载](https://github.com/ThinkInAIXYZ/deepchat/releases)
