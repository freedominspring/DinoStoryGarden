param([ValidateSet('Garden','Safari')][string]$Mode='Garden')
$ErrorActionPreference='Stop'
$installation=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'installation.json') -Raw | ConvertFrom-Json
$profile=Join-Path ([string]$installation.profilePath) $Mode
$candidates=@(
  (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
  (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
  (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
)
$browser=$candidates | Where-Object {Test-Path -LiteralPath $_ -PathType Leaf} | Select-Object -First 1
if(!$browser){Add-Type -AssemblyName System.Windows.Forms;[System.Windows.Forms.MessageBox]::Show('Install Microsoft Edge or Google Chrome, then open the game again.','Dino Story Garden') | Out-Null;exit 1}
$relative=if($Mode -eq 'Safari'){'Game\safari\index.html'}else{'Game\index.html'}
$url=([uri](Join-Path $PSScriptRoot $relative)).AbsoluteUri
$arguments=@('--app="'+$url+'"','--start-fullscreen','--no-first-run','--autoplay-policy=no-user-gesture-required','--user-data-dir="'+$profile+'"')
# The helper stays hidden; the game itself is the requested interactive window.
Start-Process -FilePath $browser -ArgumentList $arguments -WindowStyle Normal
