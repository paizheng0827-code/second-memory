using System;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Automation.Text;

// Observes accessibility selection events and mouse selection completion.
// It does not synthesize keystrokes or access the clipboard.
public static class SelectionMonitor
{
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll")] private static extern bool GetCursorPos(out Point point);
    private delegate IntPtr MouseHook(int code, IntPtr message, IntPtr data);
    [DllImport("user32.dll", SetLastError = true)] private static extern IntPtr SetWindowsHookEx(int kind, MouseHook callback, IntPtr module, uint threadId);
    [DllImport("user32.dll")] private static extern bool UnhookWindowsHookEx(IntPtr hook);
    [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr message, IntPtr data);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr GetModuleHandle(string module);
    [StructLayout(LayoutKind.Sequential)] private struct Point { public int X; public int Y; }
    [StructLayout(LayoutKind.Sequential)] private struct MouseData { public Point point; public uint mouseData; public uint flags; public uint time; public IntPtr extra; }
    private static int ownerPid;
    private static AutomationElement pending;
    private static Point pendingPoint;
    private static bool pendingFromMouse;
    private static Point mouseDown;
    private static bool mouseDownActive;
    private static Point lastMouseUp;
    private static DateTime lastMouseUpAt = DateTime.MinValue;
    private static IntPtr mouseHook;
    private static MouseHook mouseCallback;
    private static Timer timer;
    private static Timer ownerWatcher;
    private static readonly object sync = new object();
    private static string previous = "";
    private static DateTime previousAt = DateTime.MinValue;

    private static bool OwnWindowIsForeground()
    {
        uint processId;
        GetWindowThreadProcessId(GetForegroundWindow(), out processId);
        return processId == (uint)ownerPid;
    }

    private static void Selected(object sender, AutomationEventArgs args)
    {
        try
        {
            var element = sender as AutomationElement;
            if (element == null || OwnWindowIsForeground() || element.Current.ProcessId == ownerPid || element.Current.IsPassword) return;
            lock (sync) { pending = element; pendingFromMouse = false; timer.Change(450, Timeout.Infinite); }
        }
        catch (ElementNotAvailableException) { }
        catch (InvalidOperationException) { }
        catch (System.Runtime.InteropServices.COMException) { }
    }

    private static IntPtr MouseChanged(int code, IntPtr message, IntPtr data)
    {
        try
        {
            if (code >= 0)
            {
                var mouse = (MouseData)Marshal.PtrToStructure(data, typeof(MouseData));
                int type = message.ToInt32();
                if (type == 0x0201) { lock (sync) { mouseDownActive = true; } mouseDown = mouse.point; }
                if (type == 0x0202) { lock (sync) { mouseDownActive = false; } }
                if (OwnWindowIsForeground()) return CallNextHookEx(mouseHook, code, message, data);
                if (type == 0x0202)
                {
                    int dx = mouse.point.X - mouseDown.X, dy = mouse.point.Y - mouseDown.Y;
                    int lastDx = mouse.point.X - lastMouseUp.X, lastDy = mouse.point.Y - lastMouseUp.Y;
                    bool dragged = Math.Abs(dx) >= 4 || Math.Abs(dy) >= 4;
                    bool doubleClick = (DateTime.UtcNow - lastMouseUpAt).TotalMilliseconds <= 550 && Math.Abs(lastDx) <= 8 && Math.Abs(lastDy) <= 8;
                    lastMouseUp = mouse.point; lastMouseUpAt = DateTime.UtcNow;
                    if (dragged || doubleClick) { lock (sync) { pending = null; pendingPoint = mouse.point; pendingFromMouse = true; timer.Change(350, Timeout.Infinite); } }
                }
            }
        }
        catch { }
        return CallNextHookEx(mouseHook, code, message, data);
    }

    private static TextPatternRange FindSelection(AutomationElement element)
    {
        for (int depth = 0; element != null && depth < 8; depth++)
        {
            if (element.Current.IsPassword) return null;
            object pattern;
            if (element.TryGetCurrentPattern(TextPattern.Pattern, out pattern))
            {
                var ranges = ((TextPattern)pattern).GetSelection();
                if (ranges != null && ranges.Length == 1 && !String.IsNullOrWhiteSpace(ranges[0].GetText(121))) return ranges[0];
            }
            element = TreeWalker.ControlViewWalker.GetParent(element);
        }
        return null;
    }

    private static void CheckSelection(object state)
    {
        try
        {
            AutomationElement element; Point selectedPoint; bool fromMouse;
            lock (sync) { if (mouseDownActive) { timer.Change(250, Timeout.Infinite); return; } element = pending; pending = null; selectedPoint = pendingPoint; fromMouse = pendingFromMouse; }
            if (OwnWindowIsForeground()) return;
            if (fromMouse) element = AutomationElement.FromPoint(new System.Windows.Point(selectedPoint.X, selectedPoint.Y));
            if (element == null || element.Current.IsPassword) return;
            var range = FindSelection(element);
            if (range == null && fromMouse)
            {
                var focused = AutomationElement.FocusedElement;
                if (focused != null && !focused.Current.IsPassword && focused.Current.ProcessId == element.Current.ProcessId) range = FindSelection(focused);
            }
            if (range == null) return;
            string raw = range.GetText(121) ?? "";
            if (raw.Length > 120) return;
            string text = Regex.Replace(raw, @"\s+", " ").Trim();
            text = Regex.Replace(text, @"^[^a-zA-Z]+|[^a-zA-Z]+$", "");
            if (text.Length == 0 || text.Length > 120 || !Regex.IsMatch(text, @"^[a-zA-Z]+(?:[-'][a-zA-Z]+)*(?: [a-zA-Z]+(?:[-'][a-zA-Z]+)*)*$")) return;
            lock (sync) { if (text == previous && (DateTime.UtcNow - previousAt).TotalSeconds < 2) return; previous = text; previousAt = DateTime.UtcNow; }
            Point point; GetCursorPos(out point);
            System.Windows.Rect[] bounds = range.GetBoundingRectangles();
            if (bounds != null && bounds.Length > 0 && !bounds[bounds.Length - 1].IsEmpty) { var last = bounds[bounds.Length - 1]; point.X = (int)last.X; point.Y = (int)last.Bottom; }
            string payload = Convert.ToBase64String(Encoding.UTF8.GetBytes(text));
            Console.WriteLine("TEXT|" + point.X.ToString(CultureInfo.InvariantCulture) + "|" + point.Y.ToString(CultureInfo.InvariantCulture) + "|" + payload);
            Console.Out.Flush();
        }
        catch (ElementNotAvailableException) { }
        catch (InvalidOperationException) { }
        catch (System.Runtime.InteropServices.COMException) { }
        catch (ArgumentException) { }
        catch { }
    }

    public static void Run(int processId)
    {
        ownerPid = processId;
        timer = new Timer(CheckSelection, null, Timeout.Infinite, Timeout.Infinite);
        ownerWatcher = new Timer(delegate(object state) {
            try { using (var owner = System.Diagnostics.Process.GetProcessById(ownerPid)) { if (owner.HasExited) System.Windows.Forms.Application.Exit(); } }
            catch (ArgumentException) { System.Windows.Forms.Application.Exit(); }
        }, null, 2000, 2000);
        AutomationEventHandler handler = Selected;
        bool subscribed = false;
        try { Automation.AddAutomationEventHandler(TextPattern.TextSelectionChangedEvent, AutomationElement.RootElement, TreeScope.Subtree, handler); subscribed = true; } catch { }
        mouseCallback = MouseChanged;
        mouseHook = SetWindowsHookEx(14, mouseCallback, GetModuleHandle(null), 0);
        if (mouseHook == IntPtr.Zero) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
        Console.WriteLine("READY"); Console.Out.Flush();
        try { System.Windows.Forms.Application.Run(); }
        finally { UnhookWindowsHookEx(mouseHook); if (subscribed) Automation.RemoveAutomationEventHandler(TextPattern.TextSelectionChangedEvent, AutomationElement.RootElement, handler); timer.Dispose(); ownerWatcher.Dispose(); }
    }
}
