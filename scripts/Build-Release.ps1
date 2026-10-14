param([string]$SourceCommit='HEAD',[string]$Node,[switch]$SkipAndroid)
$ErrorActionPreference='Stop'
$repoRoot=Split-Path -Parent $PSScriptRoot
if(-not $Node){$nodeCommand=Get-Command node -ErrorAction SilentlyContinue;if($nodeCommand){$Node=$nodeCommand.Source}else{$Node=Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'}}
if(-not (Test-Path -LiteralPath $Node)){throw 'Install Node.js or supply -Node.'}
& $Node (Join-Path $PSScriptRoot 'prepare-release.cjs') $SourceCommit
if($LASTEXITCODE -ne 0){throw 'Release staging failed.'}
$stage=Get-Content -LiteralPath (Join-Path $repoRoot 'work/release-stage/stage-info.json') -Raw | ConvertFrom-Json
& (Join-Path $repoRoot 'installer/Build-Setup.ps1') -GameDir $stage.gameDir -SourceDir $stage.sourceDir -Version $stage.version -Commit $stage.sourceCommit
if($LASTEXITCODE -ne 0){throw 'Windows setup build failed.'}
if(-not $SkipAndroid){& (Join-Path $repoRoot 'android/build-release.ps1') -GameDir $stage.gameDir -SourceCommit $stage.sourceCommit;if($LASTEXITCODE -ne 0){throw 'Android build failed.'}}
if($SkipAndroid){Write-Output 'Windows setup built. Android build and automatic backup skipped; do not publish a stale APK.';exit}
& $Node (Join-Path $PSScriptRoot 'record-release.cjs')
if($LASTEXITCODE -ne 0){throw 'Release recording/backup failed.'}
Write-Output 'Build and backup verified. Commit the new releases/<version>.json and tag source-v<version> at its recorded source commit.'
