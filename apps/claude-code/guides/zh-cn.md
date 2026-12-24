# Claude Code 安装与使用教程

Anthropic 官方的终端 AI 编程代理：在项目目录里用自然语言让它读代码、改文件、跑测试并完成多步任务；登录 Claude 账号或填 API Key 即可开始。

Claude Code 是 Anthropic 官方 CLI 编程代理，装在 AiBOX 的用户目录前缀里（`~/.aibox/prefix`），由受管 Node.js 22 运行，不写系统目录、不改系统 PATH。

## 安装

### 路线 A：用 AiBOX 安装（推荐）

1. 打开 AiBOX → 应用目录 → **Claude Code** → 点「安装」
2. AiBOX 先补齐受管 Node.js 22 运行环境（放在 `~/.aibox/runtimes/`，不改系统 PATH），再下载官方 npm 包（SHA-256 校验）装入用户目录前缀 `~/.aibox/prefix`
3. 在新终端运行 `claude`（或在 AiBOX 里打开），按提示登录

### 路线 B：手动安装

- 需要本机已有 Node.js 22+：`npm install -g @anthropic-ai/claude-code@2.1.358`

## 首次使用

1. 在项目目录运行 `claude`
2. 按提示登录账号或填写服务商 API Key
3. 让它解释或修改一个文件，确认能正常协作

## 文件位置

- 配置目录：`~/.claude`（设置、登录状态）
- 启动器：`~/.aibox/prefix/bin/claude`（macOS）或 `%USERPROFILE%\.aibox\prefix\claude.cmd`（Windows）
- 受管运行环境：`~/.aibox/runtimes/node/22.24.0/`（共享，不写入系统 PATH）

## 常见问题

- **提示找不到 `claude`**：重开终端，或直接用上面的启动器路径。
- **需要登录**：本工具首次使用前需要账号或 API Key；安装本身不需要登录。
- **国内下载慢**：可在安装时临时指定 `npm_config_registry=https://registry.npmmirror.com` 加速原生依赖下载。

更多：[https://claude.com/product/claude-code](https://claude.com/product/claude-code)
