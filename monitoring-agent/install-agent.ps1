$ErrorActionPreference = "Stop"

$taskName = "InsideX Monitoring Agent"
$agentDirectory = $PSScriptRoot
$agentScript = Join-Path $agentDirectory "agent.py"
$launcherScript = Join-Path $agentDirectory "run-agent.ps1"
$settingsDirectory = Join-Path $env:LOCALAPPDATA "InsideX"
$settingsPath = Join-Path $settingsDirectory "agent-settings.json"

if (-not (Test-Path -LiteralPath $agentScript)) {
    throw "agent.py was not found. Run this installer from the monitoring-agent folder."
}

$pythonCommand = Get-Command python.exe -ErrorAction SilentlyContinue
if (-not $pythonCommand) {
    throw "Python 3 was not found. Install Python 3, enable its PATH option, then run this installer again."
}
$pythonPath = $pythonCommand.Source
& $pythonPath --version
if ($LASTEXITCODE -ne 0) { throw "Python could not be started." }

Write-Host "Installing the InsideX agent's Python packages..."
& $pythonPath -m pip install -r (Join-Path $agentDirectory "requirements.txt")
if ($LASTEXITCODE -ne 0) { throw "Could not install the monitoring agent requirements." }

$apiBase = (Read-Host "InsideX backend URL (for example http://192.168.1.20:5000/api)").Trim().TrimEnd("/")
if (-not $apiBase) { throw "A backend URL is required." }
if ($apiBase -notmatch "/api$") { $apiBase = "$apiBase/api" }

$credential = Get-Credential -Message "Enter the InsideX employee account that owns this laptop's monitoring data"
if (-not $credential) { throw "Employee sign-in is required to install the agent." }

$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($credential.Password)
try {
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    $login = Invoke-RestMethod -Method Post -Uri "$apiBase/auth/login" `
        -ContentType "application/json" -TimeoutSec 15 `
        -Body (@{ email = $credential.UserName; password = $password } | ConvertTo-Json -Compress)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $password = $null
}

if (-not $login.token) { throw "InsideX sign-in did not return an agent token." }
if ($login.user.role -ne "employee") { throw "Use an employee account for a laptop monitoring agent. Admin accounts cannot be enrolled as employee devices." }

# ConvertFrom-SecureString uses Windows DPAPI for the current user. The task
# runs under that same account, so no plaintext password is written to disk.
$encryptedPassword = ConvertFrom-SecureString -SecureString $credential.Password
New-Item -ItemType Directory -Path $settingsDirectory -Force | Out-Null
$settings = @{
    apiBase = $apiBase
    email = $credential.UserName
    encryptedPassword = $encryptedPassword
    pythonPath = $pythonPath
    deviceId = $env:COMPUTERNAME
    deviceName = $env:COMPUTERNAME
    windowsUser = $env:USERNAME
}
$settings | ConvertTo-Json | Set-Content -LiteralPath $settingsPath -Encoding UTF8

$currentUser = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$actionArguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$launcherScript`""
$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $actionArguments -WorkingDirectory $agentDirectory
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $currentUser
$principal = New-ScheduledTaskPrincipal -UserId $currentUser -LogonType Interactive -RunLevel Limited
$taskSettings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -MultipleInstances IgnoreNew

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger `
    -Principal $principal -Settings $taskSettings `
    -Description "Starts the InsideX employee monitoring agent at Windows sign-in." -Force | Out-Null
Start-ScheduledTask -TaskName $taskName

Write-Host "InsideX is installed for $($login.user.name) on $env:COMPUTERNAME."
Write-Host "The agent runs in the background at Windows sign-in. Setup is saved for this Windows account."
Write-Host "Agent logs: $settingsDirectory\agent-output.log and agent-errors.log"
Write-Host "To remove automatic startup, run .\uninstall-agent.ps1 from this folder."
