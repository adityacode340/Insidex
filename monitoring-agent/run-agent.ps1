$ErrorActionPreference = "Stop"

$settingsDirectory = Join-Path $env:LOCALAPPDATA "InsideX"
$settingsPath = Join-Path $settingsDirectory "agent-settings.json"
$agentScript = Join-Path $PSScriptRoot "agent.py"

function Write-AgentLauncherLog($message) {
    $launcherLog = Join-Path $settingsDirectory "agent-launcher.log"
    if (Test-Path -LiteralPath $launcherLog) {
        $size = (Get-Item -LiteralPath $launcherLog).Length
        if ($size -ge 524288) {
            for ($index = 3; $index -ge 1; $index--) {
                $source = if ($index -eq 1) { $launcherLog } else { "$launcherLog.$($index - 1)" }
                $destination = "$launcherLog.$index"
                if (Test-Path -LiteralPath $source) { Move-Item -LiteralPath $source -Destination $destination -Force }
            }
        }
    }
    $line = "{0:u} {1}" -f [DateTime]::UtcNow, $message
    Add-Content -LiteralPath $launcherLog -Value $line -Encoding UTF8
}

if (-not (Test-Path -LiteralPath $settingsPath)) {
    Write-AgentLauncherLog "Agent setup is missing. Run install-agent.ps1."
    exit 1
}

try {
    $settings = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json
} catch {
    Write-AgentLauncherLog "Agent settings could not be read. Re-run install-agent.ps1. $($_.Exception.Message)"
    exit 1
}
if (-not $settings.monitoringAcknowledgedAt) {
    Write-AgentLauncherLog "Collection disclosure acknowledgement is missing. Review the policy and re-run install-agent.ps1."
    exit 1
}
try {
    $securePassword = ConvertTo-SecureString $settings.encryptedPassword
} catch {
    Write-AgentLauncherLog "Windows could not decrypt the saved employee credential. Re-run install-agent.ps1 as this Windows account. $($_.Exception.Message)"
    exit 1
}
$credential = [PSCredential]::new($settings.email, $securePassword)
$suspensionLogged = $false
$instanceConflictLogged = $false
$offlineStartLogged = $false
$missingIdentityLogged = $false

while ($true) {
    $login = $null
    $offlineStart = $false
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($credential.Password)
    try {
        $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
        $login = Invoke-RestMethod -Method Post -Uri "$($settings.apiBase)/auth/login" `
            -ContentType "application/json" -TimeoutSec 15 `
            -Body (@{ email = $credential.UserName; password = $password } | ConvertTo-Json -Compress)
    } catch {
        $failure = $_.Exception.Message
        if ($_.ErrorDetails.Message) { $failure = $_.ErrorDetails.Message }
        if ($failure -match 'ACCOUNT_SUSPENDED|suspended') {
            if (-not $suspensionLogged) {
                Write-AgentLauncherLog "InsideX employee account is suspended. Monitoring is stopped; the launcher will check for administrator restoration."
                $suspensionLogged = $true
            }
            Start-Sleep -Seconds 60
            continue
        }
        $statusCode = 0
        try { $statusCode = [int]$_.Exception.Response.StatusCode } catch { }
        if ($statusCode -ge 400 -and $statusCode -lt 500 -and $statusCode -notin @(408, 425, 429)) {
            Write-AgentLauncherLog "Saved employee sign-in was rejected (HTTP $statusCode). Monitoring will not start. Re-run install-agent.ps1 to review access and credentials. $failure"
            exit 1
        }
        if (-not $settings.employeeId) {
            if (-not $missingIdentityLogged) {
                Write-AgentLauncherLog "Backend is unavailable and this installation has no saved employee ID for safe local buffering. Re-run install-agent.ps1 when the backend is online."
                $missingIdentityLogged = $true
            }
            Start-Sleep -Seconds 30
            continue
        }
        $offlineStart = $true
        if (-not $offlineStartLogged) {
            Write-AgentLauncherLog "Backend is unavailable. Starting the enrolled agent in local-buffer mode; events will sync after authentication returns."
            $offlineStartLogged = $true
        }
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
        $password = $null
    }

    if (-not $offlineStart -and (-not $login.token -or $login.user.role -ne "employee")) {
        Write-AgentLauncherLog "The saved InsideX account is unavailable or is not an employee account. Re-run install-agent.ps1 after correcting the account."
        exit 1
    }
    if (-not $offlineStart) { $suspensionLogged = $false; $offlineStartLogged = $false }
    if (-not $offlineStart -and $settings.employeeId -and $settings.employeeId -ne $login.user.id) {
        Write-AgentLauncherLog "The saved email now belongs to a different account identity. Pending events were not sent. Re-run install-agent.ps1 to confirm account ownership."
        exit 1
    }
    if (-not $offlineStart -and -not $settings.employeeId) {
        $settings.employeeId = $login.user.id
        $settings | ConvertTo-Json | Set-Content -LiteralPath $settingsPath -Encoding UTF8
    }

    $env:INSIDEX_API_URL = $settings.apiBase
    $env:INSIDEX_AGENT_TOKEN = if ($offlineStart) { $null } else { $login.token }
    $env:INSIDEX_AGENT_USER_ID = $settings.employeeId
    $env:INSIDEX_MONITORING_ACKNOWLEDGED = "1"
    $env:INSIDEX_AUTO_START = if ($offlineStart) { "1" } else { $null }
    $env:INSIDEX_DEVICE_ID = $settings.deviceId
    $env:INSIDEX_DEVICE_NAME = $settings.deviceName
    $env:INSIDEX_USERNAME = $settings.windowsUser
    if ($offlineStart) { Write-AgentLauncherLog "Starting the monitoring agent for $($credential.UserName) with local buffering only." }
    else { Write-AgentLauncherLog "Starting the monitoring agent for $($credential.UserName)." }

    $arguments = "-u `"$agentScript`""
    try {
        $agentProcess = Start-Process -FilePath $settings.pythonPath -ArgumentList $arguments `
            -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru

        while (-not $agentProcess.HasExited) {
            Start-Sleep -Seconds 10
            $agentProcess.Refresh()
        }

        if ($agentProcess.ExitCode -eq 75) {
            if (-not $instanceConflictLogged) {
                Write-AgentLauncherLog "Another InsideX agent instance is already running for this Windows account; waiting before retrying."
                $instanceConflictLogged = $true
            }
            Start-Sleep -Seconds 60
            continue
        } else {
            $instanceConflictLogged = $false
            Write-AgentLauncherLog "The monitoring agent stopped with exit code $($agentProcess.ExitCode); queued events remain on this device and the agent will restart."
        }
    } catch {
        Write-AgentLauncherLog "Could not start the monitoring agent; retrying in 30 seconds. $($_.Exception.Message)"
        Start-Sleep -Seconds 30
    } finally {
        $env:INSIDEX_AGENT_TOKEN = $null
        $env:INSIDEX_AGENT_USER_ID = $null
        $env:INSIDEX_MONITORING_ACKNOWLEDGED = $null
        $env:INSIDEX_AUTO_START = $null
    }

    Start-Sleep -Seconds 15
}
