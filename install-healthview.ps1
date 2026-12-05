# HealthView installer step (run by the setup wizard, or by hand from a Git clone).
#   powershell -ExecutionPolicy Bypass -File install-healthview.ps1 -HealthFolder "D:\Gesundheit"        (several folders: "D:\A|E:\B")
# -Lang de|en      starts the dashboard in that language (the DE/EN button in the dashboard still wins afterwards)
# -JarvisHud <dir> the static folder of a J.A.R.V.I.S. (OpenJarvis) install: a HealthView button is added to its HUD
# 1) uv   2) Python 3.12 environment (.venv)   3) packages   4) healthview-config.json + language   5) shortcuts (+ J.A.R.V.I.S. HUD)
# With -FromWizard -StatusFile <file> it writes "STEP n|text" lines that the wizard shows (5 steps). It never opens message boxes then:
# on error it writes "FAIL|reason", exits with code 1, and the wizard's last page shows the log path.
param([string]$HealthFolder = '', [switch]$FromWizard, [switch]$NoShortcut, [string]$StatusFile = '',
      [ValidateSet('', 'de', 'en')][string]$Lang = '', [string]$JarvisHud = '')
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
    $ErrorActionPreference = 'Continue'  # native stderr must not throw here, or the fallback dies silently
    foreach ($cand in @('py.exe', 'python.exe')) {
        $c = Get-Command $cand -ErrorAction SilentlyContinue
        if (-not $c) { continue }
        try {
            $args2 = if ($cand -eq 'py.exe') { @('-3', '-c', 'import sys;sys.version_info>=(3,10) and print(sys.executable)') } else { @('-c', 'import sys;sys.version_info>=(3,10) and print(sys.executable)') }
            $p = (& $c.Source @args2 2>$null | Select-Object -First 1)
            if ($p -and (Test-Path $p) -and ($p -notmatch 'WindowsApps')) { return $p }
        } catch {}
    }
    return $null
}

# Adds (or refreshes) a HealthView button in the J.A.R.V.I.S. HUD. Only hud-local.js is touched, between two markers,
# so running the setup again replaces the old block instead of adding a second one. The old file is kept as .bak-healthview.
function Add-JarvisHudLink([string]$StaticDir) {
    if (-not (Test-Path (Join-Path $StaticDir 'hud.html'))) { return $false }
    $file = Join-Path $StaticDir 'hud-local.js'
    $begin = '/* --- HealthView link: added by the HealthView installer --- */'
    $end = '/* --- end HealthView link --- */'
    $keep = ''
    if (Test-Path $file) {
        Copy-Item -LiteralPath $file -Destination ($file + '.bak-healthview') -Force
        $keep = Get-Content -LiteralPath $file -Raw -Encoding UTF8
        $i = $keep.IndexOf($begin); $j = $keep.IndexOf($end)
        if ($i -ge 0 -and $j -gt $i) { $keep = $keep.Remove($i, $j - $i + $end.Length) }
        $keep = $keep.TrimEnd() + "`r`n"
    }
    $block = @'
/* --- HealthView link: added by the HealthView installer --- */
/* Orange plus button, left of the home button: opens the HealthView dashboard in a new tab.
   HealthView must be running (desktop icon) - the button only opens its address. */
(function () {
  var HV = 'http://127.0.0.1:8790/';
  var st = document.createElement('style');
  st.textContent = '#hvBtn{position:fixed;z-index:61;top:10px;right:60px;width:40px;height:40px;padding:6px;background:rgba(0,16,26,.55);border:1px solid rgba(255,154,61,.35);cursor:pointer;opacity:.85}#hvBtn:hover{opacity:1;border-color:rgba(255,154,61,.85);background:rgba(255,154,61,.1)}#hvBtn svg{width:100%;height:100%;display:block}html.phn #hvBtn{z-index:15;top:122px;right:calc(50% - min(44vw,190px) + 36px);width:30px;height:30px;padding:4px}html.homeOpen #hvBtn{display:none}';
  document.head.appendChild(st);
  var b = document.createElement('button');
  b.id = 'hvBtn'; b.title = 'HealthView'; b.setAttribute('aria-label', 'HealthView');
  b.innerHTML = '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="6" y="2" width="4" height="12" fill="#ff9a3d"/><rect x="2" y="6" width="12" height="4" fill="#ff9a3d"/><rect x="7" y="3" width="2" height="10" fill="#0b1218"/><rect x="3" y="7" width="10" height="2" fill="#0b1218"/></svg>';
  b.onclick = function () { window.open(HV, '_blank', 'noopener'); };
  document.body.appendChild(b);
  /* chat and voice: 'open healthview' opens it too and is not sent to the AI */
  if (window.JarvisHud && JarvisHud.onAsk) JarvisHud.onAsk(function (text) {
    if (!/^\W*(?:please\s+)?(?:show|open)\s+(?:me\s+)?(?:my\s+|the\s+)?health\s?view\W*$/i.test(text)) return false;
    if (typeof add === 'function') { add('user', text); add('sys', 'HEALTHVIEW OPENING IN A NEW TAB.'); }
    window.open(HV, '_blank', 'noopener');
    return true;
  });
})();
/* --- end HealthView link --- */
'@
    Set-Content -LiteralPath $file -Value ($keep + $block) -Encoding UTF8
    return $true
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
        # The very first run can fail while Windows is still settling the freshly created Python folder and its
        # junction ("os error 448 - untrusted mount point"). The same command a moment later succeeds, so try twice.
        foreach ($try in 1, 2) {
            & $uv venv $venv --python 3.12 --allow-existing --managed-python
            if ($LASTEXITCODE -eq 0 -and (Test-Path $venvPy)) { $ok = $true; break }
            if ($try -eq 1) { Write-Host 'uv failed on the first try - waiting a moment and trying once more ...'; Start-Sleep -Seconds 3 }
        }
        if (-not $ok) {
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
    if (-not $ok) { Fail ("Could not create the Python environment. The lines above this one in the log say why. " +
                          "Usual causes: no internet, or Windows refused the Python folder link (os error 448), " +
                          "or no Python 3.10+ on this PC - then install Python 3.12 from python.org and run this setup again. Log: $Log") }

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
    if ($Lang) { $cfg['lang'] = $Lang }
    ($cfg | ConvertTo-Json) | Set-Content -Path $cfgFile -Encoding UTF8
    # the dashboard reads this file before anything else and starts in the setup language (the DE/EN button still wins later)
    if ($Lang) {
        $webDir = Join-Path $HV 'app\web'
        if (Test-Path $webDir) {
            $js = "/* Start language, written by the setup. The DE/EN button in the dashboard overrides it. */`r`nwindow.HV_LANG_DEFAULT = '$Lang';`r`n"
            Set-Content -LiteralPath (Join-Path $webDir 'hv-lang.js') -Value $js -Encoding UTF8
        }
    }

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
    if ($JarvisHud) {
        try {
            if (Add-JarvisHudLink $JarvisHud) { Write-Host "Added HealthView to the J.A.R.V.I.S. HUD ($JarvisHud)." }
            else { Write-Host "No J.A.R.V.I.S. HUD found in $JarvisHud - skipped." }
        } catch { Write-Host "Could not change the J.A.R.V.I.S. HUD: $($_.Exception.Message)" }
    }
    Write-Host 'HealthView installed.'
    Stop-Transcript | Out-Null
    exit 0
} catch {
    Fail ($_.Exception.Message)
}
