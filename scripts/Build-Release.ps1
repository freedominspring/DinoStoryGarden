param([string]$SourceCommit='HEAD',[string]$Node,[string]$AndroidSerial,[switch]$BuildOnly,[switch]$SkipAndroid)
$ErrorActionPreference='Stop'
$repoRoot=Split-Path -Parent $PSScriptRoot
if(-not $Node){$nodeCommand=Get-Command node -ErrorAction SilentlyContinue;if($nodeCommand){$Node=$nodeCommand.Source}else{$Node=Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'}}
if(-not (Test-Path -LiteralPath $Node)){throw 'Install Node.js or supply -Node.'}
& $Node (Join-Path $PSScriptRoot 'prepare-release.cjs') $SourceCommit
if($LASTEXITCODE -ne 0){throw 'Release staging failed.'}
$stage=Get-Content -LiteralPath (Join-Path $repoRoot 'work/release-stage/stage-info.json') -Raw | ConvertFrom-Json
& (Join-Path $repoRoot 'installer/Build-Setup.ps1') -GameDir $stage.gameDir -SourceDir $stage.sourceDir -Version $stage.version -Commit $stage.sourceCommit
if($LASTEXITCODE -ne 0){throw 'Windows setup build failed.'}
if(-not $SkipAndroid){& (Join-Path $repoRoot 'android/build-release.ps1') -GameDir $stage.gameDir -SourceCommit $stage.sourceCommit -BuildTests;if($LASTEXITCODE -ne 0){throw 'Android build failed.'}}
if(-not $SkipAndroid){
 & $Node (Join-Path $PSScriptRoot 'package-release.cjs')
 if($LASTEXITCODE -ne 0){throw 'Delivery archive validation failed.'}
}
if($BuildOnly){Write-Output 'Release files built. Run final QA and verify-release.cjs before record-release.cjs.';exit}
& (Join-Path $repoRoot 'installer/Test-Setup.ps1') -Setup (Join-Path $repoRoot 'outputs/DinoStoryGarden-Setup-latest.exe') -TestRoot (Join-Path $repoRoot 'work/release-stage/windows-qa')
if($LASTEXITCODE -ne 0){throw 'Windows setup lifecycle verification failed.'}
if($SkipAndroid){Write-Output 'Windows setup built and tested. Android/automatic combined backup skipped; do not publish a stale APK.';exit}
if(-not $AndroidSerial){throw 'Supply -AndroidSerial for final native verification, or use -BuildOnly and verify the artifacts separately before backup.'}
& (Join-Path $repoRoot 'android/test-native.ps1') -Serial $AndroidSerial -ResultsDirectory (Join-Path $repoRoot 'work/release-stage/android-qa')
if($LASTEXITCODE -ne 0){throw 'Android native verification failed.'}
$windowsSummary=(Get-ChildItem -LiteralPath (Join-Path $repoRoot 'work/release-stage/windows-qa') -Filter summary.json -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName
& $Node (Join-Path $PSScriptRoot 'verify-release.cjs') $windowsSummary (Join-Path $repoRoot 'work/release-stage/android-qa/results.json')
if($LASTEXITCODE -ne 0){throw 'Artifact verification failed.'}
& $Node (Join-Path $PSScriptRoot 'record-release.cjs')
if($LASTEXITCODE -ne 0){throw 'Release recording/backup failed.'}
Write-Output 'Build and backup verified. Commit the new releases/<version>.json and tag source-v<version> at its recorded source commit.'
