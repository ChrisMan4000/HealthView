# Stops the HealthView server (it also stops by itself after 3 hours without use).
$c = Get-NetTCPConnection -LocalPort 8790 -State Listen -ErrorAction SilentlyContinue
if ($c) { foreach ($x in $c) { Stop-Process -Id $x.OwningProcess -Force; "HealthView stopped (PID $($x.OwningProcess))." } }
else { 'HealthView is not running.' }
