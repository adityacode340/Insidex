$ErrorActionPreference = "Continue"

$taskName = "InsideX Monitoring Agent"
$settingsPath = Join-Path $env:LOCALAPPDATA "InsideX\agent-settings.json"
if (-not (Test-Path -LiteralPath $settingsPath)) {
    Write-Host "InsideX is not installed for this Windows account. Run .\install-agent.ps1 first."
    exit 1
}

$settings = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
$taskInfo = Get-ScheduledTaskInfo -TaskName $taskName -ErrorAction SilentlyContinue

Write-Host "InsideX monitoring status"
Write-Host "========================="
Write-Host "Employee account: $($settings.email)"
Write-Host "Windows account: $($settings.windowsUser)"
Write-Host "Device: $($settings.deviceName)"
Write-Host "Backend: $($settings.apiBase)"
Write-Host "Automatic startup task: $(if ($task) { $task.State } else { 'not registered' })"
$agentScript = (Join-Path $PSScriptRoot "agent.py").Replace("'", "''")
$agentProcess = Get-CimInstance Win32_Process -Filter "Name = 'python.exe' OR Name = 'pythonw.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine.Contains($agentScript) } | Select-Object -First 1
Write-Host "Python agent process: $(if ($agentProcess) { "running (PID $($agentProcess.ProcessId))" } else { 'not running' })"
if ($taskInfo) {
    Write-Host "Last task start: $($taskInfo.LastRunTime)"
    Write-Host "Last task result: $($taskInfo.LastTaskResult) (0 means success)"
}

Write-Host ""
Write-Host "Agent diagnostics and collection scope:"
$agentScript = Join-Path $PSScriptRoot "agent.py"
& $settings.pythonPath $agentScript --status

Write-Host ""
Write-Host "Recent launcher messages:"
$launcherLog = Join-Path $env:LOCALAPPDATA "InsideX\agent-launcher.log"
if (Test-Path -LiteralPath $launcherLog) { Get-Content -LiteralPath $launcherLog -Tail 8 }
else { Write-Host "No launcher log has been written yet." }

Write-Host ""
Write-Host "To stop the background agent now: Stop-ScheduledTask -TaskName '$taskName'"
Write-Host "To remove automatic startup and its saved sign-in: .\uninstall-agent.ps1"
