param(
    [string]$AndroidSdk = $env:ANDROID_HOME,
    [string]$Jdk = $env:JAVA_HOME,
    [string]$SigningProperties = $env:DINO_SIGNING_PROPERTIES,
    [string]$GameDir,
    [string]$SourceCommit,
    [switch]$BuildTests,
    [switch]$SkipPublish
)
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$portableTools = Join-Path $repoRoot 'work/android-tools'
if (-not $GameDir) { $GameDir = Join-Path $repoRoot 'game' }
if (-not (Test-Path -LiteralPath (Join-Path $GameDir 'index.html'))) { throw 'GameDir must contain the tapping game index.html.' }
$GameDir = (Resolve-Path -LiteralPath $GameDir).Path
if (-not $AndroidSdk) { $AndroidSdk = Join-Path $portableTools 'sdk' }
if (-not $Jdk -and (Test-Path -LiteralPath (Join-Path $portableTools 'jdk'))) {
    $Jdk = (Get-ChildItem -LiteralPath (Join-Path $portableTools 'jdk') -Directory | Select-Object -First 1).FullName
}
if (-not $SigningProperties) { $SigningProperties = Join-Path $repoRoot 'work/android-signing/signing.properties' }
if (-not $AndroidSdk -or -not (Test-Path -LiteralPath (Join-Path $AndroidSdk 'platforms/android-35/android.jar'))) {
    throw 'Set -AndroidSdk to an Android SDK containing platforms;android-35 and build-tools;35.0.0.'
}
if (-not $Jdk -or -not (Test-Path -LiteralPath (Join-Path $Jdk 'bin/java.exe'))) {
    throw 'Set -Jdk to a JDK 17 or JDK 21 installation.'
}
if (-not $SigningProperties -or -not (Test-Path -LiteralPath $SigningProperties)) {
    throw 'Set -SigningProperties to your private release signing.properties file. See README.md.'
}
$env:JAVA_HOME = (Resolve-Path -LiteralPath $Jdk).Path
$env:ANDROID_HOME = (Resolve-Path -LiteralPath $AndroidSdk).Path
$env:GRADLE_USER_HOME = Join-Path $portableTools 'gradle-cache'
$SigningProperties = (Resolve-Path -LiteralPath $SigningProperties).Path
$buildWork = Join-Path $repoRoot 'work/android-build'
New-Item -ItemType Directory -Path $buildWork -Force | Out-Null
$gradleArgs = @('-p', $PSScriptRoot, '--project-cache-dir', (Join-Path $buildWork 'project-cache'), 'assembleRelease', 'lintRelease')
if ($BuildTests) { $gradleArgs += 'assembleReleaseAndroidTest' }
$gradleArgs += @("-PsigningProperties=$SigningProperties", '--no-daemon', '--console=plain')
$gradleArgs += "-PgameDir=$GameDir"
if ($SourceCommit) {
    if ($SourceCommit -notmatch '^[0-9a-fA-F]{40}$') { throw 'SourceCommit must be a full Git commit hash.' }
    if (-not (Test-Path -LiteralPath (Join-Path $GameDir 'release-info.json'))) { throw 'A committed release stage must provide game/release-info.json.' }
    $releaseInfo = Get-Content -LiteralPath (Join-Path $GameDir 'release-info.json') -Raw | ConvertFrom-Json
    if ($releaseInfo.sourceCommit -ne $SourceCommit) { throw 'SourceCommit differs from the staged release metadata.' }
    $gradleArgs += "-PsourceCommit=$SourceCommit"
}
if (-not $SkipPublish -and -not $SourceCommit) { throw 'Publishing requires -GameDir from the committed release stage and its -SourceCommit. Use -SkipPublish for working-tree candidates.' }
& (Join-Path $PSScriptRoot 'gradlew.bat') @gradleArgs
if ($LASTEXITCODE -ne 0) { throw 'The Android release build failed.' }
$releaseApk = Join-Path $buildWork 'project/app/outputs/apk/release/app-release.apk'
& (Join-Path $AndroidSdk 'build-tools/35.0.0/apksigner.bat') verify --verbose $releaseApk
if ($LASTEXITCODE -ne 0) { throw 'Release signature verification failed.' }
& (Join-Path $AndroidSdk 'build-tools/35.0.0/zipalign.exe') -c 4 $releaseApk
if ($LASTEXITCODE -ne 0) { throw 'Release alignment verification failed.' }
if (-not $SkipPublish) {
    $versionInfo = Get-Content -LiteralPath (Join-Path $repoRoot 'release-version.json') -Raw | ConvertFrom-Json
    $apkFilename = [string]$versionInfo.androidFilename
    if ([IO.Path]::GetFileName($apkFilename) -ne $apkFilename -or -not $apkFilename.EndsWith('.apk')) { throw 'androidFilename must be a plain APK filename.' }
    $latestApk = Join-Path (Join-Path $repoRoot 'outputs') $apkFilename
    Copy-Item -LiteralPath $releaseApk -Destination $latestApk -Force
    if ((Get-FileHash -LiteralPath $releaseApk).Hash -ne (Get-FileHash -LiteralPath $latestApk).Hash) { throw 'Published APK hash mismatch.' }
    Write-Output $latestApk
} else { Write-Output $releaseApk }
