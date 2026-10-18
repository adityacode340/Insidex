$ErrorActionPreference = "Continue"
$taskName = "InsideX Monitoring Agent"
$settingsDirectory = Join-Path $env:LOCALAPPDATA "InsideX"
$settingsPath = Join-Path $settingsDirectory "agent-settings.json"
$settings = $null
if (Test-Path -LiteralPath $settingsPath) {
    try { $settings = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json } catch { }
}
$pythonPath = if ($settings) { $settings.pythonPath } else { (Get-Command python.exe -ErrorAction SilentlyContinue).Source }

Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue

# Stop only Python processes launched with this agent's exact script path.
$agentScript = (Join-Path $PSScriptRoot "agent.py").Replace("'", "''")
$matchingProcesses = Get-CimInstance Win32_Process -Filter "Name = 'python.exe' OR Name = 'pythonw.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine.Contains($agentScript) }
foreach ($process in $matchingProcesses) {
    Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
}

Write-Host "InsideX automatic startup has been removed for this Windows account."
Write-Host "The local buffer status is shown before removing the saved sign-in."
if ($pythonPath -and (Test-Path -LiteralPath $pythonPath)) {
    & $pythonPath (Join-Path $PSScriptRoot "agent.py") --status
}
Remove-Item -LiteralPath $settingsPath -Force -ErrorAction SilentlyContinue
Write-Host "The saved sign-in was removed. The non-secret employee identity, local logs, and queued events remain at $settingsDirectory unless you choose to delete them below."
$deleteLocalData = Read-Host "Permanently delete local pending events, rejected events, and agent logs from this Windows account [Y/N]"
if ($deleteLocalData -match '^(y|yes)$') {
    foreach ($fileName in @("agent-outbox.sqlite3", "agent-outbox.sqlite3-wal", "agent-outbox.sqlite3-shm", "agent-identity.json", "agent.lock", "agent.log", "agent.log.1", "agent.log.2", "agent.log.3", "agent.log.4", "agent.log.5", "agent-launcher.log", "agent-launcher.log.1", "agent-launcher.log.2", "agent-launcher.log.3")) {
        Remove-Item -LiteralPath (Join-Path $settingsDirectory $fileName) -Force -ErrorAction SilentlyContinue
    }
    Write-Host "Local InsideX activity buffer and logs were deleted."
} else {
    Write-Host "Local activity buffer and logs were kept at $settingsDirectory. They are not uploaded unless the agent is reconfigured for the same employee account."
}
