param(
  [string]$Version='1.2.0',
  [string]$Commit,
  [Alias('GameDir')][string]$GameDirectory=(Join-Path (Split-Path $PSScriptRoot -Parent) 'game'),
  [Parameter(Mandatory=$true)][Alias('SourceDir')][string]$SourceDirectory,
  [string]$OutputFile=(Join-Path (Split-Path $PSScriptRoot -Parent) 'outputs\DinoStoryGarden-Setup-latest.exe')
)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$GameDirectory=(Resolve-Path -LiteralPath $GameDirectory).Path
$SourceDirectory=(Resolve-Path -LiteralPath $SourceDirectory).Path
# Compile from the exported revision, including the installer scripts themselves.
$installer=Join-Path $SourceDirectory 'installer'
$icon=Join-Path $installer 'DinoStoryGarden.ico'
if(!$Commit){$Commit=(& git -C $root rev-parse HEAD)}
if($Commit -notmatch '^[0-9a-f]{40}$' -or $Version -notmatch '^\d+\.\d+\.\d+$'){throw 'Supply the release commit and semantic version.'}
foreach($record in @((Join-Path $GameDirectory 'release-info.json'),(Join-Path $SourceDirectory 'SOURCE_RELEASE.json'))){
  $info=Get-Content -LiteralPath $record -Raw | ConvertFrom-Json
  if($info.sourceCommit -ne $Commit -or $info.version -ne $Version){throw "Mismatched staged release metadata: $record"}
}
foreach($required in 'android\app\build.gradle','android\gradle\wrapper\gradle-wrapper.jar','game\index.html','installer\Install-Worker.ps1','installer\DinoStoryGarden.ico','scripts\prepare-release.cjs'){
  if(!(Test-Path -LiteralPath (Join-Path $SourceDirectory $required) -PathType Leaf)){throw "Missing release source: $required"}
}
$compiler='C:\Program Files (x86)\NSIS\makensis.exe'
if(!(Test-Path -LiteralPath $compiler)){throw 'NSIS compiler is required. See https://nsis.sourceforge.io/'}
if(!(Test-Path -LiteralPath (Join-Path $GameDirectory 'index.html'))){throw 'Canonical game source is missing.'}
$stage=Join-Path $root 'work\installer-build'
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$staging=Join-Path $stage ([guid]::NewGuid().ToString('N'))
$payload=Join-Path $staging 'payload'
$source=Join-Path $staging 'source'
New-Item -ItemType Directory -Path (Join-Path $payload 'Game'),$source -Force | Out-Null
Get-ChildItem -LiteralPath $GameDirectory -Force | Copy-Item -Destination (Join-Path $payload 'Game') -Recurse
Copy-Item -LiteralPath $icon -Destination (Join-Path $payload 'DinoStoryGarden.ico')
Copy-Item -LiteralPath (Join-Path $installer 'Launch-Game.ps1') -Destination (Join-Path $payload 'Launch-Game.ps1')
foreach($mode in @('Garden','Safari')){
  $vbs=@'
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & folder & "\Launch-Game.ps1"" -Mode MODE", 0, False
'@
  $vbs.Replace('MODE',$mode) | Set-Content -LiteralPath (Join-Path $payload ('Play '+$mode+'.vbs')) -Encoding ASCII
  $portableName=if($mode -eq 'Garden'){'Play Dino Story Garden.cmd'}else{'Play Cretaceous Safari.cmd'}
  ('@echo off'+"`r`n"+'start "" "%SystemRoot%\System32\wscript.exe" "%~dp0..\Play '+$mode+'.vbs"'+"`r`n") | Set-Content -LiteralPath (Join-Path $payload ('Game\'+$portableName)) -Encoding ASCII
}
Get-ChildItem -LiteralPath $SourceDirectory -Force | Copy-Item -Destination $source -Recurse
# Include per-file hashes in a separate embedded manifest. The NSIS-generated
# uninstaller is checked when it is written and added to the installed manifest.
function Get-Inventory([string]$Base){
  foreach($file in (Get-ChildItem -LiteralPath $Base -Force -File -Recurse | Sort-Object FullName)){
    $relative=$file.FullName.Substring($Base.Length+1)
    if($relative -match '(^|\\)(\.git|\.gradle|node_modules|android-signing|signing\.properties|local\.properties|\.env|\.ssh)(\\|$)|\.(apk|jks|keystore|p12|pem|exe)$'){throw "Excluded file in release inputs: $relative"}
    [ordered]@{path=$relative;bytes=$file.Length;sha256=(Get-FileHash -LiteralPath $file.FullName).Hash.ToLowerInvariant()}
  }
}
$inventory=[ordered]@{version=$Version;sourceCommit=$Commit;payload=@(Get-Inventory $payload);source=@(Get-Inventory $source)}
$inventoryFile=Join-Path $staging 'package.json'
$inventory | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $inventoryFile -Encoding UTF8
$sourceBytes=($inventory.source | ForEach-Object { $_.bytes } | Measure-Object -Sum).Sum
$payloadBytes=($inventory.payload | ForEach-Object { $_.bytes } | Measure-Object -Sum).Sum
$sourceMiB=[Math]::Ceiling($sourceBytes/1MB)
$payloadMiB=[Math]::Ceiling($payloadBytes/1MB)+1
New-Item -ItemType Directory -Path (Split-Path $OutputFile -Parent) -Force | Out-Null
$candidate=Join-Path $staging 'DinoStoryGarden-Setup.exe'
$args=@('/V2',('/DRELEASE_VERSION='+$Version),('/DSOURCE_COMMIT='+$Commit),('/DOUTPUT_FILE='+$candidate),('/DPAYLOAD_DIR='+$payload),('/DSOURCE_DIR='+$source),('/DICON_FILE='+$icon),('/DINVENTORY_FILE='+$inventoryFile),('/DSOURCE_MIB='+$sourceMiB),('/DRUNTIME_MIB='+$payloadMiB),('/DWORKER_FILE='+(Join-Path $installer 'Install-Worker.ps1')),(Join-Path $installer 'DinoStoryGarden.nsi'))
& $compiler @args
if($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $candidate)){throw 'Installer compilation failed.'}
Copy-Item -LiteralPath $candidate -Destination $OutputFile -Force
$metadata=[ordered]@{version=$Version;sourceCommit=$Commit;setup=[IO.Path]::GetFileName($OutputFile);sha256=(Get-FileHash -LiteralPath $OutputFile -Algorithm SHA256).Hash.ToLowerInvariant();bytes=(Get-Item -LiteralPath $OutputFile).Length;compiler='NSIS';payloadBytes=$payloadBytes;sourceBytes=$sourceBytes;inventorySha256=(Get-FileHash -LiteralPath $inventoryFile).Hash.ToLowerInvariant();sourceOption='Complete Windows, Android and shared source. Separate extraction supported.'}
$metadata | ConvertTo-Json | Set-Content -LiteralPath ($OutputFile+'.json') -Encoding UTF8
# Retain stage and package.json in work/ for post-build verification.
$metadata | ConvertTo-Json
