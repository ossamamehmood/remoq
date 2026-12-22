$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'Programs\Remoq'
$installer = (Resolve-Path 'dist\Remoq-Setup-x64.exe').Path
if (Test-Path $dir) { throw 'Run this test on a clean Windows runner.' }
function Install-Remoq {
    $setup = Start-Process $installer -ArgumentList '/S' -Wait -PassThru
    if ($setup.ExitCode -ne 0) { throw 'Install failed' }
    foreach ($file in 'remoq.exe','desktop.exe','panel.html','reviewed-host.mjs') {
        if ((Get-FileHash "dist\$file").Hash -ne (Get-FileHash "$dir\$file").Hash) {
            throw "Unexpected installed file $file"
        }
    }
}
Install-Remoq
$app = Start-Process "$dir\desktop.exe" -PassThru
try {
    if (-not $app.WaitForInputIdle(15000)) { throw 'No message loop' }
    Start-Sleep -Seconds 2
    $app.Refresh()
    if ($app.HasExited -or $app.MainWindowTitle -ne 'Remoq') { throw 'GUI did not launch' }
    Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class RemoqWindow {
    [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr parent, int id);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr capacity, StringBuilder text);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr w, IntPtr l);
    public static string Read(IntPtr parent,int id) {
        var value = new StringBuilder(128);
        // WM_GETTEXT marshals edit control contents across process boundaries.
        var child = GetDlgItem(parent,id);
        if (child == IntPtr.Zero) throw new Exception("Missing control " + id);
        SendMessage(child,0x000D,(IntPtr)value.Capacity,value);
        return value.ToString();
    }
    public static void Click(IntPtr parent,int id) {
        SendMessage(GetDlgItem(parent,id),0x00F5,IntPtr.Zero,IntPtr.Zero);
    }
}
'@
    $window = $app.MainWindowHandle
    $connectionId = [RemoqWindow]::Read($window,10)
    $password = [RemoqWindow]::Read($window,11)
    if ($connectionId -notmatch '^[a-f0-9]{20}$' -or $password -notmatch '^[a-f0-9]{32}$') { throw "Invalid host credential lengths $($connectionId.Length), $($password.Length)" }
    foreach ($control in 12,13,14,15,16,17,18,19,23) {
        if ([RemoqWindow]::GetDlgItem($window,$control) -eq [IntPtr]::Zero) { throw 'Missing connection control' }
    }
    [RemoqWindow]::Click($window,13)
    if ($connectionId -eq [RemoqWindow]::Read($window,10) -or $password -eq [RemoqWindow]::Read($window,11)) { throw 'New ID did not rotate credentials' }
    [RemoqWindow]::Click($window,16)
    if ([RemoqWindow]::Read($window,17) -ne 'Connect as AI Agent') { throw 'Agent selection failed' }
    Write-Host 'Installed Windows pairing controls, invitation rotation and agent selection passed'
    $messages = @(
      '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'
      '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'
      '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"remoq_click","arguments":{"x":0,"y":0}}}'
    )
    $replies = $messages | & "$dir\remoq.exe" agent mcp | ForEach-Object { $_ | ConvertFrom-Json }
    if ($LASTEXITCODE -ne 0 -or $replies.Count -ne 3 -or
        $replies[0].result.serverInfo.name -ne 'remoq-mcp' -or
        $replies[1].result.tools.name -notcontains 'remoq_screenshot' -or
        $replies[2].result.isError -ne $true) { throw 'MCP validation failed' }
} catch {
    Write-Host "::error::Windows launcher check at line $($_.InvocationInfo.ScriptLineNumber) failed. $($_.Exception.Message)"
    throw
} finally {
    if (-not $app.HasExited) {
        $null = $app.CloseMainWindow()
        if (-not $app.WaitForExit(5000)) { $app.Kill() }
    }
}
Install-Remoq
$remove = Start-Process "$dir\Uninstall.exe" -ArgumentList '/S' -PassThru -Wait
if ($remove.ExitCode -ne 0 -or (Test-Path $dir)) { throw 'Uninstall failed' }
