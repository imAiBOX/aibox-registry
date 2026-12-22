# Refact 安装与配置指南

一句话：**Refact 是开源的 VS Code AI 编程代理、代码生成与聊天扩展**——支持代码补全、重构、Agent 对话和仓库级上下文，可用云端、自托管或本地模型。

## 你能得到什么
- VS Code 内联代码补全与多行修改
- Agent / 聊天面板可读取仓库上下文并给出改动建议
- 支持多种语言（JavaScript/TypeScript、Python、Java、PHP、Go 等）
- 自带 Key 即可用：推荐 TokensHubs，也支持 Anthropic / OpenAI / OpenRouter / 本地 Ollama

## 开始前准备
- **Windows** 或 **macOS** 上安装 **Visual Studio Code 1.69 或更新版本**（提供 Apple Silicon 与 Intel 版本）
- 一个模型来源：TokensHubs key、服务商 key 或本地 Ollama
- macOS 需在 VS Code 命令面板执行一次 `Shell Command: Install 'code' command in PATH`
- 不需要管理员权限、Docker 或 Node.js

## 安装
### 路线 A：用 AiBOX 安装（推荐）
1. 打开 AiBOX → 应用目录 → **Refact** → **安装**
2. AiBOX 按系统/架构选择官方 VSIX，校验 sha256 后下载（国内自动走加速通道），通过 `code --install-extension` 安装
3. VS Code 侧边栏出现 Refact 图标即成功

### 路线 B：手动安装
- VS Code → 扩展（`Ctrl/Cmd+Shift+X`）→ 搜索 **Refact** → 安装
- 或命令行：`code --install-extension smallcloud.codify`
- 离线/高级：从 GitHub Releases 下载对应 `codify-*.vsix`

## 配置模型
1. 点击活动栏的 Refact 图标
2. 登录或选择服务商：
   - **TokensHubs（推荐）**：在 tokenshubs.com 获取 key，配置 OpenAI 兼容端点，Base URL 填 `https://api.tokenshubs.com/v1`
   - Anthropic / OpenAI / OpenRouter：粘贴 API Key
   - **Ollama**：指向本地 Ollama 服务

## 验证
1. Refact 面板能打开并显示模型/服务商配置
2. 打开任意小项目，让它解释某个函数并给出修改建议 → 出现建议/diff
3. 终端检查（Windows PowerShell / macOS 终端）：

```bash
code --list-extensions --show-versions | grep -i codify
# 应输出 smallcloud.codify@8.0.4
```

## 常见问题
- **提示找不到 `code`**：macOS 在 VS Code 命令面板执行 `Shell Command: Install 'code' command in PATH`；Windows 重装 VS Code 时勾选 "Add to PATH"
- **Key 存在哪里**：VS Code SecretStorage（系统加密存储），不写明文文件
- **如何更新**：扩展面板点 Update，或用 AiBOX 重新安装新版 VSIX（`--force` 覆盖）
- **自托管**：Refact 支持团队自托管服务器，详见官方文档

## 卸载
- 扩展面板 → Refact → **卸载**，或执行 `code --uninstall-extension smallcloud.codify`
- 残留：只删除 `~/.vscode/extensions/` 里的 `smallcloud.codify-*` 目录（**不要**删整个目录）
- ⚠️ 缓存上下文与保存的 Key 会一并移除——需要请先备份

更多：[Refact 文档](https://docs.refact.ai) · [安装说明](https://docs.refact.ai/installation/)
