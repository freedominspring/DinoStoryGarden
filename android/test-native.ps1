param(
    [Parameter(Mandatory=$true)][string]$Serial,
    [string]$Apk,
    [string]$ResultsDirectory,
    [string]$AndroidSdk = $env:ANDROID_HOME
)
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not $AndroidSdk) { $AndroidSdk = Join-Path $repoRoot 'work/android-tools/sdk' }
if (-not $Apk) { $Apk = Join-Path $repoRoot 'work/android-build/project/app/outputs/apk/release/app-release.apk' }
if (-not $ResultsDirectory) { $ResultsDirectory = Join-Path $repoRoot 'work/android-build/native-results' }
New-Item -ItemType Directory -Path $ResultsDirectory -Force | Out-Null
$adb = Join-Path $AndroidSdk 'platform-tools/adb.exe'
$testApk = Join-Path $repoRoot 'work/android-build/project/app/outputs/apk/androidTest/release/app-release-androidTest.apk'
$runner = 'com.dinostorygarden.tapping.test/com.dinostorygarden.tapping.TouchInstrumentation'
function Read-NativeResult([string]$OutputText) {
    $resultLine = ($OutputText -split '\r?\n' | Where-Object { $_.StartsWith('NATIVE_RESULT=') } | Select-Object -Last 1)
    if (-not $resultLine) { throw "Instrumentation did not return a result: $OutputText" }
    $parsed = $resultLine.Substring('NATIVE_RESULT='.Length) | ConvertFrom-Json
    if (-not $parsed.pass) { throw "Native test failed: $resultLine" }
    return $parsed
}
& $adb -s $Serial install -r $testApk
if ($LASTEXITCODE -ne 0) { throw 'Test APK installation failed.' }
$beforeText = (& $adb -s $Serial shell am instrument -w -r -e mode capture $runner | Out-String)
[IO.File]::WriteAllText((Join-Path $ResultsDirectory 'before-upgrade.txt'), $beforeText)
$before = Read-NativeResult $beforeText
$expectedHits = @($before.installedBeforeTest.save.round.hits).Count
if (-not $before.installedBeforeTest.save.round) { $expectedHits = 0 }
& $adb -s $Serial install -r $Apk
if ($LASTEXITCODE -ne 0) { throw 'Release APK installation failed.' }
& $adb -s $Serial logcat -c
$testText = (& $adb -s $Serial shell am instrument -w -r -e expectedHits $expectedHits $runner | Out-String)
[IO.File]::WriteAllText((Join-Path $ResultsDirectory 'instrumentation.txt'), $testText)
Write-Output $testText
$after = Read-NativeResult $testText
$oldSave = $before.installedBeforeTest.save | ConvertTo-Json -Depth 30 -Compress
$newSave = $after.installedBeforeTest.save | ConvertTo-Json -Depth 30 -Compress
if ($oldSave -ne $newSave) { throw 'Saved progress/settings changed during APK replacement before gameplay tests began.' }
$versions = Get-Content -LiteralPath (Join-Path $repoRoot 'release-version.json') -Raw | ConvertFrom-Json
if ($after.installedBeforeTest.version -ne $versions.androidVersionCode) { throw 'Installed Android version does not match release-version.json.' }
$log = (& $adb -s $Serial logcat -d -s chromium:I AndroidRuntime:E | Out-String)
[IO.File]::WriteAllText((Join-Path $ResultsDirectory 'runtime-log.txt'), $log)
if ($log -match 'Uncaught (?:TypeError|RangeError|ReferenceError|SyntaxError)|FATAL EXCEPTION') { throw 'Runtime log contains an uncaught JavaScript exception or native crash.' }
$result = [ordered]@{
    pass=$true
    apkSha256=(Get-FileHash -LiteralPath $Apk -Algorithm SHA256).Hash.ToLowerInvariant()
    upgradedFromVersion=$before.installedBeforeTest.version
    installedVersion=$after.installedBeforeTest.version
    preservedEntireSave=$true
    savedHitCount=$expectedHits
    native=$after
}
$result | ConvertTo-Json -Depth 40 | Set-Content -LiteralPath (Join-Path $ResultsDirectory 'results.json') -Encoding utf8
Write-Output "Native tests passed; complete save preserved ($expectedHits hits), version $($before.installedBeforeTest.version) to $($after.installedBeforeTest.version)."
