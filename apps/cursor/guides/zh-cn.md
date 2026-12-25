# Cursor 安装与使用教程

Cursor 是 AI 原生代码编辑器（VS Code 分支）：内置补全、对话与 Agent（可用 Composer 让 Agent 读写项目文件、执行终端命令、批量修改）。它是闭源软件，首次使用需登录 Cursor 账号。

## 安装

### 路线 A：用 AiBOX 安装（推荐）

1. 打开 AiBOX → 应用目录 → **Cursor** → 点「安装」
2. AiBOX 下载官方安装包（SHA-256 校验）并安装：
   - **Windows**：官方 Inno Setup 用户安装器静默安装（`/VERYSILENT`），按当前用户装到 `%LOCALAPPDATA%\Programs\cursor\Cursor.exe`，不需管理员、不改系统 PATH。
   - **macOS**：AiBOX 挂载官方 `.dmg`，把应用拷贝为 `/Applications/Cursor.app` 后推出磁盘映像。
3. 启动 Cursor，登录 Cursor 账号（或在 Cursor 设置 → Models 填自己的服务商 Key）。

### 路线 B：手动安装

- 从官网下载对应平台安装包：https://cursor.com
- Windows 运行 user setup `.exe`；macOS 打开 `.dmg` 把 Cursor 拖到「应用程序」（/Applications）。

## 首次使用

1. 用 Cursor 账号登录（邮箱 / Google / GitHub 均可）。
2. 打开一个项目文件夹，在 Chat 或 Agent（Composer）里让它做一个小改动试试。
3. 想用自己 Key 的，可在 Cursor 设置 → Models 里填写。

## 文件位置

- Windows 程序：`%LOCALAPPDATA%\Programs\cursor\Cursor.exe`
- macOS 程序：`/Applications/Cursor.app`
- 用户数据：Windows 在 `%APPDATA%\Cursor`，macOS 在 `~/Library/Application Support/Cursor`，另有 `~/.cursor`

## 常见问题

- **为什么目录里显示 Cursor 是 guided（需引导）？** 它是闭源厂商应用、首次使用需要登录 Cursor 账号；Windows 安装本身不需要管理员权限。
- **Windows 静默参数**：Cursor 是 Inno Setup 安装包，静默开关用 `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART`（不是 NSIS 的 `/S`）。
- **卸载**：Windows 在「设置 → 应用 → Cursor」卸载；macOS 把 Cursor.app 移到废纸篓。会话与设置要另外删除数据目录才会清除。

更多：[https://cursor.com/docs](https://cursor.com/docs)
