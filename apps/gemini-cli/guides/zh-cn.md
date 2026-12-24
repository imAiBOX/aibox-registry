# Gemini CLI 安装与使用教程

Google 开源的终端 AI 代理（Apache-2.0）：内置 Gemini 模型，支持读写本地文件、运行命令、联网检索与 MCP 工具；用 Google 账号登录或 Gemini API Key 即可使用。

Gemini CLI 是 Google 官方开源终端代理（Apache-2.0）。AiBOX 用受管 Node.js 22 把它装到用户目录前缀 `~/.aibox/prefix`，不动系统目录与 PATH。

## 安装

### 路线 A：用 AiBOX 安装（推荐）

1. 打开 AiBOX → 应用目录 → **Gemini CLI** → 点「安装」
2. AiBOX 先补齐受管 Node.js 22 运行环境（放在 `~/.aibox/runtimes/`，不改系统 PATH），再下载官方 npm 包（SHA-256 校验）装入用户目录前缀 `~/.aibox/prefix`
3. 在新终端运行 `gemini`（或在 AiBOX 里打开），按提示登录

### 路线 B：手动安装

- 需要本机已有 Node.js 22+：`npm install -g @google/gemini-cli@0.74.1`

## 首次使用

1. 在项目目录运行 `gemini`
2. 按提示登录账号或填写服务商 API Key
3. 让它解释或修改一个文件，确认能正常协作

## 文件位置

- 配置目录：`~/.gemini`（设置、登录状态）
- 启动器：`~/.aibox/prefix/bin/gemini`（macOS）或 `%USERPROFILE%\.aibox\prefix\gemini.cmd`（Windows）
- 受管运行环境：`~/.aibox/runtimes/node/22.24.0/`（共享，不写入系统 PATH）

## 常见问题

- **提示找不到 `gemini`**：重开终端，或直接用上面的启动器路径。
- **需要登录**：本工具首次使用前需要账号或 API Key；安装本身不需要登录。
- **国内下载慢**：可在安装时临时指定 `npm_config_registry=https://registry.npmmirror.com` 加速原生依赖下载。

更多：[https://geminicli.com](https://geminicli.com)
