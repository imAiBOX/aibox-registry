# Roo Code 安装与配置指南

一句话：**Roo Code 是装在 VS Code 里的多模式 AI 编程代理团队**——Architect 负责规划、Code 负责改文件、Debug 负责查错、Ask 负责解释，每一步操作都先征求你的同意。

## 你能得到什么
- 内置 Architect / Code / Debug / Ask 多种模式，还能自定义模式，按任务随时切换
- 可同时阅读和修改多个文件、运行终端命令、操作浏览器，并给出可审查的 diff
- 自带 Key 即可用：推荐 TokensHubs（一个 key 通吃），也支持 Anthropic / OpenAI / OpenRouter / 本地 Ollama

## 开始前准备
- **Windows** 或 **macOS** 上安装 **Visual Studio Code 1.84 或更新版本**
- 准备一个模型来源（TokensHubs 一个 key、或任意服务商 key、或本地 Ollama）
- macOS 需要在 VS Code 命令面板执行一次 `Shell Command: Install 'code' command in PATH`
- 不需要管理员权限、Docker 或 Node.js（扩展运行在 VS Code 内置运行时里）

## 安装
### 路线 A：用 AiBOX 安装（推荐）
1. 打开 AiBOX → 应用目录 → **Roo Code** → **安装**
2. AiBOX 下载官方 GitHub Release 的 VSIX（校验 sha256，国内自动走加速通道），通过 `code --install-extension` 安装
3. VS Code 侧边栏出现 Roo Code 图标即安装成功

### 路线 B：手动安装
- VS Code → 扩展（`Ctrl/Cmd+Shift+X`）→ 搜索 **Roo Code** → 安装
- 或命令行：`code --install-extension RooVeterinaryInc.roo-cline`
- 需要预发布版时，可从 GitHub Releases 下载 VSIX 手动安装

## 配置模型
1. 点击活动栏的 Roo Code 图标
2. 选择服务商：
   - **TokensHubs（推荐）**：在 tokenshubs.com 获取 key，用 OpenAI 兼容方式，Base URL 填 `https://api.tokenshubs.com/v1`
   - Anthropic / OpenAI / OpenRouter：粘贴对应 API Key
   - **Ollama**：选本地 Ollama 服务商，离线可用
3. 可选：在项目根目录放 `.roorules` 或 `.roomodes` 写团队规范

## 验证
1. Roo Code 面板能打开并列出模型
2. 打开任意小项目，输入"总结这个仓库并补一个单元测试"→ 出现计划 → 同意 → 修改以 diff 展示
3. 终端检查（Windows PowerShell / macOS 终端）：

```bash
code --list-extensions --show-versions | grep -i roo
# 应输出 rooveterinaryinc.roo-cline@3.54.0
```

## 常见问题
- **提示找不到 `code`**：macOS 在 VS Code 命令面板执行 `Shell Command: Install 'code' command in PATH`；Windows 重装 VS Code 时勾选 "Add to PATH"
- **Key 存在哪里**：VS Code SecretStorage（系统加密存储），不会写明文配置文件
- **如何更新**：扩展面板点 Update，或用 AiBOX 重新安装新版 VSIX（`--force` 覆盖）
- **费用/额度**：切到更便宜的模型/模式，或使用本地 Ollama 离线工作

## 卸载
- 扩展面板 → Roo Code → **卸载**，或执行 `code --uninstall-extension RooVeterinaryInc.roo-cline`
- 残留：只删除 `~/.vscode/extensions/` 里属于 Roo Code 的那一个目录（**不要**删整个 extensions 目录）
- ⚠️ 任务历史、检查点和保存的 Key 会一并移除——需要请先备份

更多：[Roo Code 文档](https://docs.roocode.com) · [安装说明](https://docs.roocode.com/getting-started/installing)
