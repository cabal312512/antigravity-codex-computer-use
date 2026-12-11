<div align="center">

# 🖥️ Antigravity × Codex Computer Use

**Native Windows Desktop Computer Use MCP Plugin for Google Antigravity**  
*Hybrid Dual-Engine: Local OpenAI Codex `@oai/sky` Hardware Input + Windows UI Automation (Zero-Screenshot Accessibility Tree)*

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://www.microsoft.com/windows)
[![Protocol](https://img.shields.io/badge/MCP-Stdio%20JSON--RPC%202.0-38BDF8?style=for-the-badge)](https://modelcontextprotocol.io/)
[![Tools](https://img.shields.io/badge/MCP%20Tools-22%20Tools-10B981?style=for-the-badge)](#-tool-reference-22-mcp-tools)
[![License](https://img.shields.io/badge/License-MIT%20(Bridge%20Only)-F59E0B?style=for-the-badge)](./LICENSE)

[简体中文](./README.md) · [English](./README_EN.md) · [Legal & Third-Party Notices](./THIRD_PARTY_NOTICES.md)

</div>

---

## ✨ Highlights

This zero-dependency Antigravity MCP plugin gives Google Antigravity native Windows desktop control by combining your **locally installed OpenAI Codex `@oai/sky` runtime** with **Microsoft's official Windows UI Automation (`UIAutomationClient`)**:

- **Zero-Screenshot Window Mode (`window_state`)**: Inspect structured Windows UI Automation trees (`element_index`, `focused_element`, `selected_text`, `document_text`) with `include_screenshot=false` by default—saving massive context tokens on long tasks.
- **Immune to Window Movement**: Clicking via `element_index` queries live `Current.BoundingRectangle` at action time, and window-relative `(x, y)` coordinates dynamically map through live `GetWindowRect`.
- **Cropped Occluded Window Capture**: `PrintWindow(PW_RENDERFULLCONTENT)` captures only the target window (~10× smaller than full-screen captures) even when overlapped by other windows.
- **Off-Screen / Resilient Fallback**: If hardware cursor clicking fails because an element is partially off-screen, `window_click` automatically falls back to UIA `InvokePattern`.
- **Full Desktop Mode (`desktop_*`)**: Full-screen JPEG screenshots, multi-point smooth mouse dragging (`desktop_drag`), keyboard chords, and clipboard paste powered by `@oai/sky`.

---

## 🤖 One-Prompt Install for Any Antigravity AI

Paste this prompt into **Google Antigravity** and let the AI install and verify everything automatically:

```text
Please install this Windows desktop Computer Use plugin for Antigravity:
https://github.com/cabal312512/antigravity-codex-computer-use

Steps:
1. Clone the repository locally.
2. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1` (auto-detects local OpenAI Codex paths, installs into `~/.gemini/config/plugins/codex-computer-use`, writes local `mcp_config.json`, and runs a 22-tool MCP stdio smoke test).
3. Give me the `[codex-computer-use](customization://codex-computer-use)` link to confirm it is enabled, then test `window_list` on the next turn.
```

---

## 🚀 Manual Installation (Windows 10/11)

### Prerequisites
- **Windows 10/11 (x64)**
- **OpenAI Codex Desktop** installed locally and launched at least once (initializes `%LOCALAPPDATA%\OpenAI\Codex\runtimes\cua_node`)
- **Google Antigravity**

### Install
```powershell
git clone https://github.com/cabal312512/antigravity-codex-computer-use.git
cd antigravity-codex-computer-use
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

Then open **Plugins → Codex Computer Use** in Antigravity and make sure it is enabled (toggle off/on if upgrading).

### Uninstall
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1
```

---

## 🛠️ Tool Reference (22 MCP Tools)

- **Window2 / UI Automation (13 tools)**: `window_list`, `window_list_apps`, `window_launch_app`, `window_activate`, `window_state`, `window_click`, `window_set_value`, `window_secondary_action`, `window_type_text`, `window_press_key`, `window_scroll`, `window_drag`, `window_close`
- **Full Desktop (9 tools)**: `desktop_screenshot`, `desktop_click`, `desktop_move`, `desktop_drag`, `desktop_scroll`, `desktop_type_text`, `desktop_press_key`, `desktop_paste`, `desktop_close`

---

## ⚖️ Legal, Copyright & Trademark Notice

- **MIT License (Original Bridge Code Only)**: All files in this repository are original works under [LICENSE](./LICENSE).
- **No OpenAI Code Redistributed**: Zero OpenAI proprietary files, binaries, or `@oai/sky` packages are included. Users must independently install OpenAI Codex and abide by OpenAI's Terms of Use.
- **No Security Bypass**: Does not modify Codex/Antigravity installation files or bypass Windows UIPI, UAC, or Codex's approval checks.
- **Non-Affiliation**: Independent community project; not affiliated with or endorsed by OpenAI, Google, or Microsoft. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
