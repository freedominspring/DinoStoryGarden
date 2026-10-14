param(
  [Parameter(Mandatory=$true)][ValidateSet('Install','Upgrade','Uninstall')][string]$Action,
  [Parameter(Mandatory=$true)][string]$TargetPath,
  [Parameter(Mandatory=$true)][string]$InstanceId,
  [string]$PayloadPath,
  [string]$SourcePath,
  [string]$IncludeSource='0',
  [string]$ReleaseVersion='1.1.0',
  [string]$SourceCommit='unrecorded',
  [string]$ResultPath
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2
$identity='DinoStoryGarden.Windows.v1'
$baseRegistry='HKCU:\Software\DinoStoryGarden\Instances'
$report=[ordered]@{action=$Action;instanceId=$InstanceId;target=$TargetPath;success=$false;preserved=@();removed=@();written=@()}
function Full([string]$Path){[IO.Path]::GetFullPath($Path).TrimEnd('\')}
function Hash([string]$Path){
  $stream=[IO.File]::OpenRead($Path);$algorithm=[Security.Cryptography.SHA256]::Create()
  try{([BitConverter]::ToString($algorithm.ComputeHash($stream))).Replace('-','').ToLowerInvariant()}finally{$stream.Dispose();$algorithm.Dispose()}
}
function Assert-NoReparse([string]$Path){
  $cursor=Full $Path
  while($cursor){
    if(Test-Path -LiteralPath $cursor){if((Get-Item -LiteralPath $cursor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw "Refusing a linked or redirected path: $cursor"}}
    $parent=[IO.Path]::GetDirectoryName($cursor);if($parent -eq $cursor){break};$cursor=$parent
  }
}
function Child([string]$Relative){
  if([IO.Path]::IsPathRooted($Relative) -or $Relative -match '(^|[\\/])\.\.([\\/]|$)' -or $Relative.Contains(':')){throw 'Invalid owned-file path.'}
  $path=Full (Join-Path $target $Relative)
  if(!$path.StartsWith($target+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Owned-file path escaped the installation.'}
  Assert-NoReparse $path
  return $path
}
function Save-Json([object]$Value,[string]$Path){$Value | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $Path -Encoding UTF8}
try{
  $guid=[guid]::Empty;if(![guid]::TryParse($InstanceId,[ref]$guid)){throw 'Invalid installation identity.'}
  $InstanceId=$guid.ToString();$report.instanceId=$InstanceId
  $target=Full $TargetPath;$report.target=$target
  if($target.Length -lt 12 -or $target -eq (Full $env:USERPROFILE) -or $target -eq (Full $env:LOCALAPPDATA)){throw 'Choose a dedicated installation folder.'}
  Assert-NoReparse $target
  $registry=Join-Path $baseRegistry $InstanceId
  $uninstallRegistry='HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\DinoStoryGarden-'+$InstanceId
  $manifestPath=Join-Path $target 'installation.json'
  $old=$null
  if($Action -ne 'Install'){
    if(!(Test-Path -LiteralPath $registry)){throw 'The selected installation is not registered.'}
    $record=Get-ItemProperty -LiteralPath $registry
    if((Full $record.InstallPath) -ne $target){throw 'The selected instance belongs to a different folder.'}
    if(!(Test-Path -LiteralPath $manifestPath -PathType Leaf)){throw 'The ownership manifest is missing. No files were changed.'}
    if(!$record.PSObject.Properties['ManifestSha256'] -or (Hash $manifestPath) -ne $record.ManifestSha256){throw 'The ownership manifest was changed or is not verified. No files were changed.'}
    $old=Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
    if($old.product -ne $identity -or $old.instanceId -ne $InstanceId -or (Full $old.installPath) -ne $target){throw 'The ownership manifest does not match this installation.'}
    foreach($entry in $old.files){$null=Child $entry.path}
    $allowedLinks=@((Join-Path ([Environment]::GetFolderPath('Programs')) ('Dino Story Garden ('+$InstanceId.Substring(0,8)+').lnk')),(Join-Path ([Environment]::GetFolderPath('Programs')) ('Cretaceous Safari ('+$InstanceId.Substring(0,8)+').lnk')))
    foreach($shortcut in $old.shortcuts){if([string]$shortcut.path -notin $allowedLinks){throw 'An ownership record names a shortcut outside this instance.'}}
  }else{
    if(Test-Path -LiteralPath $registry){throw 'This instance already exists. Choose Upgrade explicitly.'}
    if(Test-Path -LiteralPath $target){if(@(Get-ChildItem -LiteralPath $target -Force).Count){throw 'The destination is not empty. Choose an empty folder or upgrade a registered instance.'}}
  }
  if($Action -eq 'Uninstall'){
    # No wildcard or recursive deletion: retain additions, modified files and profiles.
    $directories=New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    foreach($entry in $old.files){
      if($entry.path.StartsWith('Source Code\',[StringComparison]::OrdinalIgnoreCase)){$report.preserved+=$entry.path;continue}
      $file=Child $entry.path
      if(Test-Path -LiteralPath $file -PathType Leaf){
        if((Hash $file) -eq $entry.sha256){
          try{Remove-Item -LiteralPath $file -Force;$report.removed+=$entry.path}catch{$report.preserved+=$entry.path}
        }else{$report.preserved+=$entry.path}
      }
      $dir=[IO.Path]::GetDirectoryName($file)
      while($dir -and $dir -ne $target){$null=$directories.Add($dir);$dir=[IO.Path]::GetDirectoryName($dir)}
    }
    foreach($shortcut in $old.shortcuts){
      $link=[string]$shortcut.path
      if((Test-Path -LiteralPath $link -PathType Leaf) -and (Hash $link) -eq $shortcut.sha256){Remove-Item -LiteralPath $link -Force}
    }
    Remove-Item -LiteralPath $registry
    Remove-Item -LiteralPath $uninstallRegistry -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $manifestPath -Force
    foreach($dir in ($directories | Sort-Object Length -Descending)){
      if((Test-Path -LiteralPath $dir -PathType Container) -and !(Get-ChildItem -LiteralPath $dir -Force | Select-Object -First 1)){Remove-Item -LiteralPath $dir}
    }
    if(!(Get-ChildItem -LiteralPath $target -Force | Select-Object -First 1)){Remove-Item -LiteralPath $target}
  }else{
    if(!(Test-Path -LiteralPath (Join-Path $PayloadPath 'Game\index.html'))){throw 'The game payload is incomplete.'}
    $owned=@{};if($old){foreach($entry in $old.files){$owned[$entry.path]=$entry}}
    $candidates=@(Get-ChildItem -LiteralPath $PayloadPath -Recurse -File | ForEach-Object { [pscustomobject]@{source=$_.FullName;relative=$_.FullName.Substring($PayloadPath.TrimEnd('\').Length+1);isSource=$false} })
    if($IncludeSource -eq '1'){
      if(!(Test-Path -LiteralPath $SourcePath -PathType Container)){throw 'The source-code payload is missing.'}
      $candidates+=@(Get-ChildItem -LiteralPath $SourcePath -Recurse -File | ForEach-Object { [pscustomobject]@{source=$_.FullName;relative='Source Code\'+$_.FullName.Substring($SourcePath.TrimEnd('\').Length+1);isSource=$true} })
    }
    # Validate every destination before writing any payload file.
    foreach($entry in $candidates){
      $file=Child $entry.relative
      if((Test-Path -LiteralPath $file) -and !$owned.ContainsKey($entry.relative)){throw "An unrelated file occupies a package path: $($entry.relative)"}
    }
    New-Item -ItemType Directory -Path $target -Force | Out-Null
    foreach($entry in $candidates){
      $file=Child $entry.relative
      if($entry.isSource -and (Test-Path -LiteralPath $file) -and (Hash $file) -ne $owned[$entry.relative].sha256){$report.preserved+=$entry.relative;continue}
      New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($file)) -Force | Out-Null
      Copy-Item -LiteralPath $entry.source -Destination $file -Force
      $owned[$entry.relative]=[pscustomobject]@{path=$entry.relative;sha256=(Hash $file)}
      $report.written+=$entry.relative
    }
    $shortName='Dino Story Garden ('+$InstanceId.Substring(0,8)+')'
    $shortcuts=@();$shell=New-Object -ComObject WScript.Shell
    $menu=[Environment]::GetFolderPath('Programs')
    foreach($mode in @('Garden','Safari')){
      $label=if($mode -eq 'Garden'){$shortName}else{'Cretaceous Safari ('+$InstanceId.Substring(0,8)+')'}
      $link=Join-Path $menu ($label+'.lnk')
      if(Test-Path -LiteralPath $link){
        $oldLink=@();if($old){$oldLink=@($old.shortcuts | Where-Object path -eq $link)}
        if(!$oldLink.Count -or (Hash $link) -ne $oldLink[0].sha256){throw 'A modified or unrelated Start menu shortcut already exists.'}
      }
      $shortcut=$shell.CreateShortcut($link);$shortcut.TargetPath=Join-Path $env:WINDIR 'System32\wscript.exe';$shortcut.Arguments='"'+(Join-Path $target ('Play '+$mode+'.vbs'))+'"';$shortcut.WorkingDirectory=$target;$shortcut.Description=$label;$shortcut.Save()
      $shortcuts+=[pscustomobject]@{path=$link;sha256=(Hash $link)}
    }
    $sourceInstalled=$IncludeSource -eq '1' -or ($old -and $old.sourceInstalled)
    $manifest=[ordered]@{schema=1;product=$identity;instanceId=$InstanceId;installPath=$target;version=$ReleaseVersion;sourceCommit=$SourceCommit;sourceInstalled=[bool]$sourceInstalled;profilePath=(Join-Path $env:LOCALAPPDATA ('DinoStoryGarden\Profiles\'+$InstanceId));files=@($owned.Values | Sort-Object path);shortcuts=$shortcuts}
    Save-Json $manifest $manifestPath
    New-Item -Path $registry -Force | Out-Null
    $values=@{InstallPath=$target;DisplayName=$shortName;Version=$ReleaseVersion;UninstallPath=(Join-Path $target 'Uninstall.exe');SourceInstalled=([int]$sourceInstalled).ToString();ManifestSha256=(Hash $manifestPath)}
    foreach($name in $values.Keys){New-ItemProperty -LiteralPath $registry -Name $name -Value $values[$name] -PropertyType String -Force | Out-Null}
    New-Item -Path $uninstallRegistry -Force | Out-Null
    $values=@{DisplayName=$shortName;DisplayVersion=$ReleaseVersion;Publisher='Dino Story Garden';InstallLocation=$target;UninstallString=('"'+(Join-Path $target 'Uninstall.exe')+'"');QuietUninstallString=('"'+(Join-Path $target 'Uninstall.exe')+'" /S');DisplayIcon=(Join-Path $target 'Uninstall.exe')}
    foreach($name in $values.Keys){New-ItemProperty -LiteralPath $uninstallRegistry -Name $name -Value $values[$name] -PropertyType String -Force | Out-Null}
    foreach($name in @('NoModify','NoRepair')){New-ItemProperty -LiteralPath $uninstallRegistry -Name $name -Value 1 -PropertyType DWord -Force | Out-Null}
  }
  $report.success=$true
  if($ResultPath){Save-Json $report $ResultPath}
  Write-Output 'SUCCESS'
  exit 0
}catch{
  $report.error=$_.Exception.Message
  if($ResultPath){Save-Json $report $ResultPath}
  Write-Output ('ERROR: '+$_.Exception.Message)
  exit 1
}
