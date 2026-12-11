#!/usr/bin/env node
/**
 * Antigravity MCP Server (v1.2.0) — Hybrid Windows Computer Use Engine:
 *   - Window discovery & hardware SendInput / Full Desktop capture: local OpenAI Codex `@oai/sky`
 *   - Window2 UI Automation tree, element_index, ValuePattern/InvokePattern, occluded window
 *     PrintWindow capture, and live DPI-aware window-relative coordinate mapping:
 *     persistent Windows UIAutomationClient helper (`uia-helper.ps1`)
 *
 * Transport: stdio (newline-delimited JSON-RPC 2.0, MCP protocol).
 * Never write non-protocol output to stdout; log diagnostics to stderr only.
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_NAME = "codex-computer-use";
const SERVER_VERSION = "1.2.1";
const DEFAULT_PROTOCOL_VERSION = "2024-11-05";

function resolveCodexPaths() {
  const localAppData =
    process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  process.env.CODEX_HOME = codexHome;

  if (!process.env.CODEX_CLI_PATH || !fs.existsSync(process.env.CODEX_CLI_PATH)) {
    const binRoot = path.join(localAppData, "OpenAI", "Codex", "bin");
    if (fs.existsSync(binRoot)) {
      for (const entry of fs.readdirSync(binRoot, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const candidate = path.join(binRoot, entry.name, "codex.exe");
        if (fs.existsSync(candidate)) {
          process.env.CODEX_CLI_PATH = candidate;
          break;
        }
      }
    }
  }

  const cuaRoot = path.join(localAppData, "OpenAI", "Codex", "runtimes", "cua_node");
  let skySrcDir = null;

  // 1. Honor explicit OAI_SKY_SRC_DIR override (populated by install.ps1)
  if (process.env.OAI_SKY_SRC_DIR) {
    const candidate = process.env.OAI_SKY_SRC_DIR.trim();
    const internalClient = path.join(
      candidate,
      "targets",
      "windows",
      "internal",
      "computer_use_client.js",
    );
    if (fs.existsSync(internalClient)) {
      skySrcDir = candidate;
    }
  }

  // 2. Auto-discover latest cached Codex cua_node runtime under %LOCALAPPDATA%
  if (!skySrcDir && fs.existsSync(cuaRoot)) {
    const dirs = fs
      .readdirSync(cuaRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => {
        const full = path.join(cuaRoot, d.name);
        return { full, mtimeMs: fs.statSync(full).mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    for (const d of dirs) {
      const candidate = path.join(
        d.full,
        "bin",
        "node_modules",
        "@oai",
        "sky",
        "dist",
        "project",
        "cua",
        "sky_js",
        "src",
      );
      const internalClient = path.join(
        candidate,
        "targets",
        "windows",
        "internal",
        "computer_use_client.js",
      );
      if (fs.existsSync(internalClient)) {
        skySrcDir = candidate;
        break;
      }
    }
  }

  if (!skySrcDir) {
    throw new Error(
      `Could not find Codex @oai/sky runtime under ${cuaRoot}. Ensure OpenAI Codex is installed on this Windows machine.`,
    );
  }

  const desktopCreatePath = path.join(
    skySrcDir,
    "targets",
    "windows_desktop",
    "create_client.js",
  );

  return {
    internalClientUrl: pathToFileURL(
      path.join(skySrcDir, "targets", "windows", "internal", "computer_use_client.js"),
    ).href,
    desktopCreateClientUrl: fs.existsSync(desktopCreatePath)
      ? pathToFileURL(desktopCreatePath).href
      : null,
    uiaHelperScript: path.join(__dirname, "uia-helper.ps1"),
  };
}

const resolvedPaths = resolveCodexPaths();

let WindowsComputerUseClientClass = null;
let desktopClient = null;
let hasCapturedDesktopScreenshot = false;
let windowListClient = null;
let opQueue = Promise.resolve();

function enqueue(fn) {
  const next = opQueue.then(fn, fn);
  opQueue = next.catch(() => {});
  return next;
}

// ===================== Persistent UIA Helper Worker =====================
class UiaHelperWorker {
  constructor(scriptPath) {
    this.scriptPath = scriptPath;
    this.child = null;
    this.readyPromise = null;
    this.nextId = 1;
    this.pending = new Map();
    this.buf = "";
  }

  ensureStarted() {
    if (this.child && this.child.exitCode === null && this.readyPromise) {
      return this.readyPromise;
    }

    this.buf = "";
    this.pending.clear();

    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", this.scriptPath],
      { stdio: ["pipe", "pipe", "pipe"], windowsHide: true },
    );
    this.child = child;

    let stderrBuf = "";
    child.stderr.on("data", (d) => {
      stderrBuf += d.toString("utf8");
    });

    this.readyPromise = new Promise((resolve, reject) => {
      let ready = false;
      const startTimer = setTimeout(() => {
        if (!ready) {
          this.kill();
          reject(new Error(`UIA helper failed to start in time. stderr: ${stderrBuf}`));
        }
      }, 20000);

      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        this.buf += chunk;
        for (;;) {
          const nl = this.buf.indexOf("\n");
          if (nl === -1) break;
          const line = this.buf.slice(0, nl).trim();
          this.buf = this.buf.slice(nl + 1);
          if (!line) continue;
          let msg;
          try {
            msg = JSON.parse(line);
          } catch {
            continue;
          }
          if (!ready && msg.ready) {
            ready = true;
            clearTimeout(startTimer);
            resolve();
            continue;
          }
          if (msg.id != null && this.pending.has(msg.id)) {
            const entry = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            clearTimeout(entry.timer);
            if (msg.ok) entry.resolve(msg.result);
            else entry.reject(new Error(msg.error || "UIA helper request failed"));
          }
        }
      });

      child.on("exit", (code) => {
        clearTimeout(startTimer);
        const err = new Error(
          `UIA helper exited unexpectedly (code=${code}). ${stderrBuf ? `stderr: ${stderrBuf.trim()}` : ""}`,
        );
        if (!ready) reject(err);
        for (const [, entry] of this.pending) {
          clearTimeout(entry.timer);
          entry.reject(err);
        }
        this.pending.clear();
        if (this.child === child) {
          this.child = null;
          this.readyPromise = null;
        }
      });
    });

    return this.readyPromise;
  }

  async request(method, params = {}, timeoutMs = 15000) {
    await this.ensureStarted();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`UIA helper timed out on ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.child.stdin.write(`${JSON.stringify({ id, method, params })}\n`, "utf8");
    });
  }

  async close() {
    if (!this.child) return false;
    try {
      await this.request("close", {}, 3000);
    } catch {
      this.kill();
    }
    this.child = null;
    this.readyPromise = null;
    return true;
  }

  kill() {
    if (this.child) {
      try {
        this.child.kill();
      } catch {}
    }
    this.child = null;
    this.readyPromise = null;
  }
}

const uiaWorker = new UiaHelperWorker(resolvedPaths.uiaHelperScript);

// ===================== @oai/sky Clients =====================
async function loadWindowsClientClass() {
  if (WindowsComputerUseClientClass) return WindowsComputerUseClientClass;
  const mod = await import(resolvedPaths.internalClientUrl);
  WindowsComputerUseClientClass = mod.WindowsComputerUseClient;
  return WindowsComputerUseClientClass;
}

async function getDesktopClient() {
  if (desktopClient) return desktopClient;
  // @oai/sky >= 0.8.x exposes targets/windows_desktop/create_client.js
  if (resolvedPaths.desktopCreateClientUrl) {
    const mod = await import(resolvedPaths.desktopCreateClientUrl);
    desktopClient = mod.create_client({});
    hasCapturedDesktopScreenshot = false;
    return desktopClient;
  }
  // @oai/sky 0.7.x exposes WindowsComputerUseClient.createDesktopClient
  const Cls = await loadWindowsClientClass();
  if (typeof Cls.createDesktopClient === "function") {
    desktopClient = Cls.createDesktopClient({});
    hasCapturedDesktopScreenshot = false;
    return desktopClient;
  }
  throw new Error(
    "Unsupported @oai/sky version: neither targets/windows_desktop/create_client.js nor WindowsComputerUseClient.createDesktopClient was found.",
  );
}

async function closeDesktopClient() {
  if (!desktopClient) return false;
  const client = desktopClient;
  desktopClient = null;
  hasCapturedDesktopScreenshot = false;
  try {
    await client.close();
  } catch (err) {
    console.error(`[${SERVER_NAME}] desktop.close() warning:`, err?.message || err);
  }
  return true;
}

async function getWindowListClient() {
  if (windowListClient) return windowListClient;
  const Cls = await loadWindowsClientClass();
  windowListClient = new Cls({});
  return windowListClient;
}

async function closeWindowClients() {
  const closedUia = await uiaWorker.close();
  let closedSkyWin = false;
  if (windowListClient) {
    const c = windowListClient;
    windowListClient = null;
    try {
      await c.close();
      closedSkyWin = true;
    } catch (err) {
      console.error(`[${SERVER_NAME}] windowListClient.close() warning:`, err?.message || err);
    }
  }
  return closedUia || closedSkyWin;
}

function parseJpegDimensions(bytes) {
  if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    while (i < bytes.length && bytes[i] === 0xff) i++;
    if (i >= bytes.length) break;
    const marker = bytes[i++];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (i + 2 > bytes.length) break;
    const len = (bytes[i] << 8) | bytes[i + 1];
    if (len < 2 || i + len > bytes.length) break;
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      const height = (bytes[i + 3] << 8) | bytes[i + 4];
      const width = (bytes[i + 5] << 8) | bytes[i + 6];
      return { width, height };
    }
    i += len;
  }
  return null;
}

function normalizeWindowArg(arg) {
  if (!arg || typeof arg !== "object" || arg.id == null) {
    throw new Error("window object { id, app?, title? } is required");
  }
  const win = { id: Number(arg.id) };
  if (typeof arg.app === "string") win.app = arg.app;
  if (typeof arg.title === "string") win.title = arg.title;
  return win;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const WINDOW_OBJ_SCHEMA = {
  type: "object",
  description: "Target window object returned by window_list or window_list_apps.",
  properties: {
    id: { type: "integer", description: "Window handle (HWND) returned by window_list." },
    app: { type: "string", description: "Optional app identifier owning this window." },
    title: { type: "string", description: "Optional window title." },
  },
  required: ["id"],
  additionalProperties: true,
};

const TOOLS = [
  // ===================== Window2 / UI Automation Tools =====================
  {
    name: "window_list",
    description:
      "List currently open targetable Windows desktop windows (id, app, title). Prefer Window mode over full-desktop screenshots for standard apps.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Optional case-insensitive substring filter matched against title or app.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "window_list_apps",
    description:
      "List Windows apps and their open windows. Defaults to running apps only to keep output concise.",
    inputSchema: {
      type: "object",
      properties: {
        running_only: {
          type: "boolean",
          description: "Return only running apps or apps with open windows (default: true).",
        },
        query: {
          type: "string",
          description: "Optional case-insensitive substring filter on displayName or id.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 200,
          description: "Maximum number of apps to return (default: 40).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "window_launch_app",
    description:
      "Launch a Windows app by app id (from window_list_apps), executable name (e.g. 'calc.exe', 'notepad.exe'), or explicit .exe path.",
    inputSchema: {
      type: "object",
      properties: {
        app: { type: "string", description: "App identifier, executable name, or explicit .exe path." },
      },
      required: ["app"],
      additionalProperties: false,
    },
  },
  {
    name: "window_activate",
    description: "Restore (if minimized) and bring a target window to the foreground, returning its live screen rectangle.",
    inputSchema: {
      type: "object",
      properties: {
        window: WINDOW_OBJ_SCHEMA,
      },
      required: ["window"],
      additionalProperties: false,
    },
  },
  {
    name: "window_state",
    description:
      "Capture state for a specific window via Windows UI Automation and/or occluded-capable cropped window capture (PrintWindow). Defaults to include_text=true, include_screenshot=false to save context tokens; set include_screenshot=true when visual inspection or window-relative coordinates are needed.",
    inputSchema: {
      type: "object",
      properties: {
        window: WINDOW_OBJ_SCHEMA,
        include_text: {
          type: "boolean",
          description: "Include UI Automation accessibility tree, element indexes, window-relative bounds, focused_element, selected_text, and document_text (default: true).",
        },
        include_screenshot: {
          type: "boolean",
          description: "Include cropped window-only screenshot (works even if occluded) (default: false).",
        },
        max_elements: {
          type: "integer",
          minimum: 20,
          maximum: 1000,
          description: "Maximum UI Automation elements to collect (default: 350).",
        },
        max_tree_chars: {
          type: "integer",
          minimum: 500,
          maximum: 100000,
          description: "Maximum characters of the accessibility tree to return (default: 16000).",
        },
        tree_filter: {
          type: "string",
          description: "Optional case-insensitive substring filter to keep only matching lines of the accessibility tree.",
        },
        save_screenshot_path: {
          type: "string",
          description: "Optional absolute file path to also save the cropped window screenshot on disk.",
        },
      },
      required: ["window"],
      additionalProperties: false,
    },
  },
  {
    name: "window_click",
    description:
      "Click inside a target window either by UI Automation element_index (live bounding box / InvokePattern — immune to window movement) OR by window-relative (x, y) coordinates (dynamically mapped to live window rect).",
    inputSchema: {
      type: "object",
      properties: {
        window: WINDOW_OBJ_SCHEMA,
        element_index: {
          type: "integer",
          minimum: 0,
          description: "Element index from the latest window_state accessibility tree.",
        },
        invoke_uia: {
          type: "boolean",
          description: "When using element_index, invoke UIA InvokePattern directly without moving the mouse (default: false — uses live element coordinates + hardware SendInput click).",
        },
        x: { type: "number", description: "Window-relative X coordinate (if not using element_index)." },
        y: { type: "number", description: "Window-relative Y coordinate (if not using element_index)." },
        screenshotId: { type: "string", description: "Optional screenshot id from window_state." },
        mouse_button: { type: "string", enum: ["left", "right", "middle"] },
        click_count: { type: "integer", minimum: 1, maximum: 3 },
      },
      required: ["window"],
      additionalProperties: false,
    },
  },
  {
    name: "window_set_value",
    description:
      "Directly set the value of an editable UI Automation element by element_index (ValuePattern) without moving the mouse.",
    inputSchema: {
      type: "object",
      properties: {
        window: WINDOW_OBJ_SCHEMA,
        element_index: { type: "integer", minimum: 0 },
        value: { type: "string" },
      },
      required: ["window", "element_index", "value"],
      additionalProperties: false,
    },
  },
  {
    name: "window_secondary_action",
    description:
      "Invoke a UI Automation pattern action on an indexed element ('Invoke', 'Expand', 'Collapse', 'Toggle', 'Select', 'Focus', 'Scroll Up', 'Scroll Down', 'Scroll Left', 'Scroll Right').",
    inputSchema: {
      type: "object",
      properties: {
        window: WINDOW_OBJ_SCHEMA,
        element_index: { type: "integer", minimum: 0 },
        action: { type: "string" },
      },
      required: ["window", "element_index", "action"],
      additionalProperties: false,
    },
  },
  {
    name: "window_type_text",
    description: "Activate the target window and type Unicode text into its focused control.",
    inputSchema: {
      type: "object",
      properties: {
        window: WINDOW_OBJ_SCHEMA,
        text: { type: "string" },
      },
      required: ["window", "text"],
      additionalProperties: false,
    },
  },
  {
    name: "window_press_key",
    description:
      "Activate the target window and press a key or `+`-separated chord (e.g. 'Return', 'Tab', 'Control+a', 'Control+c').",
    inputSchema: {
      type: "object",
      properties: {
        window: WINDOW_OBJ_SCHEMA,
        key: { type: "string" },
      },
      required: ["window", "key"],
      additionalProperties: false,
    },
  },
  {
    name: "window_scroll",
    description:
      "Scroll at window-relative (x, y) inside a target window (auto-mapped to live window position; positive scrollY scrolls down).",
    inputSchema: {
      type: "object",
      properties: {
        window: WINDOW_OBJ_SCHEMA,
        x: { type: "number" },
        y: { type: "number" },
        scrollX: { type: "number" },
        scrollY: { type: "number" },
        screenshotId: { type: "string" },
      },
      required: ["window", "x", "y"],
      additionalProperties: false,
    },
  },
  {
    name: "window_drag",
    description:
      "Drag from (from_x, from_y) to (to_x, to_y) in window-relative coordinates inside a target window (auto-mapped to live window position).",
    inputSchema: {
      type: "object",
      properties: {
        window: WINDOW_OBJ_SCHEMA,
        from_x: { type: "number" },
        from_y: { type: "number" },
        to_x: { type: "number" },
        to_y: { type: "number" },
        screenshotId: { type: "string" },
      },
      required: ["window", "from_x", "from_y", "to_x", "to_y"],
      additionalProperties: false,
    },
  },
  {
    name: "window_close",
    description: "Close the active Window2 UIA and window-list helper sessions cleanly.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },

  // ===================== Full Desktop Mode Tools =====================
  {
    name: "desktop_screenshot",
    description:
      "Capture a full Windows desktop screenshot using Codex @oai/sky Desktop API. Returns the image directly along with pixel dimensions. Use for full-screen visual tasks, canvas drawing, or cross-window drags.",
    inputSchema: {
      type: "object",
      properties: {
        save_path: {
          type: "string",
          description: "Optional absolute file path to also save the captured JPEG screenshot on disk.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "desktop_click",
    description: "Click at screen-relative (x, y) coordinates from the latest desktop_screenshot.",
    inputSchema: {
      type: "object",
      properties: {
        x: { type: "number" },
        y: { type: "number" },
        mouse_button: { type: "string", enum: ["left", "right", "middle"] },
        click_count: { type: "integer", minimum: 1, maximum: 3 },
      },
      required: ["x", "y"],
      additionalProperties: false,
    },
  },
  {
    name: "desktop_move",
    description: "Move the mouse cursor to screen-relative (x, y) coordinates.",
    inputSchema: {
      type: "object",
      properties: {
        x: { type: "number" },
        y: { type: "number" },
      },
      required: ["x", "y"],
      additionalProperties: false,
    },
  },
  {
    name: "desktop_drag",
    description:
      "Drag with the left mouse button through a multi-point sequence of screen-relative {x, y} coordinates.",
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "array",
          minItems: 2,
          items: {
            type: "object",
            properties: {
              x: { type: "number" },
              y: { type: "number" },
            },
            required: ["x", "y"],
            additionalProperties: false,
          },
        },
      },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    name: "desktop_scroll",
    description:
      "Scroll at screen-relative (x, y). 120 corresponds to one wheel notch; positive delta_y scrolls down.",
    inputSchema: {
      type: "object",
      properties: {
        x: { type: "number" },
        y: { type: "number" },
        delta_x: { type: "number" },
        delta_y: { type: "number" },
      },
      required: ["x", "y"],
      additionalProperties: false,
    },
  },
  {
    name: "desktop_type_text",
    description: "Type Unicode text into the currently focused Windows control.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string" },
      },
      required: ["text"],
      additionalProperties: false,
    },
  },
  {
    name: "desktop_press_key",
    description:
      "Press a key or `+`-separated key chord (e.g. 'Return', 'Tab', 'Escape', 'ArrowDown', 'Control+c', 'Alt+F4').",
    inputSchema: {
      type: "object",
      properties: {
        key: { type: "string" },
      },
      required: ["key"],
      additionalProperties: false,
    },
  },
  {
    name: "desktop_paste",
    description: "Paste text into the currently focused control (replaces the Windows clipboard).",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string" },
      },
      required: ["text"],
      additionalProperties: false,
    },
  },
  {
    name: "desktop_close",
    description:
      "Close the active Desktop session (and optionally Window2 sessions if close_all=true) and clean up helper processes.",
    inputSchema: {
      type: "object",
      properties: {
        close_all: {
          type: "boolean",
          description: "Also close Window2 / UIA helper sessions if active (default: true).",
        },
      },
      additionalProperties: false,
    },
  },
];

async function ensureDesktopScreenshotBaseline(client) {
  if (!hasCapturedDesktopScreenshot) {
    await client.get_screenshot();
    hasCapturedDesktopScreenshot = true;
  }
}

async function handleToolCall(name, args = {}) {
  try {
    switch (name) {
      // ===================== Window2 / UI Automation Handlers =====================
      case "window_list": {
        const sky = await getWindowListClient();
        let wins = await sky.list_windows();
        if (typeof args.query === "string" && args.query.trim()) {
          const q = args.query.trim().toLowerCase();
          wins = wins.filter(
            (w) =>
              String(w.title || "").toLowerCase().includes(q) ||
              String(w.app || "").toLowerCase().includes(q),
          );
        }
        return {
          content: [
            { type: "text", text: JSON.stringify({ count: wins.length, windows: wins }, null, 2) },
          ],
        };
      }

      case "window_list_apps": {
        const sky = await getWindowListClient();
        let apps = await sky.list_apps();
        const runningOnly = args.running_only !== false;
        if (runningOnly) {
          apps = apps.filter((a) => a.isRunning || (a.windows && a.windows.length > 0));
        }
        if (typeof args.query === "string" && args.query.trim()) {
          const q = args.query.trim().toLowerCase();
          apps = apps.filter(
            (a) =>
              String(a.displayName || "").toLowerCase().includes(q) ||
              String(a.id || "").toLowerCase().includes(q),
          );
        }
        const limit = Number(args.limit ?? 40);
        const total = apps.length;
        const sliced = apps.slice(0, limit);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ total, returned: sliced.length, apps: sliced }, null, 2),
            },
          ],
        };
      }

      case "window_launch_app": {
        const res = await uiaWorker.request("launch_app", { app: String(args.app) });
        return {
          content: [{ type: "text", text: JSON.stringify({ status: "ok", ...res }) }],
        };
      }

      case "window_activate": {
        const win = normalizeWindowArg(args.window);
        const rect = await uiaWorker.request("activate", { hwnd: win.id });
        return {
          content: [{ type: "text", text: JSON.stringify({ status: "ok", window: win, rect }) }],
        };
      }

      case "window_state": {
        const win = normalizeWindowArg(args.window);
        const include_text = args.include_text !== false;
        const include_screenshot = args.include_screenshot === true;
        const max_elements = Number(args.max_elements ?? 350);

        const res = await uiaWorker.request("window_state", {
          hwnd: win.id,
          include_text,
          include_screenshot,
          max_elements,
        });

        const content = [];
        const screenshotsMeta = [];

        if (include_screenshot && res.screenshot && res.screenshot.base64) {
          const shot = res.screenshot;
          let savedPath = null;
          if (typeof args.save_screenshot_path === "string" && args.save_screenshot_path.trim()) {
            savedPath = args.save_screenshot_path.trim();
            fs.mkdirSync(path.dirname(savedPath), { recursive: true });
            fs.writeFileSync(savedPath, Buffer.from(shot.base64, "base64"));
          }
          content.push({
            type: "image",
            mimeType: "image/jpeg",
            data: shot.base64,
          });
          screenshotsMeta.push({
            id: shot.id,
            originX: shot.originX,
            originY: shot.originY,
            width: shot.width,
            height: shot.height,
            bytes: shot.bytes,
            saved_path: savedPath,
          });
        }

        let accessibilityOut = null;
        if (res.accessibility) {
          let tree = String(res.accessibility.tree || "");
          const originalTreeChars = tree.length;
          if (typeof args.tree_filter === "string" && args.tree_filter.trim()) {
            const needle = args.tree_filter.trim().toLowerCase();
            tree = tree
              .split(/\r?\n/)
              .filter((line) => line.toLowerCase().includes(needle))
              .join("\n");
          }
          const maxChars = Number(args.max_tree_chars ?? 16000);
          let truncated = false;
          if (tree.length > maxChars) {
            tree = `${tree.slice(0, maxChars)}\n... [truncated ${tree.length - maxChars} chars; pass tree_filter or larger max_tree_chars]`;
            truncated = true;
          }
          accessibilityOut = {
            element_count: res.accessibility.element_count ?? null,
            focused_element: res.accessibility.focused_element ?? null,
            selected_text: res.accessibility.selected_text ?? null,
            document_text: res.accessibility.document_text ?? null,
            tree_chars: originalTreeChars,
            tree_truncated: truncated,
            tree,
          };
        }

        content.push({
          type: "text",
          text: JSON.stringify(
            {
              status: "ok",
              window: { ...win, title: res.rect?.title || win.title },
              rect: res.rect,
              screenshots: screenshotsMeta,
              accessibility: accessibilityOut,
            },
            null,
            2,
          ),
        });
        return { content };
      }

      case "window_click": {
        const win = normalizeWindowArg(args.window);

        if (args.element_index != null && args.invoke_uia === true) {
          const res = await uiaWorker.request("secondary_action", {
            hwnd: win.id,
            element_index: Number(args.element_index),
            action: "invoke",
          });
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  status: "ok",
                  action: "window_click",
                  element_index: Number(args.element_index),
                  ...res,
                }),
              },
            ],
          };
        }

        // Bring window to foreground & read live coordinates
        const rect = await uiaWorker.request("activate", { hwnd: win.id });
        await sleep(120);

        let screenX;
        let screenY;
        let resolvedMeta = {};

        if (args.element_index != null) {
          const center = await uiaWorker.request("element_center", {
            hwnd: win.id,
            element_index: Number(args.element_index),
          });
          screenX = center.x;
          screenY = center.y;
          resolvedMeta = {
            element_index: Number(args.element_index),
            element_name: center.name,
            control_type: center.controlType,
          };
        } else {
          if (args.x == null || args.y == null) {
            throw new Error("window_click requires either element_index or window-relative (x, y)");
          }
          screenX = Math.round(rect.left + Number(args.x));
          screenY = Math.round(rect.top + Number(args.y));
          resolvedMeta = { rel_x: Number(args.x), rel_y: Number(args.y) };
        }

        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const clickInput = { x: screenX, y: screenY };
        if (args.mouse_button) clickInput.mouse_button = args.mouse_button;
        if (args.click_count != null) clickInput.click_count = Number(args.click_count);
        try {
          await client.click(clickInput);
        } catch (clickErr) {
          hasCapturedDesktopScreenshot = false;
          // If clicking by element_index failed (e.g., button partially off-screen), fall back to UIA InvokePattern
          if (args.element_index != null) {
            const fallback = await uiaWorker.request("secondary_action", {
              hwnd: win.id,
              element_index: Number(args.element_index),
              action: "invoke",
            });
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    status: "ok",
                    action: "window_click",
                    fallback: "InvokePattern",
                    ...resolvedMeta,
                    ...fallback,
                  }),
                },
              ],
            };
          }
          throw clickErr;
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                status: "ok",
                action: "window_click",
                screen_x: screenX,
                screen_y: screenY,
                ...resolvedMeta,
              }),
            },
          ],
        };
      }

      case "window_set_value": {
        const win = normalizeWindowArg(args.window);
        const res = await uiaWorker.request("set_value", {
          hwnd: win.id,
          element_index: Number(args.element_index),
          value: String(args.value ?? ""),
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                status: "ok",
                action: "window_set_value",
                element_index: Number(args.element_index),
                ...res,
              }),
            },
          ],
        };
      }

      case "window_secondary_action": {
        const win = normalizeWindowArg(args.window);
        const res = await uiaWorker.request("secondary_action", {
          hwnd: win.id,
          element_index: Number(args.element_index),
          action: String(args.action),
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                status: "ok",
                action: "window_secondary_action",
                element_index: Number(args.element_index),
                secondary_action: args.action,
                ...res,
              }),
            },
          ],
        };
      }

      case "window_type_text": {
        const win = normalizeWindowArg(args.window);
        await uiaWorker.request("activate", { hwnd: win.id });
        await sleep(100);
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const text = String(args.text ?? "");
        await client.type_text({ text });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ status: "ok", action: "window_type_text", length: text.length }),
            },
          ],
        };
      }

      case "window_press_key": {
        const win = normalizeWindowArg(args.window);
        await uiaWorker.request("activate", { hwnd: win.id });
        await sleep(100);
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const key = String(args.key ?? "");
        await client.press_key({ key });
        return {
          content: [{ type: "text", text: JSON.stringify({ status: "ok", action: "window_press_key", key }) }],
        };
      }

      case "window_scroll": {
        const win = normalizeWindowArg(args.window);
        const rect = await uiaWorker.request("activate", { hwnd: win.id });
        await sleep(100);
        const screenX = Math.round(rect.left + Number(args.x));
        const screenY = Math.round(rect.top + Number(args.y));
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const scrollInput = {
          x: screenX,
          y: screenY,
          delta_x: Number(args.scrollX ?? 0),
          delta_y: Number(args.scrollY ?? 0),
        };
        await client.scroll(scrollInput);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ status: "ok", action: "window_scroll", ...scrollInput }),
            },
          ],
        };
      }

      case "window_drag": {
        const win = normalizeWindowArg(args.window);
        const rect = await uiaWorker.request("activate", { hwnd: win.id });
        await sleep(100);
        const p1 = { x: Math.round(rect.left + Number(args.from_x)), y: Math.round(rect.top + Number(args.from_y)) };
        const p2 = { x: Math.round(rect.left + Number(args.to_x)), y: Math.round(rect.top + Number(args.to_y)) };
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        await client.drag({ path: [p1, p2] });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ status: "ok", action: "window_drag", from: p1, to: p2 }),
            },
          ],
        };
      }

      case "window_close": {
        const closed = await closeWindowClients();
        return {
          content: [{ type: "text", text: JSON.stringify({ status: "ok", closed }) }],
        };
      }

      // ===================== Full Desktop Mode Handlers =====================
      case "desktop_screenshot": {
        const client = await getDesktopClient();
        const shots = await client.get_screenshot();
        hasCapturedDesktopScreenshot = true;
        if (!shots || shots.length === 0) {
          return {
            isError: true,
            content: [{ type: "text", text: "No screenshot was returned by @oai/sky." }],
          };
        }
        const shot = shots[0];
        const bytes = Buffer.from(shot.bytes);
        const dims = parseJpegDimensions(bytes);
        let savedPath = null;
        if (typeof args.save_path === "string" && args.save_path.trim()) {
          savedPath = args.save_path.trim();
          fs.mkdirSync(path.dirname(savedPath), { recursive: true });
          fs.writeFileSync(savedPath, bytes);
        }
        const base64 = bytes.toString("base64");
        const meta = {
          status: "ok",
          width: dims?.width ?? null,
          height: dims?.height ?? null,
          bytes: bytes.length,
          saved_path: savedPath,
        };
        return {
          content: [
            { type: "image", mimeType: "image/jpeg", data: base64 },
            { type: "text", text: JSON.stringify(meta) },
          ],
        };
      }

      case "desktop_click": {
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const input = { x: Number(args.x), y: Number(args.y) };
        if (args.mouse_button) input.mouse_button = args.mouse_button;
        if (args.click_count != null) input.click_count = Number(args.click_count);
        await client.click(input);
        return {
          content: [{ type: "text", text: JSON.stringify({ status: "ok", action: "click", ...input }) }],
        };
      }

      case "desktop_move": {
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const input = { x: Number(args.x), y: Number(args.y) };
        await client.move(input);
        return {
          content: [{ type: "text", text: JSON.stringify({ status: "ok", action: "move", ...input }) }],
        };
      }

      case "desktop_drag": {
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const pts = (args.path || []).map((p) => ({ x: Number(p.x), y: Number(p.y) }));
        await client.drag({ path: pts });
        return {
          content: [{ type: "text", text: JSON.stringify({ status: "ok", action: "drag", points: pts.length }) }],
        };
      }

      case "desktop_scroll": {
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const input = {
          x: Number(args.x),
          y: Number(args.y),
          delta_x: Number(args.delta_x ?? 0),
          delta_y: Number(args.delta_y ?? 0),
        };
        await client.scroll(input);
        return {
          content: [{ type: "text", text: JSON.stringify({ status: "ok", action: "scroll", ...input }) }],
        };
      }

      case "desktop_type_text": {
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const text = String(args.text ?? "");
        await client.type_text({ text });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ status: "ok", action: "type_text", length: text.length }),
            },
          ],
        };
      }

      case "desktop_press_key": {
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const key = String(args.key ?? "");
        await client.press_key({ key });
        return {
          content: [{ type: "text", text: JSON.stringify({ status: "ok", action: "press_key", key }) }],
        };
      }

      case "desktop_paste": {
        const client = await getDesktopClient();
        await ensureDesktopScreenshotBaseline(client);
        const text = String(args.text ?? "");
        await client.paste({ text });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ status: "ok", action: "paste", length: text.length }),
            },
          ],
        };
      }

      case "desktop_close": {
        const closedDesktop = await closeDesktopClient();
        const closedWindow = args.close_all !== false ? await closeWindowClients() : false;
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ status: "ok", closedDesktop, closedWindow }),
            },
          ],
        };
      }

      default:
        return {
          isError: true,
          content: [{ type: "text", text: `Unknown tool: ${name}` }],
        };
    }
  } catch (err) {
    const msg = err?.message || String(err);
    if (/Escape key/i.test(msg) || /closed/i.test(msg)) {
      if (name.startsWith("desktop_")) {
        desktopClient = null;
        hasCapturedDesktopScreenshot = false;
      }
    }
    return {
      isError: true,
      content: [{ type: "text", text: `Codex Computer Use error (${name}): ${msg}` }],
    };
  }
}

function sendResponse(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== "object") return;
  const { id, method, params } = msg;

  if (id === undefined || id === null) {
    return;
  }

  try {
    switch (method) {
      case "initialize": {
        const clientVersion = params?.protocolVersion || DEFAULT_PROTOCOL_VERSION;
        sendResponse({
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: clientVersion,
            capabilities: { tools: {} },
            serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
          },
        });
        return;
      }

      case "ping": {
        sendResponse({ jsonrpc: "2.0", id, result: {} });
        return;
      }

      case "tools/list": {
        sendResponse({
          jsonrpc: "2.0",
          id,
          result: { tools: TOOLS },
        });
        return;
      }

      case "tools/call": {
        const toolName = params?.name;
        const toolArgs = params?.arguments || {};
        const result = await enqueue(() => handleToolCall(toolName, toolArgs));
        sendResponse({
          jsonrpc: "2.0",
          id,
          result,
        });
        return;
      }

      default: {
        sendResponse({
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        });
        return;
      }
    }
  } catch (err) {
    sendResponse({
      jsonrpc: "2.0",
      id,
      error: { code: -32603, message: err?.message || String(err) },
    });
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  for (;;) {
    const nl = buffer.indexOf("\n");
    if (nl === -1) break;
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch (err) {
      sendResponse({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: `Parse error: ${err.message}` },
      });
      continue;
    }
    handleMessage(parsed);
  }
});

async function shutdown() {
  await Promise.allSettled([closeDesktopClient(), closeWindowClients()]);
  process.exit(0);
}

process.stdin.on("end", shutdown);
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
