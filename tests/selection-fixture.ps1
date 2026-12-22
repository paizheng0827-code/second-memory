Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class FixtureFocus {
  [StructLayout(LayoutKind.Sequential)] public struct Point { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr handle);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out Point point);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
}
'@
$previous = [FixtureFocus]::GetForegroundWindow()
$previousCursor = New-Object FixtureFocus+Point
[void][FixtureFocus]::GetCursorPos([ref]$previousCursor)
$form = New-Object Windows.Forms.Form
$form.Text = 'Selection test'
$form.ShowInTaskbar = $false
$form.Opacity = 0.01
$form.Width = 320; $form.Height = 140
$box = New-Object Windows.Forms.TextBox
$box.Text = 'trienniall'
$box.Width = 220; $box.Left = 15; $box.Top = 15
$form.Controls.Add($box)
$timer = New-Object Windows.Forms.Timer
$timer.Interval = 700
$stage = 0
$timer.Add_Tick({
  $script:stage++
  if ($script:stage -eq 1) {
    $form.Activate(); $box.Focus(); $box.Select(0, 0)
    $point = $box.PointToScreen([System.Drawing.Point]::new(30, 10))
    [void][FixtureFocus]::SetCursorPos($point.X, $point.Y)
    [FixtureFocus]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); [FixtureFocus]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 100
    [FixtureFocus]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); [FixtureFocus]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
  }
  if ($script:stage -eq 2) {
    [Console]::WriteLine('FIXTURE_SELECTED=' + $box.SelectedText)
    $box.SelectAll()
    try {
      Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase
      $element = [Windows.Automation.AutomationElement]::FromHandle($box.Handle)
      $pattern = $null
      $has = $element.TryGetCurrentPattern([Windows.Automation.TextPattern]::Pattern, [ref]$pattern)
      [Console]::WriteLine('FIXTURE_UIA=' + $has + ' SELECTED=' + $box.SelectedText)
      if ($has) { [Console]::WriteLine('FIXTURE_UIA_TEXT=' + $pattern.GetSelection()[0].GetText(121)) }
    } catch { [Console]::WriteLine('FIXTURE_UIA_ERROR=' + $_.Exception.Message) }
  }
  if ($script:stage -eq 3) { $timer.Stop(); $form.Close() }
})
$form.Add_Shown({ $timer.Start() })
try { [void]$form.ShowDialog() } finally { [void][FixtureFocus]::SetCursorPos($previousCursor.X, $previousCursor.Y); if ($previous -ne [IntPtr]::Zero) { [void][FixtureFocus]::SetForegroundWindow($previous) }; $timer.Dispose(); $form.Dispose() }
