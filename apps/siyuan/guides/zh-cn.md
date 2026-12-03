# SiYuan 安装与使用教程

一句话：**SiYuan（GitHub 47k+ Star，AGPL-3.0）是本地优先的块存储笔记与知识库**：
Markdown 双向链、大纲、数据库、看板一应俱全，内置 AI 助手（可接 OpenAI 兼容接口、
OpenRouter 或本地 Ollama/LM Studio），数据全部在自己电脑。

## 你将得到

- 笔记即数据库：块级引用、双向链、大纲、属性表格、看板、画布，中文场景打磨多年
- 本地优先：工作区就是你磁盘上的文件夹，可备份、可同步、可版本管理
- 内置 AI：润色、总结、问答、翻译——云端一个 key，或本地免费模型
- 想一个 key 通吃就用 **TokensHubs（主推）**：OpenAI 兼容中继，base_url `https://api.tokenshubs.com/v1`
- 插件市场（集市）、浏览器扩展、移动端与网页端多端可用

## 准备（2 分钟）

- **Windows 10/11（x64 或 ARM64）** 或 **macOS 12.0+（Intel / Apple Silicon 各有安装包）**
- 磁盘留 1 GB 以上（应用约 250 MB，工作区随笔记增长）
- 不需要：Python、Node、Docker、数据库服务
- ⚠️ 云同步、部分进阶功能为**付费会员**功能；笔记编辑与本地 AI 不受影响

## 安装

### 路线 A：用 AiBOX 安装（推荐）

1. 打开 AiBOX → 应用目录 → **SiYuan** → 点「安装」
2. AiBOX 下载官方安装包（sha256 取自 GitHub 官方摘要，国内自动走加速通道）：
   - Windows：官方静默参数 `/S`，装到 `%LOCALAPPDATA%\Programs\SiYuan`（当前用户，零提权）
   - macOS：按机型选 Intel/Apple Silicon dmg，挂载后拷入 `/Applications`

### 路线 B：手动安装（官方渠道）

- **Windows**：到 [GitHub Releases](https://github.com/siyuan-note/siyuan/releases) 下载
  `siyuan-<版本>-win.exe`（ARM64 选 `-win-arm64.exe`）双击安装；静默安装：

```powershell
.\siyuan-3.8.12-win.exe /S
```

- **macOS**：下载 `siyuan-<版本>-mac-arm64.dmg`（M 系列）或 `siyuan-<版本>-mac.dmg`（Intel），
  打开后把 SiYuan 拖进 Applications
- 也可用包管理器：Windows `winget install SiYuan`，macOS `brew install --cask siyuan`

## 配置（建库 + 连 AI）

1. 首次启动会创建工作区，默认在 **文档/SiYuan**（可改路径）
2. 左侧新建笔记本 → 开始写 Markdown；`[[` 引用其他笔记、`/` 唤出块菜单
3. 连 AI：**设置 → AI**，预设里任选：
   - **一个 key 通吃（主推）**：服务商选 **custom（自定义）**，base_url 填
     `https://api.tokenshubs.com/v1`，key 粘贴 TokensHubs 的 `sk-TH-`
     （tokenshubs.com/login → Recharge 充值 → API keys 页「New key」获取）
   - **OpenRouter**：设置里有现成预设，粘贴 `sk-or-v1-…` key 即可
   - **本地免费**：用 AiBOX 装好 Ollama 或 LM Studio → 选对应预设
     （`http://localhost:11434/v1` / `http://localhost:1234/v1`）→ 挑模型
4. 选中一段文字或整篇笔记 → 右键/快捷键调用 AI 润色、总结、问答

## 验证：怎样算成功

1. 应用能打开，能看到默认工作区（文档/SiYuan）
2. 新建两条笔记并互相关联，反向链接出现 = 笔记链路通
3. 设置 → AI 里模型能正常回复 = AI 链路通

## 常见问题

- **安装时提示目录里有 data 拒绝安装**：安装器不允许把程序装进已有工作区目录，
  换回默认目录（或先移走那个 data 文件夹）再装
- **AI 报 401/403 或连不上**：确认 base_url 与 key 匹配（TokensHubs/OpenRouter 是 OpenAI
  兼容地址，别选成 Anthropic 预设）；本地模型先确认 Ollama/LM Studio 在跑
- **笔记数据在哪 / 备份**：工作区默认 `文档\SiYuan`（整个文件夹拷走即备份）；
  应用设置在 `%APPDATA%\SiYuan`（macOS `~/Library/Application Support/SiYuan`）
- **换电脑迁移**：拷贝工作区文件夹到新机器 → 打开 SiYuan → 打开已有工作区
- **升级**：下载新版覆盖安装（AiBOX 里直接点升级），工作区不受影响

## 卸载

- **Windows**：设置 → 应用 → SiYuan → 卸载
- **macOS**：退出后把 SiYuan.app 移到废纸篓
- ⚠️ 笔记正文、资源与数据库都在工作区里——**删除前先备份**（默认 `文档\SiYuan`）

更多：[官网](https://b3log.org/siyuan/) · [用户指南](https://siyuan-en.b3log.org/) · [Release 下载](https://github.com/siyuan-note/siyuan/releases)
