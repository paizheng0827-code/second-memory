param([int]$OwnerPid, [switch]$Check)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
try {
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase, System.Windows.Forms
  Add-Type -Path (Join-Path $PSScriptRoot 'selection-monitor.cs') -ReferencedAssemblies @('System', 'System.Core', 'UIAutomationClient', 'UIAutomationTypes', 'WindowsBase', 'System.Windows.Forms')
  if ($Check) { [Console]::WriteLine('COMPILED'); exit 0 }
  [SelectionMonitor]::Run($OwnerPid)
} catch {
  [Console]::Error.WriteLine($_.Exception.ToString())
  exit 1
}
