# Persistent Windows UI Automation & Window Capture helper for codex-computer-use MCP server.
# Communicates via newline-delimited UTF-8 JSON on stdin/stdout.
$ErrorActionPreference = "Stop"
[Console]::InputEncoding  = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

$csharpCode = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows;
using System.Windows.Automation;

public static class UiaBridge
{
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    [DllImport("user32.dll")]
    private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    private static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint nFlags);

    [DllImport("dwmapi.dll")]
    private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

    private const int SW_RESTORE = 9;
    private const uint PW_RENDERFULLCONTENT = 0x00000002;
    private const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;

    // Cache of last observed AutomationElements per HWND for element_index actions
    private static readonly Dictionary<long, List<AutomationElement>> ElementCache = new Dictionary<long, List<AutomationElement>>();

    public static void InitDpi()
    {
        try
        {
            // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
            if (!SetProcessDpiAwarenessContext(new IntPtr(-4)))
            {
                SetProcessDPIAware();
            }
        }
        catch
        {
            try { SetProcessDPIAware(); } catch { }
        }
    }

    public static Dictionary<string, object> GetRectInfo(long hwndVal)
    {
        IntPtr hWnd = new IntPtr(hwndVal);
        if (!IsWindow(hWnd))
            throw new Exception("Window handle is no longer valid: " + hwndVal);

        RECT r;
        int hr = DwmGetWindowAttribute(hWnd, DWMWA_EXTENDED_FRAME_BOUNDS, out r, Marshal.SizeOf(typeof(RECT)));
        if (hr != 0 || (r.Right - r.Left) <= 0 || (r.Bottom - r.Top) <= 0)
        {
            if (!GetWindowRect(hWnd, out r))
                throw new Exception("GetWindowRect failed for hwnd: " + hwndVal);
        }

        var sb = new StringBuilder(512);
        GetWindowText(hWnd, sb, sb.Capacity);

        return new Dictionary<string, object>
        {
            { "hwnd", hwndVal },
            { "left", r.Left },
            { "top", r.Top },
            { "right", r.Right },
            { "bottom", r.Bottom },
            { "width", Math.Max(0, r.Right - r.Left) },
            { "height", Math.Max(0, r.Bottom - r.Top) },
            { "isMinimized", IsIconic(hWnd) },
            { "title", sb.ToString() }
        };
    }

    public static Dictionary<string, object> ActivateWindow(long hwndVal)
    {
        IntPtr hWnd = new IntPtr(hwndVal);
        if (!IsWindow(hWnd))
            throw new Exception("Window handle is no longer valid: " + hwndVal);

        if (IsIconic(hWnd))
        {
            ShowWindow(hWnd, SW_RESTORE);
        }

        IntPtr fg = GetForegroundWindow();
        uint curThread = GetCurrentThreadId();
        uint fgPid;
        uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out fgPid) : 0;
        uint targetPid;
        uint targetThread = GetWindowThreadProcessId(hWnd, out targetPid);

        bool attachedFg = false;
        bool attachedTarget = false;
        try
        {
            if (fgThread != 0 && fgThread != curThread)
                attachedFg = AttachThreadInput(curThread, fgThread, true);
            if (targetThread != 0 && targetThread != curThread && targetThread != fgThread)
                attachedTarget = AttachThreadInput(curThread, targetThread, true);

            BringWindowToTop(hWnd);
            SetForegroundWindow(hWnd);
        }
        finally
        {
            if (attachedTarget) AttachThreadInput(curThread, targetThread, false);
            if (attachedFg) AttachThreadInput(curThread, fgThread, false);
        }

        return GetRectInfo(hwndVal);
    }

    private static string ShortControlType(ControlType ct)
    {
        if (ct == null) return "Control";
        string prog = ct.ProgrammaticName ?? "Control";
        int dot = prog.LastIndexOf('.');
        return dot >= 0 ? prog.Substring(dot + 1) : prog;
    }

    private static string CleanText(string s, int maxLen)
    {
        if (string.IsNullOrEmpty(s)) return "";
        s = s.Replace("\r", " ").Replace("\n", " ").Replace("\t", " ").Trim();
        if (s.Length > maxLen) s = s.Substring(0, maxLen) + "...";
        return s;
    }

    private static string TryGetValue(AutomationElement el)
    {
        try
        {
            object patObj;
            if (el.TryGetCurrentPattern(ValuePattern.Pattern, out patObj))
            {
                var vp = (ValuePattern)patObj;
                return CleanText(vp.Current.Value, 120);
            }
        }
        catch { }
        return null;
    }

    private static string TryGetDocumentText(AutomationElement el)
    {
        try
        {
            object patObj;
            if (el.TryGetCurrentPattern(TextPattern.Pattern, out patObj))
            {
                var tp = (TextPattern)patObj;
                string txt = tp.DocumentRange.GetText(4000);
                if (!string.IsNullOrEmpty(txt)) return txt;
            }
        }
        catch { }
        return null;
    }

    private static string TryGetSelectedText(AutomationElement el)
    {
        try
        {
            object patObj;
            if (el.TryGetCurrentPattern(TextPattern.Pattern, out patObj))
            {
                var tp = (TextPattern)patObj;
                var sel = tp.GetSelection();
                if (sel != null && sel.Length > 0)
                {
                    string txt = sel[0].GetText(1000);
                    if (!string.IsNullOrEmpty(txt)) return txt;
                }
            }
        }
        catch { }
        return null;
    }

    public static Dictionary<string, object> GetWindowState(long hwndVal, bool includeText, bool includeScreenshot, int maxElements)
    {
        IntPtr hWnd = new IntPtr(hwndVal);
        if (!IsWindow(hWnd))
            throw new Exception("Window handle is no longer valid: " + hwndVal);

        var rectInfo = GetRectInfo(hwndVal);
        int winLeft = (int)rectInfo["left"];
        int winTop = (int)rectInfo["top"];
        int winWidth = (int)rectInfo["width"];
        int winHeight = (int)rectInfo["height"];

        Dictionary<string, object> accessibility = null;
        if (includeText)
        {
            var root = AutomationElement.FromHandle(hWnd);
            var elements = new List<AutomationElement>();
            var sb = new StringBuilder();
            string focusedLine = null;
            string selectedText = null;
            string documentText = null;

            AutomationElement focusedEl = null;
            try { focusedEl = AutomationElement.FocusedElement; } catch { }

            var walker = TreeWalker.ControlViewWalker;

            // DFS traversal with depth and element cap
            var stack = new Stack<Tuple<AutomationElement, int>>();
            stack.Push(Tuple.Create(root, 0));

            while (stack.Count > 0 && elements.Count < maxElements)
            {
                var item = stack.Pop();
                var el = item.Item1;
                int depth = item.Item2;
                if (el == null || depth > 14) continue;

                string ctype = "Control";
                string name = "";
                string autoId = "";
                bool isOffscreen = false;
                bool isEnabled = true;
                bool hasFocus = false;
                Rect bounds = Rect.Empty;

                try
                {
                    var cur = el.Current;
                    ctype = ShortControlType(cur.ControlType);
                    name = CleanText(cur.Name, 120);
                    autoId = CleanText(cur.AutomationId, 60);
                    isOffscreen = cur.IsOffscreen;
                    isEnabled = cur.IsEnabled;
                    hasFocus = cur.HasKeyboardFocus;
                    bounds = cur.BoundingRectangle;
                }
                catch
                {
                    continue;
                }

                // Skip completely offscreen empty container nodes beyond root
                bool hasUsefulInfo = depth == 0 || !string.IsNullOrEmpty(name) || !string.IsNullOrEmpty(autoId)
                    || ctype == "Button" || ctype == "Edit" || ctype == "CheckBox" || ctype == "RadioButton"
                    || ctype == "ComboBox" || ctype == "MenuItem" || ctype == "TabItem" || ctype == "ListItem"
                    || ctype == "Hyperlink" || ctype == "Document" || ctype == "Slider" || ctype == "TreeItem";

                if (hasUsefulInfo && !isOffscreen)
                {
                    int idx = elements.Count;
                    elements.Add(el);

                    string indent = new string(' ', Math.Min(depth, 10) * 2);
                    var line = new StringBuilder();
                    line.Append(indent).Append("[").Append(idx).Append("] ").Append(ctype);
                    if (!string.IsNullOrEmpty(name))
                        line.Append(" \"").Append(name).Append("\"");
                    if (!string.IsNullOrEmpty(autoId))
                        line.Append(" id=").Append(autoId);

                    string val = TryGetValue(el);
                    if (!string.IsNullOrEmpty(val) && val != name)
                        line.Append(" value=\"").Append(val).Append("\"");

                    if (!isEnabled) line.Append(" [disabled]");
                    if (hasFocus) line.Append(" [focused]");

                    if (!bounds.IsEmpty && !double.IsInfinity(bounds.Width) && bounds.Width > 0 && bounds.Height > 0)
                    {
                        int rx = (int)Math.Round(bounds.Left - winLeft);
                        int ry = (int)Math.Round(bounds.Top - winTop);
                        int rw = (int)Math.Round(bounds.Width);
                        int rh = (int)Math.Round(bounds.Height);
                        line.Append(" @(").Append(rx).Append(",").Append(ry).Append(" ").Append(rw).Append("x").Append(rh).Append(")");
                    }

                    string lineStr = line.ToString();
                    sb.AppendLine(lineStr);

                    if (hasFocus && focusedLine == null)
                    {
                        focusedLine = lineStr.Trim();
                        selectedText = TryGetSelectedText(el);
                        if (documentText == null) documentText = TryGetDocumentText(el);
                    }
                    else if ((ctype == "Document" || ctype == "Edit") && documentText == null)
                    {
                        documentText = TryGetDocumentText(el);
                    }
                }

                // Collect children in reverse order for proper DFS order
                try
                {
                    var children = new List<AutomationElement>();
                    var child = walker.GetFirstChild(el);
                    int guard = 0;
                    while (child != null && guard < 120)
                    {
                        children.Add(child);
                        child = walker.GetNextSibling(child);
                        guard++;
                    }
                    for (int i = children.Count - 1; i >= 0; i--)
                    {
                        stack.Push(Tuple.Create(children[i], depth + 1));
                    }
                }
                catch { }
            }

            ElementCache[hwndVal] = elements;

            accessibility = new Dictionary<string, object>
            {
                { "element_count", elements.Count },
                { "focused_element", focusedLine },
                { "selected_text", selectedText },
                { "document_text", documentText },
                { "tree", sb.ToString() }
            };
        }

        Dictionary<string, object> screenshotObj = null;
        if (includeScreenshot && winWidth > 0 && winHeight > 0)
        {
            using (var bmp = new Bitmap(winWidth, winHeight, PixelFormat.Format32bppArgb))
            {
                bool captured = false;
                try
                {
                    using (var g = Graphics.FromImage(bmp))
                    {
                        IntPtr hdc = g.GetHdc();
                        try
                        {
                            captured = PrintWindow(hWnd, hdc, PW_RENDERFULLCONTENT);
                        }
                        finally
                        {
                            g.ReleaseHdc(hdc);
                        }
                    }
                }
                catch { captured = false; }

                // Fallback to cropped screen copy if PrintWindow failed
                if (!captured)
                {
                    using (var g = Graphics.FromImage(bmp))
                    {
                        g.CopyFromScreen(winLeft, winTop, 0, 0, new System.Drawing.Size(winWidth, winHeight));
                    }
                }

                using (var ms = new MemoryStream())
                {
                    var encoders = ImageCodecInfo.GetImageEncoders();
                    ImageCodecInfo jpegCodec = null;
                    foreach (var enc in encoders)
                    {
                        if (enc.MimeType == "image/jpeg") { jpegCodec = enc; break; }
                    }
                    if (jpegCodec != null)
                    {
                        var ep = new EncoderParameters(1);
                        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 82L);
                        bmp.Save(ms, jpegCodec, ep);
                    }
                    else
                    {
                        bmp.Save(ms, ImageFormat.Jpeg);
                    }
                    byte[] bytes = ms.ToArray();
                    screenshotObj = new Dictionary<string, object>
                    {
                        { "id", "uia-" + hwndVal + "-" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() },
                        { "originX", winLeft },
                        { "originY", winTop },
                        { "width", winWidth },
                        { "height", winHeight },
                        { "bytes", bytes.Length },
                        { "base64", Convert.ToBase64String(bytes) }
                    };
                }
            }
        }

        return new Dictionary<string, object>
        {
            { "rect", rectInfo },
            { "accessibility", accessibility },
            { "screenshot", screenshotObj }
        };
    }

    private static AutomationElement GetCachedElement(long hwndVal, int elementIndex)
    {
        List<AutomationElement> list;
        if (!ElementCache.TryGetValue(hwndVal, out list) || list == null)
            throw new Exception("No cached UI Automation tree for hwnd " + hwndVal + ". Call window_state(include_text=true) first.");
        if (elementIndex < 0 || elementIndex >= list.Count)
            throw new Exception("element_index " + elementIndex + " out of range (0.." + (list.Count - 1) + "). Refresh window_state first.");
        return list[elementIndex];
    }

    public static Dictionary<string, object> GetElementCenter(long hwndVal, int elementIndex)
    {
        var el = GetCachedElement(hwndVal, elementIndex);
        Rect b = el.Current.BoundingRectangle;
        if (b.IsEmpty || double.IsInfinity(b.Width) || b.Width <= 0 || b.Height <= 0)
            throw new Exception("Element " + elementIndex + " has no visible bounding rectangle.");
        int cx = (int)Math.Round(b.Left + b.Width / 2.0);
        int cy = (int)Math.Round(b.Top + b.Height / 2.0);
        return new Dictionary<string, object>
        {
            { "x", cx },
            { "y", cy },
            { "name", CleanText(el.Current.Name, 120) },
            { "controlType", ShortControlType(el.Current.ControlType) }
        };
    }

    public static Dictionary<string, object> SetElementValue(long hwndVal, int elementIndex, string value)
    {
        var el = GetCachedElement(hwndVal, elementIndex);
        object patObj;
        if (el.TryGetCurrentPattern(ValuePattern.Pattern, out patObj))
        {
            ((ValuePattern)patObj).SetValue(value ?? "");
            return new Dictionary<string, object> { { "method", "ValuePattern" }, { "ok", true } };
        }
        throw new Exception("Element " + elementIndex + " does not support UIA ValuePattern. Click it and use window_type_text instead.");
    }

    public static Dictionary<string, object> PerformSecondaryAction(long hwndVal, int elementIndex, string action)
    {
        var el = GetCachedElement(hwndVal, elementIndex);
        string act = (action ?? "").Trim().ToLowerInvariant();
        object patObj;

        if (act == "invoke" || act == "click" || act == "press")
        {
            if (el.TryGetCurrentPattern(InvokePattern.Pattern, out patObj))
            {
                ((InvokePattern)patObj).Invoke();
                return new Dictionary<string, object> { { "method", "InvokePattern" }, { "ok", true } };
            }
        }
        else if (act == "expand")
        {
            if (el.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out patObj))
            {
                ((ExpandCollapsePattern)patObj).Expand();
                return new Dictionary<string, object> { { "method", "ExpandCollapsePattern.Expand" }, { "ok", true } };
            }
        }
        else if (act == "collapse")
        {
            if (el.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out patObj))
            {
                ((ExpandCollapsePattern)patObj).Collapse();
                return new Dictionary<string, object> { { "method", "ExpandCollapsePattern.Collapse" }, { "ok", true } };
            }
        }
        else if (act == "toggle")
        {
            if (el.TryGetCurrentPattern(TogglePattern.Pattern, out patObj))
            {
                ((TogglePattern)patObj).Toggle();
                return new Dictionary<string, object> { { "method", "TogglePattern.Toggle" }, { "ok", true } };
            }
        }
        else if (act == "select")
        {
            if (el.TryGetCurrentPattern(SelectionItemPattern.Pattern, out patObj))
            {
                ((SelectionItemPattern)patObj).Select();
                return new Dictionary<string, object> { { "method", "SelectionItemPattern.Select" }, { "ok", true } };
            }
        }
        else if (act == "scroll up" || act == "scroll down" || act == "scroll left" || act == "scroll right")
        {
            if (el.TryGetCurrentPattern(ScrollPattern.Pattern, out patObj))
            {
                var sp = (ScrollPattern)patObj;
                if (act == "scroll up") sp.ScrollVertical(ScrollAmount.LargeDecrement);
                else if (act == "scroll down") sp.ScrollVertical(ScrollAmount.LargeIncrement);
                else if (act == "scroll left") sp.ScrollHorizontal(ScrollAmount.LargeDecrement);
                else if (act == "scroll right") sp.ScrollHorizontal(ScrollAmount.LargeIncrement);
                return new Dictionary<string, object> { { "method", "ScrollPattern" }, { "ok", true } };
            }
        }
        else if (act == "focus" || act == "raise")
        {
            el.SetFocus();
            return new Dictionary<string, object> { { "method", "SetFocus" }, { "ok", true } };
        }

        throw new Exception("Element " + elementIndex + " does not support secondary action '" + action + "'.");
    }

    public static Dictionary<string, object> LaunchApp(string app)
    {
        if (string.IsNullOrWhiteSpace(app))
            throw new Exception("app is required");

        string target = app.Trim();
        if (target.StartsWith("process:", StringComparison.OrdinalIgnoreCase))
            target = target.Substring("process:".Length);

        var psi = new ProcessStartInfo();
        psi.UseShellExecute = true;

        if (File.Exists(target) || target.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) || target.Contains("\\") || target.Contains("/"))
        {
            psi.FileName = target;
        }
        else if (target.Contains("!") || target.Contains("."))
        {
            // Store / AppUserModelId
            psi.FileName = "explorer.exe";
            psi.Arguments = "shell:AppsFolder\\" + target;
        }
        else
        {
            psi.FileName = target;
        }

        Process.Start(psi);
        return new Dictionary<string, object> { { "launched", target }, { "ok", true } };
    }
}
'@

Add-Type -TypeDefinition $csharpCode -ReferencedAssemblies @(
    "UIAutomationClient",
    "UIAutomationTypes",
    "WindowsBase",
    "System.Drawing",
    "System.Windows.Forms"
)

[UiaBridge]::InitDpi()

# Signal ready
Write-Output '{"ready":true}'

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    $line = $line.Trim()
    if ($line.Length -eq 0) { continue }

    $id = $null
    try {
        $req = $line | ConvertFrom-Json
        $id = $req.id
        $method = [string]$req.method
        $p = $req.params
        $res = $null

        switch ($method) {
            "ping" {
                $res = @{ ok = $true }
            }
            "get_rect" {
                $res = [UiaBridge]::GetRectInfo([long]$p.hwnd)
            }
            "activate" {
                $res = [UiaBridge]::ActivateWindow([long]$p.hwnd)
            }
            "window_state" {
                $incText = if ($null -ne $p.include_text) { [bool]$p.include_text } else { $true }
                $incShot = if ($null -ne $p.include_screenshot) { [bool]$p.include_screenshot } else { $false }
                $maxEl   = if ($null -ne $p.max_elements) { [int]$p.max_elements } else { 350 }
                $res = [UiaBridge]::GetWindowState([long]$p.hwnd, $incText, $incShot, $maxEl)
            }
            "element_center" {
                $res = [UiaBridge]::GetElementCenter([long]$p.hwnd, [int]$p.element_index)
            }
            "set_value" {
                $res = [UiaBridge]::SetElementValue([long]$p.hwnd, [int]$p.element_index, [string]$p.value)
            }
            "secondary_action" {
                $res = [UiaBridge]::PerformSecondaryAction([long]$p.hwnd, [int]$p.element_index, [string]$p.action)
            }
            "launch_app" {
                $res = [UiaBridge]::LaunchApp([string]$p.app)
            }
            "close" {
                $out = @{ id = $id; ok = $true; result = @{ closed = $true } } | ConvertTo-Json -Compress -Depth 6
                [Console]::Out.WriteLine($out)
                [Console]::Out.Flush()
                break
            }
            default {
                throw "Unknown UIA helper method: $method"
            }
        }

        if ($method -eq "close") { break }
        $resp = @{ id = $id; ok = $true; result = $res } | ConvertTo-Json -Compress -Depth 8
        [Console]::Out.WriteLine($resp)
        [Console]::Out.Flush()
    }
    catch {
        $errMsg = $_.Exception.Message
        if ($_.Exception.InnerException) {
            $errMsg = $_.Exception.InnerException.Message
        }
        $resp = @{ id = $id; ok = $false; error = $errMsg } | ConvertTo-Json -Compress -Depth 4
        [Console]::Out.WriteLine($resp)
        [Console]::Out.Flush()
    }
}
