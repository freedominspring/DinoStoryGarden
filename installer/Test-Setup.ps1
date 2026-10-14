param([Parameter(Mandatory=$true)][string]$Setup,[string]$TestRoot=(Join-Path (Split-Path $PSScriptRoot -Parent) 'work\installer-qa'))
$ErrorActionPreference='Stop'
$run=Join-Path $TestRoot ([guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run -Force | Out-Null
$checks=@()
function Assert([bool]$Condition,[string]$Name){if(!$Condition){throw "FAIL: $Name"};$script:checks+=$Name}
function Invoke-Setup([string[]]$Options,[string]$Label){
  $result=Join-Path $run ($Label+'.json')
  $parameters=@('/S')+$Options+@('/RESULT="'+$result+'"')
  $p=Start-Process -FilePath $Setup -ArgumentList $parameters -WindowStyle Hidden -Wait -PassThru
  [pscustomobject]@{exit=$p.ExitCode;result=$result}
}
try{
  $first=Join-Path $run 'First copy'
  $r=Invoke-Setup @('/MODE=second','/SOURCE=1',('/TARGET="'+$first+'"')) 'fresh'
  Assert ($r.exit -eq 0) 'Fresh per-user install succeeds'
  $manifest=Get-Content -LiteralPath (Join-Path $first 'installation.json') -Raw | ConvertFrom-Json
  $id=$manifest.instanceId
  Assert (Test-Path -LiteralPath (Join-Path $first 'Game\index.html')) 'Game files installed'
  Assert (Test-Path -LiteralPath (Join-Path $first 'Source Code\game\game.js')) 'Optional source checkbox installs editable code'
  Assert (@($manifest.shortcuts).Count -eq 2) 'Both game modes have instance-specific Start menu shortcuts'
  $profile=$manifest.profilePath
  New-Item -ItemType Directory -Path $profile -Force | Out-Null
  'qa save retained' | Set-Content -LiteralPath (Join-Path $profile 'qa-save.txt')
  'unrelated retained' | Set-Content -LiteralPath (Join-Path $first 'my-notes.txt')
  $source=Join-Path $first 'Source Code\game\game.js'
  Add-Content -LiteralPath $source -Value '// user edit: preserve this source'
  $sourceHash=(Get-FileHash -LiteralPath $source).Hash
  $r=Invoke-Setup @('/MODE=upgrade',('/INSTANCE='+$id),'/SOURCE=1') 'upgrade'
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
  Assert (!(Test-Path -LiteralPath (Join-Path $second 'Source Code'))) 'Unchecked source option installs no source folder'
  $unmanaged=Join-Path $run 'Development folder';New-Item -ItemType Directory -Path $unmanaged | Out-Null
  'unrelated' | Set-Content -LiteralPath (Join-Path $unmanaged 'keep.txt')
  $r=Invoke-Setup @('/MODE=second',('/TARGET="'+$unmanaged+'"')) 'reject-unmanaged'
  Assert ($r.exit -ne 0 -and (Get-Content -LiteralPath (Join-Path $unmanaged 'keep.txt')) -eq 'unrelated') 'Unmanaged nonempty folder is rejected without changes'
  $r=Invoke-Setup @('/MODE=upgrade',('/INSTANCE='+$id),('/TARGET="'+$second+'"')) 'reject-different'
  Assert ($r.exit -ne 0) 'Upgrade cannot overwrite a different copy'
  $r=Invoke-Setup @('/MODE=uninstall',('/INSTANCE='+$id)) 'uninstall-first'
  Assert ($r.exit -eq 0) 'Setup invokes the selected uninstaller successfully'
  Assert (!(Test-Path -LiteralPath (Join-Path $first 'Game\index.html'))) 'Uninstall removes owned unmodified game files'
  Assert (Test-Path -LiteralPath (Join-Path $first 'my-notes.txt')) 'Uninstall preserves unrelated files'
  Assert ((Get-FileHash -LiteralPath $source).Hash -eq $sourceHash) 'Uninstall preserves edited source'
  Assert (Test-Path -LiteralPath (Join-Path $first 'Source Code\game\core.js')) 'Uninstall preserves unmodified source dependencies and the development tree'
  Assert (Test-Path -LiteralPath (Join-Path $profile 'qa-save.txt')) 'Uninstall preserves external saves'
  Assert (Test-Path -LiteralPath (Join-Path $second 'Game\index.html')) 'Uninstall leaves the independent second copy intact'
  Assert (!(Test-Path -LiteralPath ('HKCU:\Software\DinoStoryGarden\Instances\'+$id))) 'Only selected instance registration removed'
  $twoManifest=Join-Path $second 'installation.json'
  $manifestBytes=[IO.File]::ReadAllBytes($twoManifest)
  Add-Content -LiteralPath $twoManifest -Value ' '
  $r=Invoke-Setup @('/MODE=uninstall',('/INSTANCE='+$two.instanceId)) 'reject-changed-manifest'
  Assert ($r.exit -ne 0 -and (Test-Path -LiteralPath (Join-Path $second 'Game\index.html'))) 'Changed ownership manifest fails closed before removal'
  [IO.File]::WriteAllBytes($twoManifest,$manifestBytes)
  $r=Invoke-Setup @('/MODE=uninstall',('/INSTANCE='+$two.instanceId)) 'uninstall-second'
  Assert ($r.exit -eq 0) 'Independent second copy uninstalls successfully'
  $summary=[ordered]@{passed=$true;setup=$Setup;sha256=(Get-FileHash -LiteralPath $Setup).Hash.ToLowerInvariant();run=$run;checks=$checks;count=$checks.Count;firstInstance=$id;secondInstance=$two.instanceId;hardware='Windows host; actual installer executable'}
}catch{
  $summary=[ordered]@{passed=$false;setup=$Setup;run=$run;checks=$checks;count=$checks.Count;error=$_.Exception.Message}
  $summary | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $run 'summary.json') -Encoding UTF8
  $summary | ConvertTo-Json -Depth 8
  throw
}
$summary | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $run 'summary.json') -Encoding UTF8
$summary | ConvertTo-Json -Depth 8
