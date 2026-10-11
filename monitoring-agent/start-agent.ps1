$ErrorActionPreference = "Stop"

$apiBase = Read-Host "InsideX backend URL (for example http://192.168.1.20:5000/api)"
$credential = Get-Credential -Message "Sign in with the InsideX account that should own this laptop's activity"
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($credential.Password)
try {
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    $login = Invoke-RestMethod -Method Post -Uri "$($apiBase.TrimEnd('/'))/auth/login" `
        -ContentType "application/json" `
        -Body (@{ email = $credential.UserName; password = $password } | ConvertTo-Json)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $password = $null
}

if (-not $login.token) { throw "InsideX sign-in did not return an agent token." }

$env:INSIDEX_API_URL = $apiBase.TrimEnd('/')
$env:INSIDEX_AGENT_TOKEN = $login.token
$env:INSIDEX_DEVICE_ID = $env:COMPUTERNAME
$env:INSIDEX_DEVICE_NAME = $env:COMPUTERNAME
$env:INSIDEX_USERNAME = $env:USERNAME

Write-Host "Connected to InsideX as $($login.user.name). Press Ctrl+C to stop monitoring."
python -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw "Could not install the monitoring agent requirements." }
python agent.py
