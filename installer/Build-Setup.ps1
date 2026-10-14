param(
  [string]$Version='1.1.0',
  [string]$Commit,
  [Alias('GameDir')][string]$GameDirectory=(Join-Path (Split-Path $PSScriptRoot -Parent) 'game'),
  [Alias('SourceDir')][string]$SourceDirectory,
  [string]$OutputFile=(Join-Path (Split-Path $PSScriptRoot -Parent) 'outputs\DinoStoryGarden-Setup-latest.exe')
)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
if(!$Commit){$Commit=(& git -C $root rev-parse HEAD 2>$null);if(!$Commit){$Commit='unrecorded'}}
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
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Launch-Game.ps1') -Destination (Join-Path $payload 'Launch-Game.ps1')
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
if($SourceDirectory){
  Get-ChildItem -LiteralPath $SourceDirectory -Force | Copy-Item -Destination $source -Recurse
}else{
  # The optional source is editable code; the shared runtime assets are installed once in Game.
  foreach($file in (Get-ChildItem -LiteralPath $GameDirectory -Recurse -File)){
    $relative=$file.FullName.Substring($GameDirectory.TrimEnd('\').Length+1)
    if($relative -match '(^|[\\/])assets[\\/]' -or $file.Extension -notin @('.js','.html','.css','.json','.md','.cmd')){continue}
    $target=Join-Path $source ('game\'+$relative);New-Item -ItemType Directory -Path (Split-Path $target -Parent) -Force | Out-Null
    Copy-Item -LiteralPath $file.FullName -Destination $target
  }
  New-Item -ItemType Directory -Path (Join-Path $source 'installer') -Force | Out-Null
  Get-ChildItem -LiteralPath $PSScriptRoot -File | Copy-Item -Destination (Join-Path $source 'installer')
  @"
Dino Story Garden $Version - editable source
Source commit: $Commit

Game code is in game/. Shared art, sound, model data and bundled libraries remain in ../Game/ so the installed package keeps one copy of its media. To make an independent development copy, copy those assets and vendor directories from ../Game/ into the corresponding game/ directories here. Edited source files are retained during upgrade and uninstall.

The original canonical Git repository is the release-history source of truth. This optional folder is a source snapshot, not a second Git repository.
"@ | Set-Content -LiteralPath (Join-Path $source 'SOURCE-README.txt') -Encoding UTF8
}
New-Item -ItemType Directory -Path (Split-Path $OutputFile -Parent) -Force | Out-Null
$candidate=Join-Path $staging 'DinoStoryGarden-Setup.exe'
$args=@('/V2',('/DRELEASE_VERSION='+$Version),('/DSOURCE_COMMIT='+$Commit),('/DOUTPUT_FILE='+$candidate),('/DPAYLOAD_DIR='+$payload),('/DSOURCE_DIR='+$source),('/DWORKER_FILE='+(Join-Path $PSScriptRoot 'Install-Worker.ps1')),(Join-Path $PSScriptRoot 'DinoStoryGarden.nsi'))
& $compiler @args
if($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $candidate)){throw 'Installer compilation failed.'}
Copy-Item -LiteralPath $candidate -Destination $OutputFile -Force
$metadata=[ordered]@{version=$Version;sourceCommit=$Commit;setup=[IO.Path]::GetFileName($OutputFile);sha256=(Get-FileHash -LiteralPath $OutputFile -Algorithm SHA256).Hash.ToLowerInvariant();bytes=(Get-Item -LiteralPath $OutputFile).Length;compiler='NSIS';sourceOption='Editable code snapshot; shared media installed once in Game'}
$metadata | ConvertTo-Json | Set-Content -LiteralPath ($OutputFile+'.json') -Encoding UTF8
if(!([IO.Path]::GetFullPath($staging)).StartsWith(([IO.Path]::GetFullPath($stage).TrimEnd('\')+'\'),[StringComparison]::OrdinalIgnoreCase)){throw 'Unsafe build cleanup path.'}
Remove-Item -LiteralPath $staging -Recurse -Force
$metadata | ConvertTo-Json
