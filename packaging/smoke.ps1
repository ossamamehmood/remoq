$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'Programs\Remoq'
$installer = (Resolve-Path 'dist\Remoq-Setup-x64.exe').Path
if (Test-Path $dir) { throw 'Run this test on a clean Windows runner.' }
function Install-Remoq {
    $setup = Start-Process $installer -ArgumentList '/S' -Wait -PassThru
    if ($setup.ExitCode -ne 0) { throw 'Install failed' }
    foreach ($file in 'remoq.exe','desktop.exe') {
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
} finally {
    if (-not $app.HasExited) {
        $null = $app.CloseMainWindow()
        if (-not $app.WaitForExit(5000)) { $app.Kill() }
    }
}
Install-Remoq
$remove = Start-Process "$dir\Uninstall.exe" -ArgumentList '/S' -PassThru -Wait
if ($remove.ExitCode -ne 0 -or (Test-Path $dir)) { throw 'Uninstall failed' }
