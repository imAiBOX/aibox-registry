# AiDog 安装与使用教程

AiDog 是一个运行在你自己电脑上的私人 AI 伙伴：常驻本机，自带技能系统、定时任务与持续记忆，既能通过本机网页控制台聊天，也能接入 Telegram、飞书、钉钉等聊天渠道。密钥与聊天数据都保存在你的电脑里。

## AiBOX 一键安装

1. 打开 AiBOX → 应用目录 → **AiDog** → 点「安装」。
2. AiBOX 会下载官方便携版（Windows 10/11 x64 或 macOS 对应架构），包内已自带 Python 运行时（Windows 另含语音运行时），无需 WSL、系统 Python、Node、tmux 或管理员权限。
   - Windows 安装位置：`%LOCALAPPDATA%\Programs\AiDog`（同时创建开始菜单快捷方式）
   - macOS 安装位置：`~/Applications/AiDog`
3. 安装完成会自动执行一次控制台自检；升级时重新点「安装」即可，个人数据与配置会保留。

## 打开控制台

- **Windows**：从开始菜单打开 **AiDog**，或双击 `%LOCALAPPDATA%\Programs\AiDog\Start AiDog.cmd`
- **macOS**：双击 `~/Applications/AiDog/Start AiDog.command`
- 浏览器会打开本机网页控制台：默认 `http://127.0.0.1:19167/`，端口占用时会自动改用空闲端口。

## 配置模型

打开控制台 → **Settings → Model**，任选一种：

- 使用 **AiBOX 本地网关**：填 `http://127.0.0.1:19266/v1`，密钥从 AiBOX 中复制；
- 或填入任意 OpenAI 兼容服务的 `base_url`、API Key 与模型名。

设置保存在安装目录的 `web/settings.json`，密钥保存在同目录的 `secrets.env`，都只留在本机。

## 日常使用

- 控制台内置聊天、技能、定时任务与记忆；在 **Settings → Bot & Service** 可接入 Telegram（@BotFather 创建 bot）等聊天渠道。
- 随时打开控制台即可使用；数据与配置都在安装目录内。
- 卸载：退出控制台后删除对应安装目录；如需保留记录，请先备份 `secrets.env`、`data/`、`profiles/` 与 `web/settings.json`。

更多：[官方安装文档](https://github.com/AiDog-im/AiDog/blob/main/docs/installation.md) · [aidog.im](https://aidog.im)
