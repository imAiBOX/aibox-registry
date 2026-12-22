# Kilo Code 安装与配置指南

一句话：**Kilo Code 是开源的 VS Code AI 编程代理与 Copilot**——Orchestrator、Architect、Code、Debug 多角色协作，可读写多个文件、跑终端命令、操作浏览器，每一步都先征求你的同意。

## 你能得到什么
- 多种代理模式（Orchestrator / Architect / Code / Debug / Ask），支持自定义角色
- 多文件编辑、命令执行、浏览器自动化，带检查点的可审查 diff
- 自带 Key 即可用：推荐 TokensHubs（一个 key 通吃），也支持 Anthropic / OpenAI / OpenRouter / 本地 Ollama

## 开始前准备
- **Windows** 或 **macOS** 上安装 **Visual Studio Code 1.105 或更新版本**（提供 Apple Silicon 与 Intel 版本）
- 准备一个模型来源（TokensHubs 一个 key、服务商 key 或本地 Ollama）
- macOS 需在 VS Code 命令面板执行一次 `Shell Command: Install 'code' command in PATH`
- 不需要管理员权限、Docker 或 Node.js

## 安装
### 路线 A：用 AiBOX 安装（推荐）
1. 打开 AiBOX → 应用目录 → **Kilo Code** → **安装**
2. AiBOX 按本机系统/架构选择官方 VSIX，校验 sha256 后下载（国内自动走加速通道），通过 `code --install-extension` 安装
3. VS Code 侧边栏出现 Kilo Code 图标即成功

### 路线 B：手动安装
- VS Code → 扩展（`Ctrl/Cmd+Shift+X`）→ 搜索 **Kilo Code** → 安装
- 或命令行：`code --install-extension kilocode.kilo-code`
- 离线/高级：从 GitHub Releases 下载对应 `kilo-vscode-*.vsix`

## 配置模型
1. 点击活动栏的 Kilo Code 图标
2. 选择服务商：
   - **TokensHubs（推荐）**：在 tokenshubs.com 获取 key，用 OpenAI 兼容方式，Base URL 填 `https://api.tokenshubs.com/v1`
   - Anthropic / OpenAI / OpenRouter：粘贴 API Key
   - **Ollama**：本地模型离线运行
3. 可选：在项目里添加 `.kilocode/rules` 写团队规范

## 验证
1. Kilo Code 面板能打开并正常选择模型
2. 打开任意小项目，输入"解释这个模块并补一个测试"→ 出现计划 → 同意 → 展示 diff
3. 终端检查（Windows PowerShell / macOS 终端）：

```bash
code --list-extensions --show-versions | grep -i kilo
# 应输出 kilocode.kilo-code@7.10.0
```

## 常见问题
- **提示找不到 `code`**：macOS 在 VS Code 命令面板执行 `Shell Command: Install 'code' command in PATH`；Windows 重装 VS Code 时勾选 "Add to PATH"
- **Key 存在哪里**：VS Code SecretStorage（系统加密存储），不写明文文件
- **如何更新**：扩展面板点 Update，或用 AiBOX 重新安装新版 VSIX（`--force` 覆盖）
- **提示版本过低**：Kilo Code 7.x 需要 VS Code 1.105.1+，请先升级 VS Code

## 卸载
- 扩展面板 → Kilo Code → **卸载**，或执行 `code --uninstall-extension kilocode.kilo-code`
- 残留：只删除 `~/.vscode/extensions/` 里 `kilocode.kilo-code-*` 目录（**不要**删整个目录）
- ⚠️ 任务历史、检查点和保存的 Key 会一并移除——需要请先备份

更多：[Kilo Code 文档](https://kilocode.ai/docs) · [安装说明](https://kilocode.ai/docs/getting-started/installing)
