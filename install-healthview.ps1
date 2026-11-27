# HealthView installer step (run by the setup wizard, or by hand from a Git clone).
#   powershell -ExecutionPolicy Bypass -File install-healthview.ps1 -HealthFolder "D:\Gesundheit"        (several folders: "D:\A|E:\B")
# 1) uv   2) Python 3.12 environment (.venv)   3) packages   4) healthview-config.json   5) shortcuts
# With -FromWizard -StatusFile <file> it writes "STEP n|text" lines that the wizard shows (5 steps). It never opens message boxes then:
# on error it writes "FAIL|reason", exits with code 1, and the wizard's last page shows the log path.
param([string]$HealthFolder = '', [switch]$FromWizard, [switch]$NoShortcut, [string]$StatusFile = '')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$HV = $PSScriptRoot
New-Item -ItemType Directory -Force -Path (Join-Path $HV 'data') | Out-Null
$Log = Join-Path $HV 'data\install.log'
Start-Transcript -Path $Log -Force | Out-Null
$StepCount = 5

function Write-Status([string]$line) {
    if ($StatusFile) { try { Add-Content -LiteralPath $StatusFile -Value $line -Encoding UTF8 } catch {} }
}
function Step([int]$n, [string]$text) {
    Write-Host ''; Write-Host "[$n/$StepCount] $text" -ForegroundColor Cyan
    Write-Status "STEP $n|$text"
}
function Fail([string]$msg) {
    Write-Host "ERROR: $msg" -ForegroundColor Red
    Write-Status "FAIL|$msg"
    try { Stop-Transcript | Out-Null } catch {}
    if (-not $FromWizard) { Write-Host "Log: $Log" }
    exit 1
}

# First usable Python 3.10+ already on this PC (fallback when uv cannot download its own Python)
function Find-SystemPython {
    foreach ($cand in @('py.exe', 'python.exe')) {
        $c = Get-Command $cand -ErrorAction SilentlyContinue
        if (-not $c) { continue }
        try {
            $args2 = if ($cand -eq 'py.exe') { @('-3', '-c', 'import sys;print(sys.executable if sys.version_info>=(3,10) else "")') } else { @('-c', 'import sys;print(sys.executable if sys.version_info>=(3,10) else "")') }
            $p = (& $c.Source @args2 2>$null | Select-Object -First 1)
            if ($p -and (Test-Path $p) -and ($p -notmatch 'WindowsApps')) { return $p }
        } catch {}
    }
    return $null
}

try {
    # --- 1) uv (small Python manager from astral.sh)
    Step 1 'Getting the Python manager (uv)'
    $uv = (Get-Command uv.exe -ErrorAction SilentlyContinue).Source
    if (-not $uv) { $c = Join-Path $env:USERPROFILE '.local\bin\uv.exe'; if (Test-Path $c) { $uv = $c } }
    if (-not $uv) {
        Write-Host 'Installing uv ...'
        try { powershell -NoProfile -ExecutionPolicy Bypass -Command 'irm https://astral.sh/uv/install.ps1 | iex' } catch { Write-Host "uv install: $($_.Exception.Message)" }
        $c = Join-Path $env:USERPROFILE '.local\bin\uv.exe'
        if (Test-Path $c) { $uv = $c }
    }

    # --- 2) Python environment (Python lives inside the app folder: independent of other uv/Python installs and OneDrive-redirected folders)
    Step 2 'Creating the Python environment'
    $venv = Join-Path $HV '.venv'
    $venvPy = Join-Path $venv 'Scripts\python.exe'
    $ok = $false
    if ($uv) {
        $env:UV_PYTHON_INSTALL_DIR = Join-Path $HV 'python'
        & $uv venv $venv --python 3.12 --allow-existing --managed-python
        if ($LASTEXITCODE -eq 0 -and (Test-Path $venvPy)) { $ok = $true }
        else {
            Write-Host 'uv could not install its own Python - trying a Python that is already on this PC ...'
            Remove-Item Env:UV_PYTHON_INSTALL_DIR -ErrorAction SilentlyContinue
            $sys = Find-SystemPython
            if ($sys) { & $uv venv $venv --python $sys --allow-existing; if ($LASTEXITCODE -eq 0 -and (Test-Path $venvPy)) { $ok = $true } }
        }
    }
    if (-not $ok) {
        $sys = Find-SystemPython
        if ($sys) { & $sys -m venv $venv; if ($LASTEXITCODE -eq 0 -and (Test-Path $venvPy)) { $ok = $true } }
    }
    if (-not $ok) { Fail 'Could not create the Python environment (needs internet, or install Python 3.12 from python.org and run this setup again).' }

    # --- 3) packages
    Step 3 'Installing packages (a few minutes)'
    $req = Join-Path $HV 'requirements.txt'
    if ($uv) { & $uv pip install --python $venvPy -r $req }
    else { & $venvPy -m pip install --disable-pip-version-check -r $req }
    if ($LASTEXITCODE -ne 0) { Fail 'Could not install the Python packages (needs internet).' }

    # --- 4) config (health folder)
    Step 4 'Saving your health folder'
    $cfgFile = Join-Path $HV 'healthview-config.json'
    $cfg = @{}
    if (Test-Path $cfgFile) { try { (Get-Content $cfgFile -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $cfg[$_.Name] = $_.Value } } catch {} }
    # several folders are separated by |
    $folders = @($HealthFolder -split '\|' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    if ($folders.Count -gt 0) {
        foreach ($f in $folders) { New-Item -ItemType Directory -Force -Path $f | Out-Null }
        $cfg['roots'] = @($folders)
        $cfg['root'] = $folders[0]
    }
    if (-not $cfg.ContainsKey('root')) { $cfg['root'] = [Environment]::GetFolderPath('MyDocuments') }
    ($cfg | ConvertTo-Json) | Set-Content -Path $cfgFile -Encoding UTF8

    # --- 5) shortcuts (desktop + start menu)
    Step 5 'Creating the desktop icon'
    if (-not $NoShortcut) {
        $sh = New-Object -ComObject WScript.Shell
        $targets = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))
        foreach ($dir in $targets) {
            $lnk = $sh.CreateShortcut((Join-Path $dir 'HealthView.lnk'))
            $lnk.TargetPath = 'powershell.exe'
            $lnk.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $HV 'start-healthview.ps1') + '"'
            $lnk.WorkingDirectory = $HV
            $lnk.IconLocation = (Join-Path $HV 'healthview.ico')
            $lnk.Save()
        }
    }
    Write-Host 'HealthView installed.'
    Stop-Transcript | Out-Null
    exit 0
} catch {
    Fail ($_.Exception.Message)
}
