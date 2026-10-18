$ErrorActionPreference = "Stop"

$settingsDirectory = Join-Path $env:LOCALAPPDATA "InsideX"
$settingsPath = Join-Path $settingsDirectory "agent-settings.json"
$outputLog = Join-Path $settingsDirectory "agent-output.log"
$errorLog = Join-Path $settingsDirectory "agent-errors.log"
$agentScript = Join-Path $PSScriptRoot "agent.py"

function Write-AgentLauncherLog($message) {
    $line = "{0:u} {1}" -f [DateTime]::UtcNow, $message
    Add-Content -LiteralPath (Join-Path $settingsDirectory "agent-launcher.log") -Value $line -Encoding UTF8
}

if (-not (Test-Path -LiteralPath $settingsPath)) {
    Write-AgentLauncherLog "Agent setup is missing. Run install-agent.ps1."
    exit 1
}

$settings = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json
$securePassword = ConvertTo-SecureString $settings.encryptedPassword
$credential = [PSCredential]::new($settings.email, $securePassword)
$refreshAfter = [TimeSpan]::FromHours(20)

while ($true) {
    $login = $null
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($credential.Password)
    try {
        $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
        $login = Invoke-RestMethod -Method Post -Uri "$($settings.apiBase)/auth/login" `
            -ContentType "application/json" -TimeoutSec 15 `
            -Body (@{ email = $credential.UserName; password = $password } | ConvertTo-Json -Compress)
    } catch {
        Write-AgentLauncherLog "Could not sign in to InsideX; retrying in 30 seconds. $($_.Exception.Message)"
        Start-Sleep -Seconds 30
        continue
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
        $password = $null
    }

    if (-not $login.token -or $login.user.role -ne "employee") {
        Write-AgentLauncherLog "The saved InsideX account is unavailable or is not an employee account; retrying in 30 seconds."
        Start-Sleep -Seconds 30
        continue
    }

    $env:INSIDEX_API_URL = $settings.apiBase
    $env:INSIDEX_AGENT_TOKEN = $login.token
    $env:INSIDEX_DEVICE_ID = $settings.deviceId
    $env:INSIDEX_DEVICE_NAME = $settings.deviceName
    $env:INSIDEX_USERNAME = $settings.windowsUser
    Write-AgentLauncherLog "Starting the monitoring agent for $($credential.UserName)."

    $arguments = "-u `"$agentScript`""
    try {
        $agentProcess = Start-Process -FilePath $settings.pythonPath -ArgumentList $arguments `
            -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput $outputLog -RedirectStandardError $errorLog
        $uptime = [Diagnostics.Stopwatch]::StartNew()

        while (-not $agentProcess.HasExited -and $uptime.Elapsed -lt $refreshAfter) {
            Start-Sleep -Seconds 10
            $agentProcess.Refresh()
        }

        if (-not $agentProcess.HasExited) {
            Write-AgentLauncherLog "Refreshing the agent session before its one-day sign-in token expires."
            Stop-Process -Id $agentProcess.Id -Force
            $agentProcess.WaitForExit()
        } else {
            Write-AgentLauncherLog "The monitoring agent stopped with exit code $($agentProcess.ExitCode); restarting in 15 seconds."
        }
    } catch {
        Write-AgentLauncherLog "Could not start the monitoring agent; retrying in 30 seconds. $($_.Exception.Message)"
        Start-Sleep -Seconds 30
    } finally {
        $env:INSIDEX_AGENT_TOKEN = $null
    }

    Start-Sleep -Seconds 15
}
