$ErrorActionPreference = "Continue"
$taskName = "InsideX Monitoring Agent"
$settingsDirectory = Join-Path $env:LOCALAPPDATA "InsideX"
$settingsPath = Join-Path $settingsDirectory "agent-settings.json"

Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue

# Stop only Python processes launched with this agent's exact script path.
$agentScript = (Join-Path $PSScriptRoot "agent.py").Replace("'", "''")
$matchingProcesses = Get-CimInstance Win32_Process -Filter "Name = 'python.exe' OR Name = 'pythonw.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine.Contains($agentScript) }
foreach ($process in $matchingProcesses) {
    Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
}

Remove-Item -LiteralPath $settingsPath -Force -ErrorAction SilentlyContinue
Write-Host "InsideX automatic startup has been removed for this Windows account."
Write-Host "Local agent logs were kept at $settingsDirectory."
