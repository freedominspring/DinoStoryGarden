param([Parameter(Mandatory=$true)][string]$Setup,[string]$TestRoot=(Join-Path (Split-Path $PSScriptRoot -Parent) 'work\setup-fixtures'))
$ErrorActionPreference='Stop'
$Setup=(Resolve-Path -LiteralPath $Setup).Path
if($TestRoot -notmatch '^[Dd]:\\'){throw 'Use an isolated QA folder on D.'}
if($TestRoot -notmatch '\\work\\setup-fixtures$'){throw 'Use the work\setup-fixtures directory.'}
$fixtureId=[guid]::NewGuid().ToString('N')
$run=Join-Path $TestRoot $fixtureId
$instances="HKCU:\Software\DinoStoryGarden\Fixtures\$fixtureId\Instances"
if(Test-Path -LiteralPath $instances){throw 'Fixture registration conflict.'}
New-Item -ItemType Directory -Path $run -Force | Out-Null
$data=Join-Path $run 'User data'
$temp=Join-Path $run 'Temporary'
New-Item -ItemType Directory -Path $data,$temp | Out-Null
$checks=@()
$attempts=@()
function Hash([string]$File){(Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash}
function Check-Source([string]$Base,[string]$Commit){
  $metadata=Get-Content -LiteralPath (Join-Path $Base 'SOURCE_RELEASE.json') -Raw | ConvertFrom-Json
  Assert ($metadata.sourceCommit -eq $Commit) 'Extracted source identifies the exact installed commit'
  foreach($file in 'installer\DinoStoryGarden.nsi','android\app\build.gradle','android\gradle\wrapper\gradle-wrapper.jar','game\game.js','game\picnic.js'){
    Assert (Test-Path -LiteralPath (Join-Path $Base $file) -PathType Leaf) "Source contains $file"
  }
  foreach($asset in $metadata.assets){
    Assert ((Hash (Join-Path $Base $asset.file)) -eq $asset.sha256) "Source asset verified: $($asset.file)"
  }
}
function Check-Links([object]$Manifest){
  $shell=New-Object -ComObject WScript.Shell
  foreach($item in $Manifest.shortcuts){
    $link=$shell.CreateShortcut($item.path)
    Assert ((Hash $item.path) -eq $item.sha256 -and $link.WorkingDirectory -eq $Manifest.installPath) 'Shortcut identity and working directory verified'
    Assert ($link.IconLocation.Split(',')[0] -eq (Join-Path $Manifest.installPath 'DinoStoryGarden.ico')) 'Shortcut uses the installed Dino icon'
    Assert ((Split-Path $link.TargetPath -Leaf) -eq 'wscript.exe' -and (Test-Path -LiteralPath $link.Arguments.Trim('"') -PathType Leaf)) 'Shortcut resolves to the installed launcher'
  }
}
function Assert([bool]$Condition,[string]$Name){if(!$Condition){throw "FAIL: $Name"};$script:checks+=$Name}
function Invoke-Setup([string[]]$Options,[string]$Label){
  $result=Join-Path $run ($Label+'.json')
  $parameters=@('/S')+$Options+@('/RESULT="'+$result+'"')
  $info=New-Object System.Diagnostics.ProcessStartInfo
  $info.UseShellExecute=$false
  $info.WindowStyle=[Diagnostics.ProcessWindowStyle]::Hidden
  $info.FileName=$Setup
  $info.Arguments=($parameters -join ' ')
  $info.EnvironmentVariables['DINO_SETUP_FIXTURE']=$run
  $info.EnvironmentVariables['LOCALAPPDATA']=$data
  $info.EnvironmentVariables['TEMP']=$temp
  $info.EnvironmentVariables['TMP']=$temp
  $p=[Diagnostics.Process]::Start($info)
  $p.WaitForExit()
  $script:attempts+=[ordered]@{step=$Label;options=$Options;exit=$p.ExitCode;evidence=$result}
  [pscustomobject]@{exit=$p.ExitCode;result=$result}
}
try{
  # Construct Unicode in memory so this test remains PS 5.1 compatible.
  $first=Join-Path $run ("First copy "+[char]0x00E9)
  $sourceFolder=Join-Path $run 'Dino Story Garden Source'
  $sourceOnly=Join-Path $run 'Separate source'
  $neighbor=Join-Path $run 'Neighbor.txt'
  'unrelated neighbor' | Set-Content -LiteralPath $neighbor
  $neighborHash=Hash $neighbor
  $r=Invoke-Setup @('/MODE=install','/DESKTOP=1','/SOURCE=1',('/SOURCETARGET="'+$sourceFolder+'"'),('/TARGET="'+$first+'"')) 'fresh'
  Assert ($r.exit -eq 0) 'Fresh per-user install succeeds'
  $manifest=Get-Content -LiteralPath (Join-Path $first 'installation.json') -Raw | ConvertFrom-Json
  $id=$manifest.instanceId
  Assert (Test-Path -LiteralPath (Join-Path $first 'Game\index.html')) 'Game files installed'
  Assert ($manifest.sourceInstalled -and $sourceFolder -in $manifest.sourceFolders) 'Optional source uses the chosen folder'
  Check-Source $sourceFolder $manifest.sourceCommit
  Check-Links $manifest
  Assert ((Test-Path -LiteralPath (Join-Path $first 'DinoStoryGarden.ico'))) 'Game icon installed'
  Assert ($manifest.profilePath.StartsWith($data+'\',[StringComparison]::OrdinalIgnoreCase)) 'Only an isolated QA profile is used'
  $countBefore=@(Get-ChildItem -LiteralPath $instances).Count
  $r=Invoke-Setup @('/MODE=source',('/SOURCETARGET="'+$sourceOnly+'"')) 'source-only'
  Assert ($r.exit -eq 0 -and !(Test-Path -LiteralPath (Join-Path $sourceOnly 'installation.json'))) 'Source-only extraction succeeds without game installation'
  Check-Source $sourceOnly $manifest.sourceCommit
  Assert (@(Get-ChildItem -LiteralPath $instances).Count -eq $countBefore) 'Source-only extraction creates no registration'
  $r=Invoke-Setup @('/MODE=source',('/SOURCETARGET="'+$sourceOnly+'"')) 'source-conflict'
  Assert ($r.exit -ne 0) 'An existing source snapshot cannot be overwritten'
  $r=Invoke-Setup @() 'no-selection'
  Assert ($r.exit -ne 0) 'Existing copies cannot be changed without an explicit mode'
  Assert (@($manifest.shortcuts).Count -eq 3) 'Two instance-specific Start menu links and the requested desktop shortcut'
  $profile=$manifest.profilePath
  New-Item -ItemType Directory -Path $profile -Force | Out-Null
  'qa save retained' | Set-Content -LiteralPath (Join-Path $profile 'qa-save.txt')
  'unrelated retained' | Set-Content -LiteralPath (Join-Path $first 'my-notes.txt')
  $source=Join-Path $sourceFolder 'game\game.js'
  Add-Content -LiteralPath $source -Value '// user edit: preserve this source'
  $sourceHash=(Get-FileHash -LiteralPath $source).Hash
  $save=Join-Path $profile 'qa-save.txt'
  $saveHash=Hash $save
  $manifestPath=Join-Path $first 'installation.json'
  $before=Hash $manifestPath
  $owned=Join-Path $first 'Game\game.js'
  $bytes=[IO.File]::ReadAllBytes($owned)
  Add-Content -LiteralPath $owned '// fixture'
  $edited=Hash $owned
  $r=Invoke-Setup @('/MODE=upgrade',('/INSTANCE='+$id)) 'changed-runtime'
  Assert ($r.exit -ne 0 -and (Hash $owned) -eq $edited -and (Hash $manifestPath) -eq $before) 'Upgrade refuses to overwrite a modified runtime file'
  [IO.File]::WriteAllBytes($owned,$bytes)
  # A read-share-only handle permits preflight hashes and blocks replacement.
  # This exercises actual rollback, rather than a special installer test mode.
  $handle=[IO.File]::Open($owned,'Open','Read','Read')
  try{$r=Invoke-Setup @('/MODE=upgrade',('/INSTANCE='+$id)) 'locked-file'}finally{$handle.Dispose()}
  $failed=Get-Content -LiteralPath $r.result -Raw | ConvertFrom-Json
  Assert ($r.exit -ne 0 -and (Hash $manifestPath) -eq $before -and $failed.written.Count -gt 0 -and $failed.rollbackFailures.Count -eq 0) 'Locked payload triggers rollback with original registration intact'
  foreach($item in $manifest.files){if((Hash (Join-Path $first $item.path)) -ne $item.sha256){throw "Rollback mismatch: $($item.path)"}}
  Assert ((Hash $save) -eq $saveHash -and (Hash $neighbor) -eq $neighborHash) 'Save and neighboring files survive failed upgrade'
  $r=Invoke-Setup @('/MODE=upgrade',('/INSTANCE='+$id),'/SOURCE=0') 'upgrade'
  Assert ($r.exit -eq 0) 'Explicit selected-instance upgrade succeeds'
  $up=Get-Content -LiteralPath (Join-Path $first 'installation.json') -Raw | ConvertFrom-Json
  Assert ($up.instanceId -eq $id -and $up.profilePath -eq $profile) 'Upgrade retains instance identity and profile'
  Assert ((Get-FileHash -LiteralPath $source).Hash -eq $sourceHash) 'Upgrade preserves edited source'
  Assert (Test-Path -LiteralPath (Join-Path $first 'my-notes.txt')) 'Upgrade preserves unrelated files'
  $second=Join-Path $run 'Second copy'
  $r=Invoke-Setup @('/MODE=second','/SOURCE=0',('/TARGET="'+$second+'"')) 'second'
  Assert ($r.exit -eq 0) 'Independent second copy succeeds'
  $two=Get-Content -LiteralPath (Join-Path $second 'installation.json') -Raw | ConvertFrom-Json
  Assert ($two.instanceId -ne $id -and $two.profilePath -ne $profile) 'Second copy has independent identity and saves'
  Assert (!$two.sourceInstalled -and !(Test-Path -LiteralPath (Join-Path $second 'Source Code'))) 'Unchecked source option installs no source folder'
  $nested=Join-Path $second 'New folder'
  $r=Invoke-Setup @('/MODE=second',('/TARGET="'+$nested+'"')) 'reject-nested-install'
  Assert ($r.exit -ne 0 -and !(Test-Path -LiteralPath $nested)) 'Refuses a second copy nested in another copy'
  $unmanaged=Join-Path $run 'Development folder';New-Item -ItemType Directory -Path $unmanaged | Out-Null
  'unrelated' | Set-Content -LiteralPath (Join-Path $unmanaged 'keep.txt')
  $r=Invoke-Setup @('/MODE=second',('/TARGET="'+$unmanaged+'"')) 'reject-unmanaged'
  Assert ($r.exit -ne 0 -and (Get-Content -LiteralPath (Join-Path $unmanaged 'keep.txt')) -eq 'unrelated') 'Unmanaged nonempty folder is rejected without changes'
  $r=Invoke-Setup @('/MODE=upgrade',('/INSTANCE='+$id),('/TARGET="'+$second+'"')) 'reject-different'
  Assert ($r.exit -ne 0) 'Upgrade cannot overwrite a different copy'
  Add-Content -LiteralPath $owned '// preserve through removal'
  $edited=Hash $owned
  $r=Invoke-Setup @('/MODE=uninstall',('/INSTANCE='+$id)) 'uninstall-first'
  Assert ((Hash $owned) -eq $edited) 'Modified owned file remains after removal'
  Assert ((Hash $save) -eq $saveHash -and (Hash $neighbor) -eq $neighborHash) 'Save and neighbor retain their hashes'
  Check-Links $two
  Assert ($r.exit -eq 0) 'Setup safely removes the selected copy'
  Assert (!(Test-Path -LiteralPath (Join-Path $first 'Game\index.html'))) 'Uninstall removes owned unmodified game files'
  Assert (Test-Path -LiteralPath (Join-Path $first 'my-notes.txt')) 'Uninstall preserves unrelated files'
  Assert ((Get-FileHash -LiteralPath $source).Hash -eq $sourceHash) 'Uninstall preserves edited source'
  Assert (Test-Path -LiteralPath (Join-Path $sourceFolder 'game\core.js')) 'Uninstall preserves unmodified source dependencies and the development tree'
  Assert (Test-Path -LiteralPath (Join-Path $profile 'qa-save.txt')) 'Uninstall preserves external saves'
  Assert (Test-Path -LiteralPath (Join-Path $second 'Game\index.html')) 'Uninstall leaves the independent second copy intact'
  Assert (!(Test-Path -LiteralPath (Join-Path $instances $id))) 'Only selected instance registration removed'
  $twoManifest=Join-Path $second 'installation.json'
  $manifestBytes=[IO.File]::ReadAllBytes($twoManifest)
  Add-Content -LiteralPath $twoManifest -Value ' '
  $r=Invoke-Setup @('/MODE=uninstall',('/INSTANCE='+$two.instanceId)) 'reject-changed-manifest'
  Assert ($r.exit -ne 0 -and (Test-Path -LiteralPath (Join-Path $second 'Game\index.html'))) 'Changed ownership manifest fails closed before removal'
  [IO.File]::WriteAllBytes($twoManifest,$manifestBytes)
  $r=Invoke-Setup @('/MODE=uninstall',('/INSTANCE='+$two.instanceId)) 'uninstall-second'
  Assert ($r.exit -eq 0) 'Independent second copy uninstalls successfully'
  $summary=[ordered]@{passed=$true;setup=$Setup;sha256=(Get-FileHash -LiteralPath $Setup).Hash.ToLowerInvariant();run=$run;checks=$checks;count=$checks.Count;firstInstance=$id;secondInstance=$two.instanceId;os=[Environment]::OSVersion.VersionString;actions=$attempts;hardware='Real EXE CLI. Launching, visible controls and external hardware require separate checks.'}
}catch{
  $summary=[ordered]@{passed=$false;actions=$attempts;setup=$Setup;run=$run;checks=$checks;count=$checks.Count;error=$_.Exception.Message}
  $summary | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $run 'summary.json') -Encoding UTF8
  $summary | ConvertTo-Json -Depth 8
  throw
}
$summary | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $run 'summary.json') -Encoding UTF8
$summary | ConvertTo-Json -Depth 8
