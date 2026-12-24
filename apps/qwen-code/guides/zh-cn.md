# Qwen Code 安装与使用教程

通义千问团队开源的终端 AI 编程代理：兼容 Qwen 模型与 OpenAI 兼容接口，支持代码读写、命令执行和长上下文任务；登录通义千问账号或填写模型 API Key 即可使用。

Qwen Code 是通义千问团队开源的终端 AI 编程代理。AiBOX 用受管 Node.js 22 安装到用户目录前缀 `~/.aibox/prefix`，不改系统路径。

## 安装

### 路线 A：用 AiBOX 安装（推荐）

1. 打开 AiBOX → 应用目录 → **Qwen Code** → 点「安装」
2. AiBOX 先补齐受管 Node.js 22 运行环境（放在 `~/.aibox/runtimes/`，不改系统 PATH），再下载官方 npm 包（SHA-256 校验）装入用户目录前缀 `~/.aibox/prefix`
3. 在新终端运行 `qwen`（或在 AiBOX 里打开），按提示登录

### 路线 B：手动安装

- 需要本机已有 Node.js 22+：`npm install -g @qwen-code/qwen-code@0.31.1`

## 首次使用

1. 在项目目录运行 `qwen`
2. 按提示登录账号或填写服务商 API Key
3. 让它解释或修改一个文件，确认能正常协作

## 文件位置

- 配置目录：`~/.qwen`（设置、登录状态）
- 启动器：`~/.aibox/prefix/bin/qwen`（macOS）或 `%USERPROFILE%\.aibox\prefix\qwen.cmd`（Windows）
- 受管运行环境：`~/.aibox/runtimes/node/22.24.0/`（共享，不写入系统 PATH）

## 常见问题

- **提示找不到 `qwen`**：重开终端，或直接用上面的启动器路径。
- **需要登录**：本工具首次使用前需要账号或 API Key；安装本身不需要登录。
- **国内下载慢**：可在安装时临时指定 `npm_config_registry=https://registry.npmmirror.com` 加速原生依赖下载。

更多：[https://github.com/QwenLM/qwen-code](https://github.com/QwenLM/qwen-code)
