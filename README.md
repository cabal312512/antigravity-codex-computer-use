<div align="center">

# 🖥️ Antigravity × Codex Computer Use

**Native Windows Desktop Computer Use MCP Plugin for Google Antigravity**  
*Hybrid Dual-Engine Architecture: Local OpenAI Codex `@oai/sky` Hardware Input + Windows UI Automation*

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://www.microsoft.com/windows)
[![Protocol](https://img.shields.io/badge/MCP-Stdio%20JSON--RPC%202.0-38BDF8?style=for-the-badge)](https://modelcontextprotocol.io/)
[![Tools](https://img.shields.io/badge/MCP%20Tools-22%20Tools-10B981?style=for-the-badge)](#mcp-tool-reference-22-tools)
[![License](https://img.shields.io/badge/License-MIT%20(Bridge%20Only)-F59E0B?style=for-the-badge)](./LICENSE)

[English](./README.md) · [简体中文](./README_ZH.md) · [Third-Party & Legal Notices](./THIRD_PARTY_NOTICES.md)

</div>

---

## Overview

Google Antigravity provides built-in browser automation, but does not ship with a native Windows desktop GUI Computer Use plugin.

This repository provides a standalone, zero-dependency Antigravity MCP plugin that bridges a locally installed OpenAI Codex Windows runtime (`@oai/sky`) with Microsoft's official Windows UI Automation API (`UIAutomationClient`), exposing **22 MCP tools** for native desktop inspection and interaction.

### Key Capabilities

| Challenge | Pure Full-Screen Screenshot Approach | Hybrid Dual-Engine (`v1.2.0`) |
| :--- | :--- | :--- |
| **Context Window Overhead** | Captures full 1080p/4K screenshots on every step, rapidly exhausting context | **Zero-screenshot default**: `window_state` reads the structured UI Automation tree (~3 KB text) with optional `tree_filter` |
| **Window Repositioning** | Static screen coordinates break if a window moves mid-task | **Movement-resilient targeting**: `element_index` queries live `BoundingRectangle` at action time; window-relative `(x, y)` maps dynamically via live `GetWindowRect` |
| **Occluded / Off-Screen UI** | Overlapped windows are obscured in screen captures and unreachable by cursor | `PrintWindow` captures cropped single-window screenshots (~10x smaller) even when occluded; `window_click` falls back to UIA `InvokePattern` when cursor input fails |
| **Canvas & Multi-Point Gestures** | Accessibility trees cannot draw freeform curves or drag across windows | Full desktop mode via `@oai/sky` supports multi-point `desktop_drag` paths, global hotkeys, and clipboard paste |
| **Setup Complexity** | Often requires Python environments, native compilation, or external dependencies | **Zero `npm install`**: reuses the local Codex Node.js runtime and built-in Windows .NET UIA assemblies |

---

## Automated Installation via Antigravity

To install this plugin directly from Google Antigravity, paste the following prompt into a conversation:

```text
Please install the Windows desktop Computer Use plugin from:
https://github.com/cabal312512/antigravity-codex-computer-use

Instructions:
1. Clone the repository to a local directory.
2. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1` to auto-detect the local OpenAI Codex runtime, install the plugin into `~/.gemini/config/plugins/codex-computer-use`, generate `mcp_config.json`, and run the 22-tool stdio smoke test.
3. Provide the `[codex-computer-use](customization://codex-computer-use)` link so I can verify that the plugin is enabled, then verify connectivity with `window_list` on the next turn.
```

---

## Manual Installation

### Prerequisites

1. **Windows 10 or Windows 11 (x64)**
2. **OpenAI Codex Desktop for Windows**, installed locally and launched at least once so that `%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node` is initialized
3. **Google Antigravity**

### Install

```powershell
git clone https://github.com/cabal312512/antigravity-codex-computer-use.git
cd antigravity-codex-computer-use
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

The installer performs the following steps automatically:

1. Locates the local Codex `node.exe`, `codex.exe`, and `@oai/sky` runtime (checking `%LOCALAPPDATA%\OpenAI\Codex` with fallback to the Microsoft Store `OpenAI.Codex` package location).
2. Copies the plugin bundle into `%USERPROFILE%\.gemini\config\plugins\codex-computer-use\`.
3. Generates a machine-specific `mcp_config.json` (UTF-8 without BOM).
4. Runs an MCP stdio handshake smoke test (`SMOKE_OK codex-computer-use 1.2.0 tools=22`).

### Enable and Use in Antigravity

1. Open **Plugins** in Antigravity, select **Codex Computer Use** (`codex-computer-use`), and confirm that it is enabled (toggle off and back on if upgrading from an earlier version to restart the MCP process).
2. Reference `@codex-computer-use` or ask Antigravity to inspect or operate a Windows application in any conversation.

### Uninstall

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1
```

Uninstalling removes only `%USERPROFILE%\.gemini\config\plugins\codex-computer-use` and leaves your local OpenAI Codex installation untouched.

---

## Architecture

```mermaid
flowchart LR
    AGY["Google Antigravity\n(Agent + SKILL.md)"]
    MCP["codex-computer-use\nStdio MCP Server\n(mcp-server.mjs)"]
    UIA["Windows UI Automation\nPersistent DPI-Aware Helper\n(uia-helper.ps1)"]
    SKY["Local OpenAI Codex\n@oai/sky Runtime\n(Loaded Dynamically)"]
    WIN["Windows Desktop & Apps\n(WGC / PrintWindow / SendInput / UIA)"]

    AGY <-->|"MCP JSON-RPC 2.0\n(22 Tools + Inline JPEG)"| MCP
    MCP <-->|"JSON-Lines\nAccessibility Tree / Live Rect / PrintWindow"| UIA
    MCP <-->|"ESM Dynamic Import\nWindow Enumeration / SendInput / Desktop Capture"| SKY
    UIA <--> WIN
    SKY <--> WIN
```

### Design Rationale

- **Native MCP Plugin vs. Shell Subprocesses**: Subprocesses spawned from Antigravity's shell runner operate under Windows UI isolation (`EnumWindows` returns 0 visible windows and `SendInput` fails with `ERROR_ACCESS_DENIED`). Packaging the bridge as a standard Antigravity MCP plugin launches the server under the Antigravity language server in the interactive desktop session, enabling normal desktop input and window inspection.
- **Hybrid UIA + `@oai/sky` Engine**: Codex's native `codex-computer-use.exe` window-state endpoints require Codex's private host elicitation callback (`createElicitation`). Rather than bypassing or patching Codex's approval checks, this plugin delegates window-level UI Automation, occluded `PrintWindow` capture, and `PerMonitorV2` DPI-aware coordinate mapping to a persistent helper built on Microsoft's public `UIAutomationClient` APIs, while using `@oai/sky` for window enumeration, hardware-level `SendInput`, and full-desktop capture.

---

## MCP Tool Reference (22 Tools)

### Window2 / UI Automation Mode (13 Tools — Recommended for Standard Apps)

| Tool | Description | Notes |
| :--- | :--- | :--- |
| `window_list` | List open targetable desktop windows (`id`, `app`, `title`) | Supports optional `query` substring filter |
| `window_list_apps` | List desktop applications and their open windows | Defaults to `running_only=true` |
| `window_launch_app` | Launch an application by executable name, path, or AppID | Supports `calc.exe`, `notepad.exe`, Store AppIDs |
| `window_activate` | Restore (if minimized) and bring a target window to the foreground | Returns live screen `rect` |
| `window_state` | Capture UI Automation tree and/or cropped window screenshot | Defaults to `include_text=true, include_screenshot=false`; supports `tree_filter`, `max_tree_chars`, and occluded `PrintWindow` capture |
| `window_click` | Click a control inside a target window | Supports `element_index` (auto-fallback to `InvokePattern`), `invoke_uia=true` (no cursor movement), or live-mapped window-relative `(x, y)` |
| `window_set_value` | Set the value of an editable control directly | Uses UIA `ValuePattern` without cursor movement |
| `window_secondary_action` | Invoke a UIA control pattern action | `Invoke`, `Expand`, `Collapse`, `Toggle`, `Select`, `Focus`, `Scroll Up/Down/Left/Right` |
| `window_type_text` | Activate target window and type Unicode text | Targets current focus in the window |
| `window_press_key` | Activate target window and press a key or chord | Examples: `Return`, `Tab`, `Control+c`, `Alt+F4` |
| `window_scroll` | Scroll at window-relative `(x, y)` | Dynamically mapped to live window bounds |
| `window_drag` | Drag between window-relative coordinates | Dynamically mapped to live window bounds |
| `window_close` | Close active Window2 UIA and window-list helpers | Releases background helper processes |

### Full Desktop Mode (9 Tools — Recommended for Canvases & Cross-Window Actions)

| Tool | Description |
| :--- | :--- |
| `desktop_screenshot` | Capture a full desktop screenshot (returns inline JPEG + pixel dimensions; optional `save_path`) |
| `desktop_click` | Click at screen-relative `(x, y)` (`left`, `right`, `middle`; `click_count` 1–3) |
| `desktop_move` | Move the mouse cursor to screen-relative `(x, y)` |
| `desktop_drag` | Left-button drag across an arbitrary sequence of `{x, y}` points |
| `desktop_scroll` | Scroll at screen-relative `(x, y)` (`120` = one standard wheel notch) |
| `desktop_type_text` | Type Unicode text into the currently focused control |
| `desktop_press_key` | Press a key or `+`-separated key chord |
| `desktop_paste` | Paste text via the Windows clipboard |
| `desktop_close` | Close active desktop (and optionally Window2) helper sessions |

---

## Troubleshooting

- **`Could not find OpenAI Codex's local @oai/sky runtime`**: Install and launch OpenAI Codex Desktop for Windows at least once so `%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node` is populated, then re-run `install.ps1`.
- **Upgraded tools do not appear immediately**: In Antigravity, open **Plugins -> Codex Computer Use**, toggle the plugin off and back on to restart the MCP server process.
- **`E_ACCESSDENIED` when interacting with elevated windows**: Windows User Interface Privilege Isolation (UIPI) blocks non-elevated processes from injecting input into Administrator-elevated windows. This plugin respects OS security boundaries and does not attempt to bypass UIPI.
- **Emergency stop**: Press the physical **`Esc`** key to interrupt an active `@oai/sky` desktop input session.

---

## License, Copyright & Third-Party Notices

1. **MIT License (Original Bridge Code Only)**: All source files in this repository (the MCP server, Windows UI Automation helper, installer/uninstaller scripts, plugin manifest, skill definition, and original SVG icon) are original works licensed under the [MIT License](./LICENSE).
2. **No Redistribution of OpenAI Software**: This repository does **not** include, bundle, or redistribute any OpenAI proprietary code, executables, or `@oai/sky` packages. At runtime, the bridge dynamically loads the OpenAI Codex Desktop runtime independently installed by the user on their own machine. Users are responsible for obtaining OpenAI Codex through official channels and complying with OpenAI's Terms of Use.
3. **No Modification or Security Bypass**: This plugin does not patch or modify OpenAI Codex or Google Antigravity installation files, and does not bypass Windows UIPI, UAC, or Codex's approval mechanisms.
4. **Trademarks & Non-Affiliation**: This is an independent community project and is not affiliated with, endorsed by, or sponsored by OpenAI, Google, or Microsoft. OpenAI, ChatGPT, Codex, Google, Antigravity, and Windows are trademarks of their respective owners. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for complete notices.
