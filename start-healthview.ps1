# HealthView launcher: starts the local server (127.0.0.1:8790) and opens the dashboard.
$ErrorActionPreference = 'Stop'
$HV  = $PSScriptRoot
$Url = 'http://127.0.0.1:8790/'
$Log = Join-Path $HV 'data\server.log'
New-Item -ItemType Directory -Force -Path (Join-Path $HV 'data') | Out-Null
function Test-HV { try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri ($Url + 'api/hello')).StatusCode -eq 200 } catch { $false } }
$Py = Join-Path $HV '.venv\Scripts\pythonw.exe'
if (-not (Test-Path $Py)) { $c = Get-Command pythonw.exe -ErrorAction SilentlyContinue; if ($c) { $Py = $c.Source } }
if (-not (Test-Path $Py)) {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show('HealthView needs Python. Run install-healthview.ps1 first.', 'HealthView') | Out-Null; exit 1
}
function Test-Stale {
    try {
        $r = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri ($Url + 'api/hello')).Content | ConvertFrom-Json
        if (-not $r.server_started) { return $true }
        $new = (Get-ChildItem $App -Recurse -File -Include *.py,*.js,*.css,*.html -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '__pycache__' } | Measure-Object -Property LastWriteTimeUtc -Maximum).Maximum
        return ($new -gt [DateTimeOffset]::FromUnixTimeSeconds([int64]$r.server_started).UtcDateTime)
    } catch { return $false }
}
if ((Test-HV) -and (Test-Stale)) { foreach ($x in (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)) { Stop-Process -Id $x.OwningProcess -Force -ErrorAction SilentlyContinue }; Start-Sleep -Milliseconds 800 }
if (Test-HV) { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Method Post -Body '{}' -ContentType 'application/json' -Headers @{ 'X-HV-Kick' = (Get-Content (Join-Path $env:TEMP 'healthview-kick-token.txt') -Raw).Trim() } -Uri ($Url + 'api/kick') | Out-Null } catch {} }
else {
    Start-Process -FilePath $Py -ArgumentList ('"' + (Join-Path $HV 'app\server.py') + '"') -WorkingDirectory (Join-Path $HV 'app') -WindowStyle Hidden -RedirectStandardError $Log
    $ok = $false; for ($i = 0; $i -lt 40; $i++) { Start-Sleep -Milliseconds 300; if (Test-HV) { $ok = $true; break } }
    if (-not $ok) { Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show("Server did not start. See:`n$Log", 'HealthView') | Out-Null; exit 1 }
}
Start-Process $Url
