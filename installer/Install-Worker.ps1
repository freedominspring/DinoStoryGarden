# NSIS writes one Unicode field per line. User paths are never executed or
# interpolated into a shell command. Use Windows PowerShell 5.1 or newer.
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2
$choices=[IO.File]::ReadAllLines((Join-Path $PSScriptRoot 'choices.txt'),[Text.Encoding]::Unicode)
if($choices.Count -ne 9){throw 'Invalid setup options.'}
$Action,$TargetPath,$InstanceId,$IncludeSource,$SourceTarget,$Desktop,$ResultPath,$ReleaseVersion,$SourceCommit=$choices
if($Action -eq 'second'){$Action='Install'}
$identity='DinoStoryGarden.Windows.v1'
$baseRegistry='HKCU:\Software\DinoStoryGarden\Instances'
$fixture=$env:DINO_SETUP_FIXTURE
$report=[ordered]@{action=$Action;instanceId=$InstanceId;target=$TargetPath;version=$ReleaseVersion;sourceCommit=$SourceCommit;success=$false;preserved=@();removed=@();written=@()}
$transaction=[guid]::NewGuid().ToString('N')
$changes=New-Object 'Collections.Generic.List[object]'
$oldKeys=@{}
$mutatedKeys=$false
$log=$null
$result=$null
$lock=$null
$locked=$false
$budget=@{}
$backup=$null

function Full([string]$Path){
  if($Path -notmatch '^[A-Za-z]:\\' -or $Path.Substring(2).Contains(':') -or $Path -match '[\x00-\x1f*?"<>|]' -or $Path -match '(^|\\)(\.{1,2}|[^\\]+[. ])(\\|$)'){throw 'Choose a full local path without special components.'}
  $resolved=[IO.Path]::GetFullPath($Path).TrimEnd('\')
  if($resolved.Length -lt 4){throw 'Choose a dedicated folder, not a drive root.'}
  $resolved
}
function Hash([string]$Path){
  $stream=[IO.File]::OpenRead($Path);$algorithm=[Security.Cryptography.SHA256]::Create()
  try{([BitConverter]::ToString($algorithm.ComputeHash($stream))).Replace('-','').ToLowerInvariant()}finally{$stream.Dispose();$algorithm.Dispose()}
}
function Assert-NoReparse([string]$Path){
  $cursor=Full $Path
  while($cursor.Length -gt 3){
    if(Test-Path -LiteralPath $cursor){
      if((Get-Item -LiteralPath $cursor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw "Refusing a redirected path: $cursor"}
    }
    $cursor=[IO.Path]::GetDirectoryName($cursor)
  }
}
function Inside([string]$Base,[string]$File){
  ($File -eq $Base -or $File.StartsWith($Base+'\',[StringComparison]::OrdinalIgnoreCase))
}
function Child([string]$Base,[string]$Relative){
  if([IO.Path]::IsPathRooted($Relative) -or $Relative -match '(^|[\\/])\.\.?([\\/]|$)|:|/'){throw 'Invalid owned-file path.'}
  $path=Full ([IO.Path]::Combine($Base,$Relative))
  if(!(Inside $Base $path) -or $path -eq $Base){throw 'Path escaped the installation.'}
  Assert-NoReparse $path
  return $path
}
function Save-Json([object]$Value,[string]$Path){
  $json=$Value | ConvertTo-Json -Depth 12
  [IO.File]::WriteAllText($Path,$json,[Text.Encoding]::UTF8)
}
function Reserve([string]$Dest,[long]$Bytes){
  $volume=[IO.Path]::GetPathRoot($Dest)
  $budget[$volume]=[long]$budget[$volume]+$Bytes+4096
}
function Assert-Capacity{
  foreach($volume in $budget.Keys){
    $drive=[IO.DriveInfo]::new($volume)
    if(!$drive.IsReady -or $drive.AvailableFreeSpace -lt ($budget[$volume]+1MB)){throw "Insufficient space on $volume for files and rollback. Required bytes: $($budget[$volume]+1MB)"}
  }
}
function Get-CheckedFiles([object[]]$Entries,[string]$From,[string]$To){
  if(!$Entries -or !$Entries.Count){throw 'Missing package manifest.'}
  $seen=@{}
  foreach($entry in $Entries){
    $file=Child $From $entry.path
    $dest=Child $To $entry.path
    if($seen.ContainsKey($entry.path) -or !(Test-Path -LiteralPath $file -PathType Leaf) -or (Hash $file) -ne $entry.sha256){throw "Package verification failed: $($entry.path)"}
    $seen[$entry.path]=$true
    Reserve $dest ([IO.FileInfo]::new($file).Length)
    [pscustomobject]@{path=$entry.path;file=$file;dest=$dest;sha256=$entry.sha256}
  }
}
function Export-Source {
  # Extract beside the requested folder and rename only after complete readback.
  $partial=$SourceTarget+'.partial-'+$transaction.Substring(0,8)
  if(Test-Path -LiteralPath $partial){throw 'Unexpected source staging conflict.'}
  $report.sourceStaging=$partial
  foreach($item in $sourceFiles){
    $file=Child $partial $item.path
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
    [IO.File]::Copy($item.file,$file,$false)
    if((Hash $file) -ne $item.sha256){throw "Source verification failed: $($item.path)"}
  }
  [IO.Directory]::Move($partial,$SourceTarget)
  $report.sourceFolder=$SourceTarget
  $report.sourceFileCount=$sourceFiles.Count
  $report.Remove('sourceStaging')
}
function Assert-Idle([string]$Profile){
  $filter="Name='msedge.exe' OR Name='chrome.exe' OR Name='wscript.exe' OR Name='powershell.exe'"
  foreach($process in (Get-CimInstance Win32_Process -Filter $filter)){
    if($process.ProcessId -eq $PID -or !$process.CommandLine){continue}
    $line=$process.CommandLine
    if($line.IndexOf($Profile+'\',[StringComparison]::OrdinalIgnoreCase) -ge 0 -or $line.IndexOf($target+'\Play ',[StringComparison]::OrdinalIgnoreCase) -ge 0 -or $line.IndexOf($target+'\Launch-Game.ps1',[StringComparison]::OrdinalIgnoreCase) -ge 0){throw 'Close this copy of Dino Story Garden and Cretaceous Safari before continuing.'}
  }
}
function Snapshot-Key([string]$Key){
  $items=@()
  if(Test-Path -LiteralPath $Key){
    $k=Get-Item -LiteralPath $Key
    if($k.SubKeyCount){throw "Unexpected nested registration: $Key"}
    foreach($name in $k.GetValueNames()){
      $items+=[pscustomobject]@{name=$name;value=$k.GetValue($name);kind=$k.GetValueKind($name).ToString()}
    }
  }
  $oldKeys[$Key]=$items
}
function Set-Key([string]$Key,[hashtable]$Values){
  if(!(Test-Path -LiteralPath $Key)){New-Item -Path $Key -Force | Out-Null}
  foreach($name in $Values.Keys){
    $kind=if($Values[$name] -is [int]){'DWord'}else{'String'}
    New-ItemProperty -LiteralPath $Key -Name $name -Value $Values[$name] -PropertyType $kind -Force | Out-Null
  }
}
function Backup-File([string]$Path,[string]$Expected){
  Assert-NoReparse $Path
  $saved=$null
  if(Test-Path -LiteralPath $Path){
    if(!$Expected -or (Hash $Path) -ne $Expected){throw "Existing file differs from the ownership record: $Path"}
    $saved=Join-Path $backup ($changes.Count.ToString()+'.bak')
    [IO.File]::Copy($Path,$saved,$false)
    if((Hash $saved) -ne $Expected){throw "Backup verification failed for $Path"}
  }
  $entry=[pscustomobject]@{file=$Path;before=$saved;original=$Expected;after=$null}
  $changes.Add($entry)
  $entry
}
function Commit-File([string]$Dest,[string]$Expected,[string]$From,[string]$NewHash){
  # Journal original bytes before publishing a replacement. A staged sibling
  # makes the final rename atomic even for Start menu files on another volume.
  $entry=Backup-File $Dest $Expected
  $entry.after=$NewHash
  [IO.File]::AppendAllText($journal,(($entry | ConvertTo-Json -Compress)+[Environment]::NewLine),[Text.Encoding]::UTF8)
  if(!$From){
    if($entry.before){if((Hash $Dest) -ne $Expected){throw "File changed during setup: $Dest"};[IO.File]::Delete($Dest)}
    return
  }
  [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($Dest))
  $tmp=$Dest+'.'+$transaction.Substring(0,8)+'.new'
  [IO.File]::Copy($From,$tmp,$false)
  if((Hash $tmp) -ne $NewHash){throw "Verification failed for $Dest"}
  if($entry.before){
    if((Hash $Dest) -ne $Expected){throw "File changed during setup: $Dest"}
    # PowerShell 5.1 coerces null string arguments to empty strings.
    $replaced=$tmp+'.previous'
    if(Test-Path -LiteralPath $replaced){throw "Unexpected file at $replaced"}
    [IO.File]::Replace($tmp,$Dest,$replaced)
    if((Hash $replaced) -eq $Expected){[IO.File]::Delete($replaced)}else{throw "File changed. Previous version preserved at $replaced"}
  }else{[IO.File]::Move($tmp,$Dest)}
  if((Hash $Dest) -ne $NewHash){throw "Installed hash mismatch: $Dest"}
}
function Undo-Changes{
  $failed=@()
  for($i=$changes.Count-1;$i -ge 0;$i--){
    $change=$changes[$i]
    try{
      Assert-NoReparse $change.file
      if([IO.File]::Exists($change.file)){
        $observed=Hash $change.file
        if($observed -eq $change.original){continue}
        if($observed -ne $change.after){throw 'Unrecognized file'}
      }
      if($change.before){
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($change.file))
        [IO.File]::Copy($change.before,$change.file,$true)
        if((Hash $change.file) -ne $change.original){throw 'File restore verification failed'}
      }
      elseif($change.after){[IO.File]::Delete($change.file)}
    }catch{$failed+=$change.file}
  }
  if($mutatedKeys){
    foreach($path in $oldKeys.Keys){
      try{
        if(Test-Path -LiteralPath $path){Remove-Item -LiteralPath $path -ErrorAction Stop}
        if($oldKeys[$path].Count){New-Item -Path $path -Force | Out-Null}
        foreach($kv in $oldKeys[$path]){New-ItemProperty -LiteralPath $path -Name $kv.name -Value $kv.value -PropertyType $kv.kind | Out-Null}
      }catch{$failed+=$path}
    }
  }
  $report.rollbackFailures=$failed
}

function Assert-Separate([string]$Candidate,[string]$SelectedId=''){
  # Exclude nesting in either direction. A new destination inside an older
  # copy may be empty but it still shares that installation's ownership tree.
  if(Test-Path -LiteralPath $baseRegistry){
    foreach($key in (Get-ChildItem -LiteralPath $baseRegistry)){
      if($key.PSChildName -eq $SelectedId){continue}
      $registered=$key.GetValue('InstallPath')
      if(!$registered){continue}
      $other=Full $registered
      if((Inside $other $Candidate) -or (Inside $Candidate $other)){throw "Select a folder separate from the installation at $other"}
    }
  }
  $profiles=Join-Path $env:LOCALAPPDATA 'DinoStoryGarden\Profiles'
  if((Inside $profiles $Candidate) -or (Inside $Candidate $profiles)){throw 'Keep profiles separate from the destination.'}
}

function Invoke-Action{
  if($Action -notin 'Install','Upgrade','Uninstall','source' -or $IncludeSource -notin '0','1' -or $Desktop -notin '0','1'){throw 'Unsupported setup options.'}
  $sourceFiles=@()
  if($Action -ne 'Uninstall'){
    $package=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'package.json') -Raw | ConvertFrom-Json
    if($package.version -ne $ReleaseVersion -or $package.sourceCommit -ne $SourceCommit){throw 'Mismatched package metadata.'}
    if($IncludeSource -eq '1'){
      $SourceTarget=Full $SourceTarget
      Assert-NoReparse $SourceTarget
      Assert-Separate $SourceTarget
      if(Test-Path -LiteralPath $SourceTarget){throw 'Source folder already exists. Choose a new folder to preserve all prior source.'}
      $sourceFiles=@(Get-CheckedFiles $package.source (Join-Path $PSScriptRoot 'source') $SourceTarget)
      foreach($needed in 'SOURCE_RELEASE.json','game\index.html','installer\DinoStoryGarden.nsi','android\app\build.gradle'){
        if($needed -notin $sourceFiles.path){throw "Source is missing $needed"}
      }
    }
    if($Action -eq 'source'){
      if(!$sourceFiles.Count){throw 'No source payload selected.'}
      Assert-Capacity
      Export-Source
      return
    }
  }
  $guid=[guid]::Empty
  if(![guid]::TryParse($InstanceId,[ref]$guid)){throw 'Invalid installation identity.'}
  $InstanceId=$guid.ToString();$report.instanceId=$InstanceId
  $target=Full $TargetPath;$report.target=$target
  if($target.Length -lt 12 -or $target -eq (Full $env:USERPROFILE) -or $target -eq (Full $env:LOCALAPPDATA)){throw 'Choose a dedicated installation folder.'}
  Assert-NoReparse $target
  Assert-Separate $target $InstanceId
  if($sourceFiles.Count -and ((Inside $target $SourceTarget) -or (Inside $SourceTarget $target))){throw 'Keep source separate from the installed application.'}
  $registry=Join-Path $baseRegistry $InstanceId
  $uninstallRegistry='HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\DinoStoryGarden-'+$InstanceId
  $manifestPath=Child $target 'installation.json'
  $old=$null
  $owned=@{}
  $oldLinks=@{}
  $prefix=$InstanceId.Substring(0,8)
  $shortName='Dino Story Garden ('+$prefix+')'
  $menu=[Environment]::GetFolderPath('Programs')
  $desktopFolder=[Environment]::GetFolderPath('DesktopDirectory')
  if($fixture){
    $uninstallRegistry="HKCU:\Software\DinoStoryGarden\Fixtures\$fixtureId\Uninstall\DinoStoryGarden-$InstanceId"
    $menu=Join-Path $fixture 'Programs'
    $desktopFolder=Join-Path $fixture 'Desktop'
    foreach($dir in $menu,$desktopFolder){
      Assert-NoReparse $dir
      [void][IO.Directory]::CreateDirectory($dir)
    }
  }
  $gardenLink=Join-Path $menu ($shortName+'.lnk')
  $safariLink=Join-Path $menu ('Cretaceous Safari ('+$prefix+').lnk')
  $desktopLink=Join-Path $desktopFolder ($shortName+'.lnk')
  $allowedLinks=@($gardenLink,$safariLink,$desktopLink)
  $priorSource=@()
  $manifestHash=$null
  $profile=Join-Path $env:LOCALAPPDATA ('DinoStoryGarden\Profiles\'+$InstanceId)
  $createdRoot=$false
  if($Action -ne 'Install'){
    if(!(Test-Path -LiteralPath $registry)){throw 'The selected installation is not registered.'}
    $record=Get-ItemProperty -LiteralPath $registry
    if((Test-Path -LiteralPath $uninstallRegistry) -and (Full (Get-ItemProperty -LiteralPath $uninstallRegistry).InstallLocation) -ne $target){throw 'Uninstall registration points at another folder.'}
    if((Full $record.InstallPath) -ne $target){throw 'The selected instance belongs to a different folder.'}
    if(!(Test-Path -LiteralPath $manifestPath -PathType Leaf)){throw 'Ownership manifest missing. Files unchanged.'}
    $manifestHash=Hash $manifestPath
    if(!$record.PSObject.Properties['ManifestSha256'] -or $manifestHash -ne $record.ManifestSha256){throw 'Ownership manifest changed. Files unchanged.'}
    $old=Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
    if($old.product -ne $identity -or $old.instanceId -ne $InstanceId -or (Full $old.installPath) -ne $target){throw 'The ownership manifest does not match this installation.'}
    foreach($entry in $old.files){
      $null=Child $target $entry.path
      if($entry.path.StartsWith('Source Code\',[StringComparison]::OrdinalIgnoreCase)){$report.preserved+=$entry.path;continue}
      $owned[$entry.path]=$entry.sha256
    }
    foreach($shortcut in $old.shortcuts){
      if([string]$shortcut.path -notin $allowedLinks){throw 'Shortcut outside the selected instance.'}
      Assert-NoReparse $shortcut.path
      $oldLinks[$shortcut.path]=$shortcut.sha256
    }
    $profile=Full $old.profilePath
    if($old.PSObject.Properties['sourceFolders']){$priorSource=@($old.sourceFolders)}
    if($old.PSObject.Properties['createdRoot']){$createdRoot=$old.createdRoot}
    Assert-Idle $profile
  }else{
    if((Test-Path -LiteralPath $registry) -or (Test-Path -LiteralPath $uninstallRegistry)){throw 'This instance already exists. Choose Upgrade explicitly.'}
    $createdRoot=!(Test-Path -LiteralPath $target)
    if(!$createdRoot -and (!(Test-Path -LiteralPath $target -PathType Container) -or (Get-ChildItem -LiteralPath $target -Force | Select-Object -First 1))){throw 'Choose an empty installation folder.'}
    if(Test-Path -LiteralPath $profile){throw 'A profile already exists for that installation identity.'}
  }
  if((Inside $target $profile) -or (Inside $profile $target)){throw 'Profiles must remain outside the installation folder.'}
  if($sourceFiles.Count -and ((Inside $profile $SourceTarget) -or (Inside $SourceTarget $profile))){throw 'Source and save folders must be separate.'}
  $report.profilePath=$profile
  $items=@()
  $requestedLinks=@()
  if($Action -ne 'Uninstall'){
    $payload=Join-Path $PSScriptRoot 'payload'
    $items=@(Get-CheckedFiles $package.payload $payload $target)
    foreach($needed in 'Game\index.html','Game\safari\index.html','DinoStoryGarden.ico','Play Garden.vbs','Play Safari.vbs','Launch-Game.ps1'){
      if($needed -notin $items.path){throw "Incomplete game payload: $needed"}
    }
    $uninstaller=Join-Path $payload 'Uninstall.exe'
    $items+=[pscustomobject]@{path='Uninstall.exe';file=$uninstaller;dest=(Child $target 'Uninstall.exe');sha256=(Hash $uninstaller)}
    Reserve $target ([IO.FileInfo]::new($uninstaller).Length)
    foreach($item in $items){
      if(Test-Path -LiteralPath $item.dest){
        if(!$owned.ContainsKey($item.path) -or (Hash $item.dest) -ne $owned[$item.path]){throw "Setup preserved a changed or unrelated file at $($item.dest). Move that file to a backup location and retry."}
      }
    }
    $requestedLinks=@($gardenLink,$safariLink)
    if($Desktop -eq '1' -or $oldLinks.ContainsKey($desktopLink)){$requestedLinks+=$desktopLink}
    foreach($link in $requestedLinks){
      Assert-NoReparse $link
      if((Test-Path -LiteralPath $link) -and (!$oldLinks.ContainsKey($link) -or (Hash $link) -ne $oldLinks[$link])){throw "Preserving unrelated or edited shortcut: $link"}
    }
  }

  # Keep the journal beside the installation. User-owned material is never
  # snapshotted, removed, or placed in the package or game tree.
  $script:backup=Join-Path ([IO.Path]::GetDirectoryName($target)) ('.DinoRollback-'+$transaction.Substring(0,12))
  $journal=Join-Path $backup 'files.jsonl'
  Assert-NoReparse $backup
  if(Test-Path -LiteralPath $backup){throw 'Unexpected rollback directory conflict.'}
  foreach($path in $owned.Keys){
    $file=Child $target $path
    if(Test-Path -LiteralPath $file -PathType Leaf){Reserve $backup ([IO.FileInfo]::new($file).Length)}
  }
  Reserve $backup 256KB
  Assert-Capacity
  Snapshot-Key $registry
  Snapshot-Key $uninstallRegistry
  if($sourceFiles.Count){Export-Source;$priorSource+=$SourceTarget}
  [void][IO.Directory]::CreateDirectory($backup)
  $report.rollbackFolder=$backup
  Save-Json $report $log
  Save-Json $oldKeys (Join-Path $backup 'registry.json')
  Save-Json $report (Join-Path $backup 'action.json')
  if($Action -eq 'Uninstall'){
    foreach($path in $owned.Keys){
      $file=Child $target $path
      if(![IO.File]::Exists($file)){continue}
      if((Hash $file) -ne $owned[$path]){$report.preserved+=$path;continue}
      Commit-File $file $owned[$path] '' ''
      $report.removed+=$path
    }
    foreach($link in $oldLinks.Keys){
      if(![IO.File]::Exists($link)){continue}
      if((Hash $link) -ne $oldLinks[$link]){$report.preserved+=$link;continue}
      Commit-File $link $oldLinks[$link] '' ''
    }
    Commit-File $manifestPath $manifestHash '' ''
    $script:mutatedKeys=$true
    Remove-Item -LiteralPath $registry
    if(Test-Path -LiteralPath $uninstallRegistry){Remove-Item -LiteralPath $uninstallRegistry}
    # Only prune folders created and recorded by this version. Legacy installs
    # may have used an existing empty folder so leave their containers alone.
    if($old.PSObject.Properties['directories']){
      foreach($relative in ($old.directories | Sort-Object Length -Descending)){
        $dir=Child $target $relative
        if([IO.Directory]::Exists($dir)){try{[IO.Directory]::Delete($dir,$false)}catch{$report.preserved+=$dir}}
      }
    }
    if($createdRoot){try{[IO.Directory]::Delete($target,$false)}catch{$report.preserved+=$target}}
    return
  }

  $directories=@{}
  if($old -and $old.PSObject.Properties['directories']){foreach($dir in $old.directories){$directories[$dir]=$true}}
  foreach($item in $items){
    $dir=[IO.Path]::GetDirectoryName($item.dest)
    while($dir -ne $target){
      if(![IO.Directory]::Exists($dir)){$directories[$dir.Substring($target.Length+1)]=$true}
      $dir=[IO.Path]::GetDirectoryName($dir)
    }
    Commit-File $item.dest $owned[$item.path] $item.file $item.sha256
    $owned[$item.path]=$item.sha256
    $report.written+=$item.path
  }
  $links=@()
  $shell=New-Object -ComObject WScript.Shell
  foreach($link in $requestedLinks){
    $mode=if($link -eq $safariLink){'Safari'}else{'Garden'}
    $tmp=Join-Path $PSScriptRoot ('shortcut-'+$links.Count+'.lnk')
    $shortcut=$shell.CreateShortcut($tmp)
    $shortcut.TargetPath=Join-Path $env:WINDIR 'System32\wscript.exe'
    $shortcut.Arguments='"'+(Join-Path $target ('Play '+$mode+'.vbs'))+'"'
    $shortcut.WorkingDirectory=$target
    $shortcut.Description=[IO.Path]::GetFileNameWithoutExtension($link)
    $shortcut.IconLocation=(Join-Path $target 'DinoStoryGarden.ico')+',0'
    $shortcut.Save()
    $digest=Hash $tmp
    Commit-File $link $oldLinks[$link] $tmp $digest
    $links+=[pscustomobject]@{path=$link;sha256=$digest}
  }
  $files=@(foreach($path in ($owned.Keys | Sort-Object)){[pscustomobject]@{path=$path;sha256=$owned[$path]}})
  $withSource=$priorSource.Count -gt 0 -or ($old -and $old.sourceInstalled)
  $manifest=[ordered]@{
    schema=2;product=$identity;instanceId=$InstanceId;installPath=$target
    version=$ReleaseVersion;sourceCommit=$SourceCommit;sourceInstalled=[bool]$withSource
    sourceFolders=$priorSource;profilePath=$profile;files=$files;shortcuts=$links
    createdRoot=$createdRoot;directories=@($directories.Keys | Sort-Object)
  }
  $tmp=Join-Path $PSScriptRoot 'installation.json'
  Save-Json $manifest $tmp
  Commit-File $manifestPath $manifestHash $tmp (Hash $tmp)
  $script:mutatedKeys=$true
  $remove=Join-Path $target 'Uninstall.exe'
  Set-Key $uninstallRegistry @{
    DisplayName=$shortName;DisplayVersion=$ReleaseVersion;Publisher='Dino Story Garden';InstallLocation=$target
    UninstallString=('"'+$remove+'"');QuietUninstallString=('"'+$remove+'" /S')
    DisplayIcon=(Join-Path $target 'DinoStoryGarden.ico');NoModify=1;NoRepair=1
  }
  Set-Key $registry @{
    InstallPath=$target;DisplayName=$shortName;Version=$ReleaseVersion;UninstallPath=$remove
    SourceInstalled=([int]$withSource).ToString();ManifestSha256=(Hash $manifestPath)
  }
}

function Remove-RollbackFiles{
  # Never recursively remove a directory. Remove only this transaction's own
  # snapshots, then the journal and empty container. Retain on any discrepancy.
  if(!$backup -or ![IO.Directory]::Exists($backup)){return}
  Assert-NoReparse $backup
  foreach($change in $changes){
    if($change.before -and [IO.File]::Exists($change.before)){
      Assert-NoReparse $change.before
      if((Hash $change.before) -ne $change.original){return}
      [IO.File]::Delete($change.before)
    }
  }
  foreach($name in 'registry.json','action.json','files.jsonl'){
    $meta=Child $backup $name
    if([IO.File]::Exists($meta)){[IO.File]::Delete($meta)}
  }
  [IO.Directory]::Delete($backup,$false)
  $report.Remove('rollbackFolder')
}

try{
  # Opt-in for disposable integration tests. Never fall back to production
  # registration or shortcuts when a fixture is set.
  if($fixture){
    if($fixture -cnotmatch '^D:\\.+\\work\\setup-fixtures\\([0-9a-f]{32})$'){throw 'Invalid test fixture.'}
    $fixtureId=$Matches[1]
    if((Full $fixture) -ne $fixture -or !(Test-Path -LiteralPath $fixture -PathType Container)){throw 'Missing test fixture.'}
    Assert-NoReparse $fixture
    $baseRegistry="HKCU:\Software\DinoStoryGarden\Fixtures\$fixtureId\Instances"
    $paths=@($env:LOCALAPPDATA,$env:TEMP,$env:TMP)
    if($Action -ne 'source'){$paths+=$TargetPath}
    if($IncludeSource -eq '1'){$paths+=$SourceTarget}
    if($ResultPath){$paths+=$ResultPath}
    foreach($path in $paths){
      if(!(Inside $fixture (Full $path)) -or $path -eq $fixture){throw 'Destination outside test fixture.'}
      Assert-NoReparse $path
    }
  }
  $lock=[Threading.Mutex]::new($false,'Local\DinoStoryGarden-Installer')
  try{$locked=$lock.WaitOne(0)}catch [Threading.AbandonedMutexException]{$locked=$true}
  if(!$locked){throw 'Another Dino Story Garden setup is running. Wait for it to finish and try again.'}
  $logFolder=Join-Path $env:LOCALAPPDATA 'DinoStoryGarden\SetupLogs'
  Assert-NoReparse $logFolder
  [void][IO.Directory]::CreateDirectory($logFolder)
  $log=Join-Path $logFolder ($transaction+'.json')
  $report.log=$log
  Save-Json $report $log
  if($ResultPath){
    $dest=Full $ResultPath
    Assert-NoReparse $dest
    if([IO.Path]::GetExtension($dest) -ne '.json' -or (Test-Path -LiteralPath $dest)){throw 'A new JSON result filename is required.'}
    if(![IO.Directory]::Exists([IO.Path]::GetDirectoryName($dest))){throw 'Result folder is missing.'}
    $result=$dest
  }
  Invoke-Action
  $report.success=$true
  try{Remove-RollbackFiles}catch{$report.warning="Setup completed. Transaction evidence retained at $backup"}
  Write-Output "SUCCESS. Setup log: $log"
}catch{
  $report.error=$_.Exception.Message
  if(!$report.success -and ($changes.Count -or $mutatedKeys)){Undo-Changes}
  Write-Output ('ERROR: '+$report.error)
  if($backup -and [IO.Directory]::Exists($backup)){
    Write-Output "Recovery journal: $backup. See installer/README.md for file and registry recovery."
  }
  if($log){Write-Output "Log: $log"}
}finally{
  if($locked){$lock.ReleaseMutex()}
  if($lock){$lock.Dispose()}
  if($log){Save-Json $report $log}
  if($result){Save-Json $report $result}
}
if(!$report.success){exit 1}
exit 0
