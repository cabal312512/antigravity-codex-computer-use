# Codex Computer Use Plugin for Antigravity (v1.2.0)

Hybrid Windows Computer Use MCP plugin bridging your locally installed OpenAI Codex `@oai/sky` runtime with Windows UI Automation (`UIAutomationClient`).

- **Window2 / UI Automation Mode (13 tools)**: `window_list`, `window_list_apps`, `window_launch_app`, `window_activate`, `window_state`, `window_click`, `window_set_value`, `window_secondary_action`, `window_type_text`, `window_press_key`, `window_scroll`, `window_drag`, `window_close`
- **Full Desktop Mode (9 tools)**: `desktop_screenshot`, `desktop_click`, `desktop_move`, `desktop_drag`, `desktop_scroll`, `desktop_type_text`, `desktop_press_key`, `desktop_paste`, `desktop_close`

No OpenAI proprietary files are bundled; this plugin dynamically loads your local OpenAI Codex installation at runtime.
