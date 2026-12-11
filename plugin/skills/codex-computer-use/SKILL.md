---
name: codex-computer-use
description: Control Windows desktop apps via the local OpenAI Codex @oai/sky MCP server using Window2 UI Automation (accessibility tree, element_index, window-relative coordinates, occluded capture) or Full Desktop screenshots and pointer/keyboard control. Use when the user asks to view or interact with native Windows desktop applications outside the browser.
---

# Codex Computer Use (Window2 UI Automation + Full Desktop)

Use the `codex-computer-use` MCP server to inspect and automate native Windows applications via the locally installed OpenAI Codex `@oai/sky` runtime.

## Mode Selection (Important for Context & Reliability)

1. **Prefer Window2 / UI Automation mode (`window_*`) for standard desktop apps** (Calculator, Explorer, Office, editors, settings, etc.):
   - **Saves context**: `window_state({ window, include_text: true, include_screenshot: false })` returns the structured UI Automation tree (`element_index`, `focused_element`, `selected_text`, `document_text`) with **zero screenshot tokens**.
   - **Immune to window movement**: `window_click({ window, element_index })` and `window_set_value({ window, element_index, value })` bind to controls directly, and `(x, y)` coordinates with `screenshotId` are window-relative.
   - **Works even when occluded**: Windows.Graphics.Capture captures the target window directly.
   - Use `tree_filter` or `max_tree_chars` on large windows to keep the accessibility tree compact.
   - Only pass `include_screenshot: true` when visual layout is needed or the app has a weak accessibility tree.
2. **Use Full Desktop mode (`desktop_*`)** when:
   - You need to see the entire desktop across multiple windows, drag window title bars across the screen, draw multi-point curves on a canvas (`desktop_drag`), or if Window2 mode reports an app-approval elicitation error outside Codex's native host.

## Workflows

### Window2 Workflow (Preferred)
1. Discover target window: `window_list({ query })` or `window_list_apps({ running_only: true })`.
2. Observe text tree first (no screenshot): `window_state({ window, include_text: true, include_screenshot: false })`.
3. Act cleanly:
   - `window_click({ window, element_index })` or `window_click({ window, x, y, screenshotId })`
   - `window_set_value({ window, element_index, value })`
   - `window_secondary_action({ window, element_index, action })`
   - `window_type_text`, `window_press_key`, `window_scroll`, `window_drag`, `window_activate`
4. Refresh `window_state` after UI changes (element indexes are valid only for the snapshot that produced them).
5. Clean up with `window_close` when finished.

### Full Desktop Workflow
1. Capture screen: `desktop_screenshot()` (returns inline JPEG + `width` × `height`).
2. Act using screen-relative coordinates: `desktop_click`, `desktop_move`, `desktop_drag`, `desktop_scroll`, `desktop_type_text`, `desktop_press_key`, `desktop_paste`.
3. Re-capture `desktop_screenshot()` after actions or if the user moves windows.
4. Clean up with `desktop_close()` when finished.

## Guardrails

- **Prefer built-in browser tools for web tasks**: Use the built-in browser subagent or Chrome DevTools for web pages.
- **Physical Escape stop**: If any tool reports that the user stopped Computer Use with the physical Escape key, stop immediately and inform the user.
- **Permissions / Approval Errors**: Never attempt to bypass Windows UIPI (`E_ACCESSDENIED`) or Codex app-approval errors; if Window2 mode requires Codex's native approval dialog for a specific app, report it clearly or switch to `desktop_*` only if appropriate for the user's request.
- **Destructive actions**: Ask the user for confirmation before clicking irreversible actions (deleting files, sending messages/emails, submitting payments, changing system security settings).
