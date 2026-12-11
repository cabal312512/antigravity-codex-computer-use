<div align="center">

# 🖥️ Antigravity × Codex Computer Use

**给 Google Antigravity 装上原生 Windows 桌面操控能力（MCP 插件）**  
*双引擎架构：本地 OpenAI Codex `@oai/sky` 硬件级键鼠 + Windows 官方 UI Automation 零截屏控件树*

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://www.microsoft.com/windows)
[![Protocol](https://img.shields.io/badge/MCP-Stdio%20JSON--RPC%202.0-38BDF8?style=for-the-badge)](https://modelcontextprotocol.io/)
[![Tools](https://img.shields.io/badge/MCP%20Tools-22%20Tools-10B981?style=for-the-badge)](#-完整工具清单22-个-mcp-工具)
[![License](https://img.shields.io/badge/License-MIT%20(Bridge%20Only)-F59E0B?style=for-the-badge)](./LICENSE)

[简体中文](./README.md) · [English](./README_EN.md) · [版权与合规声明](./THIRD_PARTY_NOTICES.md)

</div>

---

## ✨ 为什么做这个插件？

Antigravity 自带强大的浏览器自动化能力，但目前没有内置的 Windows 原生桌面 GUI Computer Use 插件。  
本项目是一个**纯原创、零第三方依赖的 Antigravity 标准 MCP 插件**，它把你电脑上**已经安装的 OpenAI Codex 桌面端 `@oai/sky` 运行时**与 **Windows 官方 UI Automation** 桥接为 **22 个原生 MCP 工具**：

| 痛点 | 传统全屏截图方案 | 本插件 `v1.2.0` 混合双引擎 |
| :--- | :--- | :--- |
| **长任务上下文爆炸** | 每步都截 1080p/4K 全屏图，很快塞爆上下文 | **默认零截屏**：`window_state` 直接读 UI Automation 纯文本控件树（~3KB）+ `tree_filter` 精准过滤 |
| **中途挪动窗口点偏** | 固定屏幕坐标直接失效 | **实时抗挪窗**：按 `element_index` 实时读取控件 `BoundingRectangle`，相对坐标按最新 `GetWindowRect` 动态换算 |
| **窗口被遮挡 / 拖出屏幕** | 截图被挡住，点不到目标 | `PrintWindow` **单窗口裁剪截屏**（体积小 10 倍，被遮挡也能抓）；鼠标不可达时自动回退 UIA `InvokePattern` |
| **复杂画布 / 自由绘鼠** | 纯无障碍树无法画曲线或拖窗口 | 完整保留 `@oai/sky` **全桌面模式**，支持 40 点连续贝塞尔/螺线鼠标拖拽与跨窗操控 |
| **部署复杂度** | 要装 Python、编译 C++ 或配复杂环境 | **零 npm 安装**：直接复用 Codex 自带 Node 运行时 + Windows 内置 .NET UIA，一条命令自动装完 |

---

## 🤖 给其他人的 Antigravity AI：一句话自动安装

> **如果你要把这个插件发给朋友用，直接让他们把下面这段话发给自己的 Antigravity 即可，AI 会全自动克隆、检测环境、安装、自测并给出启用链接：**

```text
请帮我安装这个 Antigravity Windows 桌面 Computer Use 插件：
https://github.com/cabal312512/antigravity-codex-computer-use

步骤：
1. 克隆该仓库到临时目录或当前工作区；
2. 运行仓库根目录的 `powershell -ExecutionPolicy Bypass -File .\install.ps1`（它会自动检测我本机的 OpenAI Codex 路径、将插件安装到 `~/.gemini/config/plugins/codex-computer-use`、生成本机 `mcp_config.json` 并运行 22 个工具的 stdio 握手自测）；
3. 安装完成后，给出 `[codex-computer-use](customization://codex-computer-use)` 链接让我确认启用，并在下一轮对话中测试 `window_list` 或 `desktop_screenshot`。
```

---

## 🚀 手动安装指南

### 前置条件
1. **Windows 10 / 11 (x64)**
2. 本机已安装并至少启动过一次 **OpenAI Codex Desktop**（用于提供本地 `%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node` 运行时）
3. 已安装 **Google Antigravity**

### 一键安装（PowerShell）

```powershell
git clone https://github.com/cabal312512/antigravity-codex-computer-use.git
cd antigravity-codex-computer-use
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

安装脚本会自动完成：
1. 自动探测你电脑上的 Codex `node.exe`、`codex.exe` 与 `@oai/sky` 路径（**无任何硬编码用户名**）；
2. 将 `plugin/` 复制到 `%USERPROFILE%\.gemini\config\plugins\codex-computer-use\`；
3. 自动生成适配你本机路径的 UTF-8（无 BOM）`mcp_config.json`；
4. 运行内置 MCP stdio 握手自测，看到 `SMOKE_OK codex-computer-use 1.2.0 tools=22` 即安装成功！

### 在 Antigravity 中启用与使用
1. 打开 Antigravity 左侧 **Plugins**，找到 **Codex Computer Use**（`codex-computer-use`），确保开关处于**开启**状态（若之前装过旧版，关掉再开一次以重启 MCP 进程）；
2. 在任意新对话中直接 `@codex-computer-use` 或用自然语言下指令，例如：
   - *“列出我当前打开的所有桌面窗口，不截屏直接读取计算器的控件树并帮我算 9 × 8”*
   - *“截取当前桌面画面，帮我操作桌面软件完成……”*
   - *“用鼠标在画板上画一个五角星和阿基米德螺线”*

### 卸载
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1
```
> 卸载仅删除 Antigravity 插件目录，**不会触碰或修改你本机的 OpenAI Codex 安装**。

---

## 🏗️ 架构原理

```mermaid
flowchart LR
    AGY["Google Antigravity\n(AI Agent + SKILL.md)"]
    MCP["codex-computer-use\nStdio MCP Server\n(mcp-server.mjs)"]
    UIA["Windows UI Automation\n常驻 DPI 感知助手\n(uia-helper.ps1)"]
    SKY["本机 OpenAI Codex\n@oai/sky 运行时\n(动态加载，未打包)"]
    WIN["Windows 桌面与应用\n(WGC / PrintWindow / SendInput / UIA)"]

    AGY <-->|"MCP JSON-RPC 2.0\n(22 Tools + Inline JPEG)"| MCP
    MCP <-->|"JSON-Lines\n无障碍树 / 实时 Rect / PrintWindow"| UIA
    MCP <-->|"ESM Dynamic Import\n窗口枚举 / 硬件键鼠 / 全屏截图"| SKY
    UIA <--> WIN
    SKY <--> WIN
```

### 核心设计亮点
- **为什么必须做成 Antigravity MCP 插件，而不是在终端里直接调脚本？**  
  在 Antigravity 的普通 `run_command` 终端子进程中，Windows 会实施桌面 UI 隔离（连原生 `EnumWindows` 只能看到 0 个窗口、`SendInput` 返回 `E_ACCESSDENIED`）。封装为标准 Antigravity MCP 插件后，MCP 进程由 Antigravity 主语言服务拉起，处于正常交互桌面会话中，键鼠与窗口 API 即可完整工作。
- **为什么采用 UIA + `@oai/sky` 混合架构？**  
  Codex 原生 `codex-computer-use.exe` 在脱离 Codex 桌面端后，其窗口读写接口会要求 Codex 私有审批弹窗回调（`createElicitation`）。本插件**不绕过、不修改 Codex 任何校验逻辑**，而是用 Windows 官方公开的 `UIAutomationClient` + `PrintWindow` + `DwmGetWindowAttribute`（`PerMonitorV2` DPI 感知）接管窗口级无障碍感知、单窗截屏和动态坐标映射，硬件级 `SendInput` 与全屏截屏继续由 `@oai/sky` 执行。

---

## 🛠️ 完整工具清单（22 个 MCP 工具）

### 🪟 Window2 / UI Automation 模式（13 个工具 — 推荐用于常规软件）

| 工具名 | 作用 | 亮点说明 |
| :--- | :--- | :--- |
| `window_list` | 列出所有可见桌面窗口（`id` / `app` / `title`） | 支持 `query` 关键词过滤 |
| `window_list_apps` | 列出桌面应用及其窗口 | 默认 `running_only=true`，不刷屏 |
| `window_launch_app` | 启动任意 `.exe` 或 UWP/Store 应用 | 支持 `calc.exe`、`notepad.exe`、AppID |
| `window_activate` | 恢复最小化并置顶目标窗口 | 返回实时 `rect` 位置与尺寸 |
| `window_state` | 读取窗口无障碍控件树 &/或单窗截屏 | **默认 `include_screenshot=false` 零图省上下文**；支持 `tree_filter` / `max_tree_chars`；开启截图支持被遮挡窗口裁剪捕获 |
| `window_click` | 点击窗口内控件 | 支持按 **`element_index`**（抗挪窗，鼠标不可达时自动回退 `InvokePattern`）、`invoke_uia=true`（免挪鼠标），或窗口相对坐标 `(x, y)` |
| `window_set_value` | 直接给输入框赋值 | 走 UIA `ValuePattern`，免挪鼠标免剪贴板 |
| `window_secondary_action` | 执行 UIA 控件模式动作 | `Invoke` / `Expand` / `Collapse` / `Toggle` / `Select` / `Focus` / `Scroll` |
| `window_type_text` | 激活目标窗口并输入 Unicode 文本 | 精准定向输入 |
| `window_press_key` | 激活目标窗口并发送快捷键组合 | 如 `Return`、`Control+c`、`Alt+F4` |
| `window_scroll` | 在窗口相对坐标处滚轮滚动 | 自动按实时窗口位置换算 |
| `window_drag` | 在窗口相对坐标间拖拽 | 自动按实时窗口位置换算 |
| `window_close` | 释放常驻 UIA 与窗口列表子进程 | 任务结束后保持干净 |

### 🖼️ Full Desktop 全桌面模式（9 个工具 — 适合画布绘图与跨窗拖拽）

| 工具名 | 作用 |
| :--- | :--- |
| `desktop_screenshot` | 全桌面截屏，直接返回内联 JPEG + 精确像素宽高（可选 `save_path` 落盘） |
| `desktop_click` | 屏幕绝对坐标点击（支持左/右/中键、1~3 连击） |
| `desktop_move` | 移动鼠标指针（悬停） |
| `desktop_drag` | **多点连续轨迹拖拽**（`path: [{x, y}, ...]`，可绘制复杂几何曲线或拖拽窗口标题栏） |
| `desktop_scroll` | 屏幕绝对坐标滚轮滚动（`120` = 1 格） |
| `desktop_type_text` | 向当前焦点输入 Unicode 文本 |
| `desktop_press_key` | 全局按键与组合键 |
| `desktop_paste` | 剪贴板粘贴文本 |
| `desktop_close` | 关闭全部后台会话并释放 helper 进程 |

---

## ❓ 常见问题排查

- **报错 `Could not find OpenAI Codex's local @oai/sky runtime`**：请先安装并打开一次 Windows 版 OpenAI Codex Desktop，确保 `%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node` 已生成，再重新运行 `install.ps1`。
- **更新版本后插件页面还是旧工具**：在 Antigravity 的 **Plugins → Codex Computer Use** 页面将插件**关掉再重新打开一次**，即可重启后台 MCP 进程。
- **对管理员权限（UAC 提权）窗口点击无效 / `E_ACCESSDENIED`**：这是 Windows 系统正常的 UIPI（用户界面特权隔离）安全机制，普通权限的 Antigravity/MCP 进程无法向管理员窗口注入输入；本插件遵守系统安全边界，不会尝试绕过 UIPI。
- **中途想立刻紧急中止**：按下物理 **`Esc`** 键即可中止 `@oai/sky` 的桌面输入会话。

---

## ⚖️ 版权、合规与第三方声明（请务必阅读）

1. **原创代码与开源协议**：本仓库中的全部文件（MCP 桥接服务、Windows UI Automation 助手、安装/卸载脚本、Antigravity 插件清单与 Skill 指引、原创矢量图标）均为社区原创代码，采用 **[MIT License](./LICENSE)** 开源。
2. **不包含任何 OpenAI 闭源代码或二进制文件**：本仓库**完全不包含、不打包、不分发** OpenAI 的任何专有代码、安装包、可执行文件或 `@oai/sky` 源码。插件仅在运行时按用户本地配置动态调用用户**自行合法安装**在本地电脑上的 OpenAI Codex 组件。使用本插件前，请确保你已通过官方渠道获取 OpenAI Codex 并遵守 OpenAI 的服务条款与使用政策。
3. **不修改、不破解、不绕过安全机制**：本插件不会修改任何 OpenAI Codex 或 Google Antigravity 的安装目录文件，也不会绕过 Windows UIPI、UAC 或任何权限校验。
4. **商标与非官方免责声明**：本项目为独立开源社区作品，与 **OpenAI**、**Google / Antigravity** 或 **Microsoft** 无任何官方隶属、合作或背书关系。文中提及的 OpenAI、ChatGPT、Codex、Google、Antigravity、Windows 均为其各自所有者的商标。完整法律声明见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
