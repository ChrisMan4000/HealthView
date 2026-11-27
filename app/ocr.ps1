# HealthView OCR helper: uses the OCR engine built into Windows 10/11 (no install).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File ocr.ps1 -ListFile in.txt -OutFile out.jsonl
# in.txt = one image path per line (UTF-8). out.jsonl = one JSON object per line: {"path":..,"text":..,"err":..}
param([Parameter(Mandatory=$true)][string]$ListFile,[Parameter(Mandatory=$true)][string]$OutFile,[string]$Lang='')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics,ContentType=WindowsRuntime]
$null=[Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]
function Await($op,[Type]$t){$task=$asTask.MakeGenericMethod($t).Invoke($null,@($op));$null=$task.Wait(-1);$task.Result}
$engine=$null
if($Lang){try{$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($Lang))}catch{}}
if(-not $engine){$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()}
$enc=New-Object System.Text.UTF8Encoding($false)
$w=New-Object System.IO.StreamWriter($OutFile,$false,$enc)
if(-not $engine){$w.WriteLine('{"path":"","text":"","err":"no Windows OCR language installed"}');$w.Close();exit 2}
$max=[Windows.Media.Ocr.OcrEngine]::MaxImageDimension
foreach($p in [System.IO.File]::ReadAllLines($ListFile,$enc)){
  if(-not $p){continue}
  $o=[ordered]@{path=$p;text='';err='';w=0;h=0;lines=@()}
  try{
    $f=Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($p)) ([Windows.Storage.StorageFile])
    $s=Await ($f.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $d=Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $big=[Math]::Max($d.PixelWidth,$d.PixelHeight);$k=1.0
    if($big -gt $max){$k=$max/$big}
    $tr=New-Object Windows.Graphics.Imaging.BitmapTransform
    $tr.ScaledWidth=[uint32]([Math]::Floor($d.PixelWidth*$k));$tr.ScaledHeight=[uint32]([Math]::Floor($d.PixelHeight*$k))
    $b=Await ($d.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8,[Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied,$tr,[Windows.Graphics.Imaging.ExifOrientationMode]::RespectExifOrientation,[Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $r=Await ($engine.RecognizeAsync($b)) ([Windows.Media.Ocr.OcrResult])
    $o.text=(($r.Lines|ForEach-Object{$_.Text}) -join "`n")
    $o.w=$b.PixelWidth;$o.h=$b.PixelHeight
    $o.lines=@($r.Lines|ForEach-Object{
      $x1=1e9;$y1=1e9;$x2=0;$y2=0
      foreach($wd in $_.Words){$q=$wd.BoundingRect;if($q.X -lt $x1){$x1=$q.X};if($q.Y -lt $y1){$y1=$q.Y};if($q.X+$q.Width -gt $x2){$x2=$q.X+$q.Width};if($q.Y+$q.Height -gt $y2){$y2=$q.Y+$q.Height}}
      $ws=@($_.Words);$sl=0
      if($ws.Count -ge 2){$a=$ws[0].BoundingRect;$z=$ws[$ws.Count-1].BoundingRect;$dx=($z.X+$z.Width/2)-($a.X+$a.Width/2);if($dx -gt 1){$sl=(($z.Y+$z.Height/2)-($a.Y+$a.Height/2))/$dx}}
      ,@($_.Text,[int]$x1,[int]$y1,[int]($x2-$x1),[int]($y2-$y1),[Math]::Round($sl,4),[int]($ws[0].BoundingRect.Height))
    })
    $s.Dispose()
  }catch{$o.err=$_.Exception.Message}
  $w.WriteLine(($o|ConvertTo-Json -Compress -Depth 5));$w.Flush()
}
$w.Close()
