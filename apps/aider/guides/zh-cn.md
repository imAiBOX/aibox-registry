# Aider 安装与使用教程

一句话：**Aider（GitHub 5 万+ Star）是住在终端里的 AI 结对程序员**——你用中文/英文描述要改什么，
它直接改你 git 仓库里的文件并自动提交；主流云端模型和本地免费模型都能接。

## 你将得到

- 仓库里的 `aider >` 对话提示符：点名文件、提出修改，改动直接落盘（默认自动提交）
- 支持几乎所有主流大模型：OpenAI、Anthropic、Google、OpenRouter、DeepSeek、Ollama 等（官方 LLM 接入文档）；一个 key 通吃可接 **TokensHubs**（OpenAI 兼容中继：`OPENAI_API_BASE` 指到 `https://api.tokenshubs.com/v1`，key 在 tokenshubs.com 注册充值后于 API keys 页创建）
- 仓库地图 + lint + 测试感知：改文件时也保持对整个代码库的理解
- 配置位置符合直觉：`~/.aider.conf.yml`（家目录）或仓库根目录的 `.aider.conf.yml`

## 准备（2 分钟）

- **Python 3.10 – 3.12**：AiBOX 会自动装好**受管 Python 3.12 运行环境**（放在 `~/.aibox/runtimes/`），你**不需要**系统里预装 Python；只有下面手动安装路线仍需要 Python 3.10–3.12
- 一个 git 仓库（aider 围绕 git 设计；脱离仓库也能用，但自动提交需要 git）
- 一个模型来源：API Key（OPENAI_API_KEY / ANTHROPIC_API_KEY …）或本地 Ollama
- 不需要：管理员权限、系统 Python、Docker、Node.js

## 安装

### 路线 A：用 AiBOX 安装（推荐）

1. 打开 AiBOX → 应用目录 → **Aider** → 点「安装」
2. AiBOX 先补齐受管 Python 3.12 运行环境（约 23–48 MB，装在 `~/.aibox/runtimes/`，不改你的系统 Python 和 PATH），再从 PyPI 下载官方 `aider-chat` wheel（带 sha256 校验）装进独立虚拟环境 `~/.aibox/apps/aider/venv`——**全程无需管理员**
3. 下面"验证"一节能打印版本号即装好

### 路线 B：手动安装（官方渠道）

- **pip**：`python -m pip install aider-chat`（macOS 用 `python3 -m pip ...`）
- **官方一键安装器**（README 推荐）：`python -m pip install aider-install` 再运行 `aider-install`——
  自动准备独立环境（自带 Python/uv），零配置
- 国内网络慢：前面加 `PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple`

## 配置

1. 在 **git 仓库里** 打开终端运行 `aider`，出现 `aider >` 提示符
2. 密钥：在 shell 里导出，如 `export OPENAI_API_KEY=...` / `export ANTHROPIC_API_KEY=...`
   （aider 读取标准环境变量，官方文档）；或 `--model ollama/...` 用免费本地模型
3. 默认项写进 `~/.aider.conf.yml`（按"git 根目录 → 当前目录 → 家目录"顺序查找，官方配置文档），例如：

```yaml
model: anthropic/claude-sonnet-4-5
auto-commits: true
dark-theme: true
```

4. 历史/日志在**项目里**：`.aider.input.history`、`.aider.chat.history.md`——
  跟着仓库走，不跟应用走（备份仓库即备份）

## 验证：怎样算成功

1. `aider --version` 输出 `aider 0.86.x`
2. 在仓库里 `aider factorial.py` 能加载文件并显示模型摘要
3. 输入"给这个函数加文档字符串"→ 文件被改动并自动提交（auto-commit）
4. 提示符里输入 `/help` 能列出全部会话内命令

## 常见问题

- **提示 `aider: command not found`**：AiBOX 版本装在独立虚拟环境里——用 `~/.aibox/apps/aider/venv/bin/aider`（macOS）或 `%USERPROFILE%\.aibox\apps\aider\venv\Scripts\aider.exe`（Windows）启动，或用 `~/.aibox/apps/aider/venv/bin/python -m pip show aider-chat` 确认装好了
- **Windows 敲 `python` 弹出应用商店**：只影响手动安装路线；AiBOX 路线用自带的受管运行环境。手动安装请去 python.org 装 Python 3.10–3.12（按用户安装、无需管理员）并勾选 "Add to PATH"
- **报版本不支持 / Python 不对**：aider 需要 3.10–3.12；AiBOX 路线已自动固定 3.12
- **国内依赖下载慢**：`PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple`
- **模型告警**：aider 会提示某模型对编辑格式支持不佳——用 `--model` 或配置文件换模型
- **升级**：重新跑一次 AiBOX 安装路线（复用受管运行环境并升级应用内虚拟环境）；手动安装用 `python -m pip install --upgrade --user aider-chat`

## 卸载

- AiBOX 安装版：删除 `~/.aibox/apps/aider`；手动安装版：`python -m pip uninstall -y aider-chat`（macOS 用 `python3 -m pip ...`）；建过 `~/.aider.conf.yml` 就一并删除
- 项目里的 `.aider.input.history` / `.aider.chat.history.md` 留在仓库中——不需要就自己删
- ⚠️ 如果把 API Key 写进了 `~/.aider.conf.yml`，删除前先导出——先备份

更多：[安装](https://aider.chat/docs/install.html) · [用法](https://aider.chat/docs/usage.html) · [配置](https://aider.chat/docs/config.html) · [模型接入](https://aider.chat/docs/llms)
