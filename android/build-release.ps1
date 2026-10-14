param(
    [string]$AndroidSdk = $env:ANDROID_HOME,
    [string]$Jdk = $env:JAVA_HOME,
    [string]$SigningProperties = $env:DINO_SIGNING_PROPERTIES
)
$ErrorActionPreference = 'Stop'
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
$sdkForProperties = $env:ANDROID_HOME.Replace('\', '/').Replace(':', '\:')
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'local.properties'), "sdk.dir=$sdkForProperties`n", (New-Object Text.UTF8Encoding($false)))
& (Join-Path $PSScriptRoot 'gradlew.bat') -p $PSScriptRoot assembleRelease lintRelease "-PsigningProperties=$SigningProperties" --no-daemon --console=plain
if ($LASTEXITCODE -ne 0) { throw 'The Android release build failed.' }
Write-Output (Join-Path $PSScriptRoot 'app/build/outputs/apk/release/app-release.apk')
