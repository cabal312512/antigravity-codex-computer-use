<div align="center">

# 🖥️ Antigravity × Codex Computer Use

**适用于 Google Antigravity 的原生 Windows 桌面操控 MCP 插件**  
*混合双引擎架构：本机 OpenAI Codex `@oai/sky` 硬件级输入 + Windows 官方 UI Automation*

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://www.microsoft.com/windows)
[![Protocol](https://img.shields.io/badge/MCP-Stdio%20JSON--RPC%202.0-38BDF8?style=for-the-badge)](https://modelcontextprotocol.io/)
[![Tools](https://img.shields.io/badge/MCP%20Tools-22%20Tools-10B981?style=for-the-badge)](#mcp-工具清单22-个工具)
[![License](https://img.shields.io/badge/License-MIT%20(Bridge%20Only)-F59E0B?style=for-the-badge)](./LICENSE)

[English](./README.md) · [简体中文](./README_ZH.md) · [版权与第三方声明](./THIRD_PARTY_NOTICES.md)

</div>

---

## 项目简介

Google Antigravity 内置了完善的浏览器自动化能力，但目前未原生内置 Windows 桌面 GUI Computer Use 插件。

本项目是一个独立、零外部依赖的 Antigravity 标准 MCP 插件，通过桥接用户本机已安装的 OpenAI Codex 运行时（`@oai/sky`）与微软官方 Windows UI Automation API（`UIAutomationClient`），为 Antigravity 提供 **22 个原生桌面感知与交互工具**。

### 核心特性对比

| 常见问题 | 传统全屏截图方案 | 本插件混合双引擎 (`v1.2.0`) |
| :--- | :--- | :--- |
| **长任务上下文占用过高** | 每步均截取 1080p/4K 全屏图像，迅速消耗上下文窗口 | **默认零截屏**：`window_state` 直接读取结构化 UI Automation 文本树（约 3 KB），并支持 `tree_filter` 精准过滤 |
| **中途移动窗口导致点偏** | 固定屏幕坐标在窗口移动后立即失效 | **抗窗口位移定位**：按 `element_index` 实时读取控件 `BoundingRectangle`；窗口相对坐标 `(x, y)` 按实时 `GetWindowRect` 动态换算 |
| **窗口被遮挡或移出屏幕** | 画面被上层窗口遮挡，且指针无法到达屏幕外区域 | `PrintWindow` 支持单窗口裁剪捕获（体积约缩小 10 倍，被遮挡仍可截取）；指针点击失败时 `window_click` 自动回退 UIA `InvokePattern` |
| **画布绘制与跨窗操作** | 纯无障碍树无法完成自由轨迹拖拽或窗口拖动 | 保留 `@oai/sky` 全桌面模式，支持多点连续 `desktop_drag` 轨迹、全局组合键与剪贴板粘贴 |
| **环境配置成本** | 常需配置 Python、编译原生模块或安装大量依赖 | **无需 `npm install`**：直接复用本机 Codex 自带的 Node.js 运行时与 Windows 内置 .NET UIA 组件 |

---

## 通过 Antigravity 自动安装

在 Google Antigravity 对话框中直接输入以下指令，即可由 AI 自动完成克隆、安装与验证：

```text
请帮我安装以下 Windows 桌面 Computer Use 插件：
https://github.com/cabal312512/antigravity-codex-computer-use

执行步骤：
1. 将该仓库克隆到本地目录；
2. 运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1`，自动检测本机 OpenAI Codex 运行时、安装插件至 `~/.gemini/config/plugins/codex-computer-use`、生成 `mcp_config.json` 并执行 22 个工具的 stdio 握手自测；
3. 安装完成后提供 `[codex-computer-use](customization://codex-computer-use)` 链接以便确认启用，并在下一轮对话中调用 `window_list` 验证连通性。
```

---

## 手动安装指南

### 环境要求

1. **Windows 10 / 11 (x64)**
2. 本机已安装并至少运行过一次 **OpenAI Codex Desktop for Windows**（以确保 `%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node` 已初始化）
3. 已安装 **Google Antigravity**

### 安装步骤

```powershell
git clone https://github.com/cabal312512/antigravity-codex-computer-use.git
cd antigravity-codex-computer-use
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

安装脚本将自动执行以下操作：

1. 自动定位本机 Codex 的 `node.exe`、`codex.exe` 与 `@oai/sky` 运行时路径（优先检测 `%LOCALAPPDATA%\OpenAI\Codex`，并支持回退至 Microsoft Store `OpenAI.Codex` 安装目录）。
2. 将插件文件复制至 `%USERPROFILE%\.gemini\config\plugins\codex-computer-use\`。
3. 生成适配当前系统的 `mcp_config.json`（无 BOM 的 UTF-8 编码）。
4. 执行内置 MCP stdio 协议自测，输出 `SMOKE_OK codex-computer-use 1.2.0 tools=22` 即表示安装就绪。

### 启用与使用

1. 在 Antigravity 左侧打开 **Plugins**，找到 **Codex Computer Use**（`codex-computer-use`）并确认已启用（如从旧版本升级，关闭后再重新开启一次以重启 MCP 进程）。
2. 在任意对话中提及 `@codex-computer-use`，或直接指示 Antigravity 查看及操作 Windows 桌面应用程序。

### 卸载

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1
```

卸载脚本仅删除 `%USERPROFILE%\.gemini\config\plugins\codex-computer-use`，不会修改或影响本机已安装的 OpenAI Codex。

---

## 架构说明

```mermaid
flowchart LR
    AGY["Google Antigravity\n(Agent + SKILL.md)"]
    MCP["codex-computer-use\nStdio MCP Server\n(mcp-server.mjs)"]
    UIA["Windows UI Automation\n常驻 DPI 感知助手\n(uia-helper.ps1)"]
    SKY["本机 OpenAI Codex\n@oai/sky 运行时\n(运行时动态加载)"]
    WIN["Windows 桌面与应用\n(WGC / PrintWindow / SendInput / UIA)"]

    AGY <-->|"MCP JSON-RPC 2.0\n(22 Tools + Inline JPEG)"| MCP
    MCP <-->|"JSON-Lines\n无障碍树 / 实时 Rect / PrintWindow"| UIA
    MCP <-->|"ESM Dynamic Import\n窗口枚举 / SendInput / 全桌面截屏"| SKY
    UIA <--> WIN
    SKY <--> WIN
```

### 设计原理

- **MCP 插件与终端子进程的差异**：Antigravity 的常规终端子进程运行在受限的 Windows UI 隔离环境中（`EnumWindows` 无法枚举桌面窗口，`SendInput` 返回 `ERROR_ACCESS_DENIED`）。将其封装为标准 Antigravity MCP 插件后，服务进程由 Antigravity 语言服务在正常交互桌面会话中启动，从而正常使用键鼠与窗口接口。
- **UIA + `@oai/sky` 混合架构**：Codex 原生 `codex-computer-use.exe` 的窗口读写接口依赖 Codex 桌面端私有的审批回调（`createElicitation`）。本插件不修改、不绕过 Codex 任何校验逻辑，而是通过微软公开的 `UIAutomationClient`、`PrintWindow` 与 `DwmGetWindowAttribute`（`PerMonitorV2` DPI 感知）实现窗口无障碍读取、单窗截屏与动态坐标映射，同时复用 `@oai/sky` 完成窗口枚举、硬件级 `SendInput` 注入与全桌面截屏。

---

## MCP 工具清单（22 个工具）

### Window2 / UI Automation 模式（13 个工具 — 推荐用于常规应用）

| 工具名 | 功能说明 | 补充特性 |
| :--- | :--- | :--- |
| `window_list` | 列出当前可见桌面窗口（`id` / `app` / `title`） | 支持 `query` 关键词过滤 |
| `window_list_apps` | 列出桌面应用及其关联窗口 | 默认 `running_only=true` |
| `window_launch_app` | 启动 `.exe`、可执行路径或 Store 应用 | 支持 `calc.exe`、`notepad.exe`、AppID |
| `window_activate` | 恢复最小化并置顶目标窗口 | 返回实时屏幕矩形 `rect` |
| `window_state` | 读取窗口 UI Automation 树及/或单窗截屏 | 默认 `include_text=true, include_screenshot=false`；支持 `tree_filter`、`max_tree_chars` 及被遮挡窗口 `PrintWindow` 捕获 |
| `window_click` | 点击窗口内控件 | 支持 `element_index`（失败自动回退 `InvokePattern`）、`invoke_uia=true`（无鼠标触发）或实时换算的窗口相对坐标 `(x, y)` |
| `window_set_value` | 直接写入可编辑控件的值 | 通过 UIA `ValuePattern` 完成，无需移动鼠标 |
| `window_secondary_action` | 执行 UIA 控件模式动作 | 支持 `Invoke`、`Expand`、`Collapse`、`Toggle`、`Select`、`Focus`、`Scroll Up/Down/Left/Right` |
| `window_type_text` | 激活目标窗口并输入 Unicode 文本 | 面向窗口内当前焦点控件 |
| `window_press_key` | 激活目标窗口并发送按键或组合键 | 如 `Return`、`Tab`、`Control+c`、`Alt+F4` |
| `window_scroll` | 在窗口相对坐标 `(x, y)` 处滚轮滚动 | 按实时窗口边界动态映射 |
| `window_drag` | 在窗口相对坐标间执行拖拽 | 按实时窗口边界动态映射 |
| `window_close` | 关闭当前 Window2 UIA 与窗口列表助手 | 释放后台常驻子进程 |

### Full Desktop 全桌面模式（9 个工具 — 适用于画布绘图与跨窗操作）

| 工具名 | 功能说明 |
| :--- | :--- |
| `desktop_screenshot` | 全桌面截屏（返回内联 JPEG 及像素分辨率；支持可选 `save_path` 保存到磁盘） |
| `desktop_click` | 在屏幕绝对坐标 `(x, y)` 执行点击（支持左/右/中键及 1–3 连击） |
| `desktop_move` | 将鼠标指针移动至屏幕绝对坐标 `(x, y)` |
| `desktop_drag` | 沿任意 `{x, y}` 坐标点序列执行左键连续拖拽 |
| `desktop_scroll` | 在屏幕绝对坐标 `(x, y)` 执行滚轮滚动（`120` 对应一格滚轮） |
| `desktop_type_text` | 向当前系统焦点控件输入 Unicode 文本 |
| `desktop_press_key` | 发送全局按键或 `+` 分隔的组合键 |
| `desktop_paste` | 通过 Windows 剪贴板粘贴文本 |
| `desktop_close` | 关闭当前全桌面（及可选 Window2）后台会话 |

---

## 常见问题

- **`Could not find OpenAI Codex's local @oai/sky runtime`**：请先安装并至少启动一次 Windows 版 OpenAI Codex Desktop，确保 `%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node` 已生成后重新运行 `install.ps1`。
- **更新插件后新工具未生效**：在 Antigravity 的 **Plugins -> Codex Computer Use** 页面关闭插件并重新开启，以重启后台 MCP 服务进程。
- **对管理员提权窗口操作返回 `E_ACCESSDENIED`**：受 Windows 用户界面特权隔离（UIPI）机制限制，非管理员权限进程无法向管理员窗口注入输入。本插件遵守操作系统安全边界，不提供任何绕过机制。
- **紧急中止**：按下物理 **`Esc`** 键即可中止正在执行的 `@oai/sky` 桌面输入会话。

---

## 许可协议、版权与第三方声明

1. **MIT 许可协议（仅限本仓库原创桥接代码）**：本仓库中的全部文件（MCP 服务端、Windows UI Automation 助手、安装/卸载脚本、插件清单、Skill 指引及原创 SVG 图标）均为原创代码，基于 [MIT License](./LICENSE) 开源。
2. **不包含任何 OpenAI 专有软件**：本仓库**不包含、不打包、不分发**任何 OpenAI 专有源码、可执行文件或 `@oai/sky` 软件包。插件仅在运行时动态调用用户自行合法安装在本机上的 OpenAI Codex 桌面端运行时。用户须通过官方渠道获取 OpenAI Codex 并遵守 OpenAI 的服务条款与使用政策。
3. **不修改原文件、不绕过安全边界**：本插件不修改任何 OpenAI Codex 或 Google Antigravity 安装目录文件，亦不绕过 Windows UIPI、UAC 或 Codex 自身的审批校验机制。
4. **商标与非隶属声明**：本项目为独立开源社区作品，与 OpenAI、Google 或 Microsoft 无任何官方隶属、赞助或背书关系。OpenAI、ChatGPT、Codex、Google、Antigravity 与 Windows 均为其各自所有者的商标。完整声明请参阅 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
