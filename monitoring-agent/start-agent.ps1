$ErrorActionPreference = "Stop"

$apiBase = (Read-Host "InsideX backend URL (for example http://192.168.1.20:5000/api)").Trim().TrimEnd('/')
if (-not $apiBase) { throw "A backend URL is required." }
if ($apiBase -notmatch '/api$') { $apiBase = "$apiBase/api" }
try {
    $health = Invoke-RestMethod -Method Get -Uri "$apiBase/health" -TimeoutSec 10
    if (-not $health.success) { throw "Backend health check did not succeed." }
} catch {
    throw "Could not reach the InsideX backend at '$apiBase'. Check the URL and network. $($_.Exception.Message)"
}

$agentScript = Join-Path $PSScriptRoot "agent.py"
$pythonCommand = Get-Command python.exe -ErrorAction SilentlyContinue
if (-not $pythonCommand) { throw "Python 3 was not found in PATH." }
& $pythonCommand.Source $agentScript --policy
$acknowledgement = Read-Host "Confirm that the employee has been informed and has authorized monitoring [Y/N]"
if ($acknowledgement -notmatch '^(y|yes)$') { throw "Sign-in cancelled. Obtain and communicate authorization first." }

$credential = Get-Credential -Message "Sign in with the InsideX account that should own this laptop's activity"
if (-not $credential) { throw "Employee sign-in was cancelled." }
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($credential.Password)
try {
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    $login = Invoke-RestMethod -Method Post -Uri "$($apiBase.TrimEnd('/'))/auth/login" `
        -ContentType "application/json" -TimeoutSec 15 `
        -Body (@{ email = $credential.UserName; password = $password; role = "employee" } | ConvertTo-Json -Compress)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $password = $null
}

if (-not $login.token -or $login.user.role -ne "employee") { throw "Sign in with an active InsideX employee account." }

$env:INSIDEX_API_URL = $apiBase.TrimEnd('/')
$env:INSIDEX_AGENT_TOKEN = $login.token
$env:INSIDEX_AGENT_USER_ID = $login.user.id
$env:INSIDEX_MONITORING_ACKNOWLEDGED = "1"
$env:INSIDEX_DEVICE_ID = $env:COMPUTERNAME
$env:INSIDEX_DEVICE_NAME = $env:COMPUTERNAME
$env:INSIDEX_USERNAME = $env:USERNAME

Write-Host "Connected to InsideX as $($login.user.name). Press Ctrl+C to stop monitoring."
Write-Host "Events are buffered locally if the backend is unavailable and sent when the connection returns."
try {
    & $pythonCommand.Source -u $agentScript
} finally {
    Remove-Item Env:INSIDEX_AGENT_TOKEN -ErrorAction SilentlyContinue
    Remove-Item Env:INSIDEX_AGENT_USER_ID -ErrorAction SilentlyContinue
    Remove-Item Env:INSIDEX_MONITORING_ACKNOWLEDGED -ErrorAction SilentlyContinue
}
