Unicode true
!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!ifndef RELEASE_VERSION
!define RELEASE_VERSION "1.1.0"
!endif
!ifndef SOURCE_COMMIT
!define SOURCE_COMMIT "unrecorded"
!endif
Name "Dino Story Garden ${RELEASE_VERSION}"
OutFile "${OUTPUT_FILE}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
InstallDir "$LOCALAPPDATA\Programs\DinoStoryGarden"
ShowInstDetails show
ShowUninstDetails show
VIProductVersion "${RELEASE_VERSION}.0"
VIAddVersionKey "ProductName" "Dino Story Garden"
VIAddVersionKey "FileDescription" "Dino Story Garden per-user setup"
VIAddVersionKey "FileVersion" "${RELEASE_VERSION}"
VIAddVersionKey "LegalCopyright" "Dino Story Garden"
Var Mode
Var InstanceId
Var SourceEnabled
Var InstanceCount
Var ActionDialog
Var InstanceList
Var UpgradeRadio
Var SecondRadio
Var UninstallRadio
Var SourceCheck
Var SelectedId
Var SelectedPath
Var ResultPath
Var Parameters
Var CommandMode
Var DirectoryOverride
!define REGISTRY "Software\DinoStoryGarden\Instances"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
Page custom ActionPage ActionLeave
!define MUI_PAGE_CUSTOMFUNCTION_PRE DirectoryPre
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE DirectoryLeave
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TEXT "Your selected action is complete. Open the game from the Windows Start menu.$\r$\n$\r$\nSaved games are kept separately and survive uninstall."
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function NewInstance
  System::Call 'ole32::CoCreateGuid(g .r0) i.r1'
  StrCpy $InstanceId $0 36 1
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\DinoStoryGarden\$InstanceId"
FunctionEnd

Function .onInit
  SetShellVarContext current
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=worker.ps1 "${WORKER_FILE}"
  StrCpy $Mode ""
  StrCpy $SourceEnabled "0"
  StrCpy $InstanceCount 0
  ${GetParameters} $Parameters
  ${GetOptions} $Parameters "/MODE=" $CommandMode
  ${GetOptions} $Parameters "/INSTANCE=" $SelectedId
  ${GetOptions} $Parameters "/SOURCE=" $SourceEnabled
  ${GetOptions} $Parameters "/RESULT=" $ResultPath
  ${GetOptions} $Parameters "/TARGET=" $DirectoryOverride
  StrCpy $0 0
  loop_instances:
    EnumRegKey $1 HKCU "${REGISTRY}" $0
    StrCmp $1 "" end_instances
    ReadRegStr $2 HKCU "${REGISTRY}\$1" "InstallPath"
    StrCmp $2 "" next_instance
    WriteINIStr "$PLUGINSDIR\instances.ini" "instances" "$InstanceCount" "$1"
    IntOp $InstanceCount $InstanceCount + 1
    next_instance:
    IntOp $0 $0 + 1
    Goto loop_instances
  end_instances:
  ${If} $CommandMode != ""
    StrCpy $Mode $CommandMode
    Call ConfigureAction
  ${ElseIf} $InstanceCount == 0
    StrCpy $Mode "install"
    Call NewInstance
    ${If} $DirectoryOverride != ""
      StrCpy $INSTDIR $DirectoryOverride
    ${EndIf}
  ${Else}
    IfSilent 0 +4
      SetErrorLevel 2
      MessageBox MB_OK|MB_ICONSTOP "Existing installations require /MODE=upgrade, /MODE=second or /MODE=uninstall and an explicit /INSTANCE for upgrade/uninstall." /SD IDOK
      Quit
  ${EndIf}
FunctionEnd

Function ConfigureAction
  ${If} $Mode == "install"
    ${If} $InstanceCount != 0
      MessageBox MB_OK|MB_ICONSTOP "Existing copies were found. Choose upgrade, second or uninstall explicitly." /SD IDOK
      SetErrorLevel 2
      Quit
    ${EndIf}
    Call NewInstance
  ${ElseIf} $Mode == "second"
    Call NewInstance
  ${ElseIf} $Mode == "upgrade"
    Call SelectExisting
  ${ElseIf} $Mode == "uninstall"
    Call SelectExisting
  ${Else}
    MessageBox MB_OK|MB_ICONSTOP "Unknown setup action." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
  ${If} $DirectoryOverride != ""
    ${If} $Mode == "upgrade"
    ${OrIf} $Mode == "uninstall"
      ${If} $DirectoryOverride != $INSTDIR
        MessageBox MB_OK|MB_ICONSTOP "An existing copy must stay in its registered folder. Choose a second copy for a different destination." /SD IDOK
        SetErrorLevel 2
        Quit
      ${EndIf}
    ${Else}
      StrCpy $INSTDIR $DirectoryOverride
    ${EndIf}
  ${EndIf}
FunctionEnd

Function SelectExisting
  ReadRegStr $SelectedPath HKCU "${REGISTRY}\$SelectedId" "InstallPath"
  ${If} $SelectedId == ""
  ${OrIf} $SelectedPath == ""
    MessageBox MB_OK|MB_ICONSTOP "Select a registered installation." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
  StrCpy $InstanceId $SelectedId
  StrCpy $INSTDIR $SelectedPath
FunctionEnd

Function ActionPage
  !insertmacro MUI_HEADER_TEXT "Choose this installation" "Every copy has its own folder and saved progress."
  nsDialogs::Create 1018
  Pop $ActionDialog
  ${If} $InstanceCount > 0
    ${NSD_CreateLabel} 0 0 100% 13u "Installed copy:"
    Pop $0
    ${NSD_CreateDropList} 0 16u 100% 60u ""
    Pop $InstanceList
    StrCpy $0 0
    ${DoWhile} $0 < $InstanceCount
      ReadINIStr $1 "$PLUGINSDIR\instances.ini" "instances" "$0"
      ReadRegStr $2 HKCU "${REGISTRY}\$1" "InstallPath"
      ReadRegStr $3 HKCU "${REGISTRY}\$1" "Version"
      ${NSD_CB_AddString} $InstanceList "$3 | $2"
      IntOp $0 $0 + 1
    ${Loop}
    SendMessage $InstanceList ${CB_SETCURSEL} 0 0
    ${NSD_CreateFirstRadioButton} 0 42u 100% 16u "Upgrade the selected copy (keep its saved progress)"
    Pop $UpgradeRadio
    ${NSD_CreateAdditionalRadioButton} 0 63u 100% 16u "Install a second, independent copy"
    Pop $SecondRadio
    ${NSD_CreateAdditionalRadioButton} 0 84u 100% 16u "Uninstall the selected copy (keep saves and source code)"
    Pop $UninstallRadio
    ${NSD_CreateCheckBox} 0 111u 100% 16u "Include editable source code in a 'Source Code' folder"
    Pop $SourceCheck
  ${Else}
    ${NSD_CreateLabel} 0 0 100% 36u "Install Dino Story Garden and Cretaceous Safari for this Windows user. No administrator access is needed."
    Pop $0
    ${NSD_CreateCheckBox} 0 53u 100% 18u "Include editable source code in a 'Source Code' folder"
    Pop $SourceCheck
    ${NSD_CreateLabel} 0 88u 100% 35u "Your progress lives outside the installation folder. Uninstall keeps saved games, the Source Code folder and unrelated files."
    Pop $0
  ${EndIf}
  ${If} $SourceEnabled == "1"
    ${NSD_Check} $SourceCheck
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function ActionLeave
  ${NSD_GetState} $SourceCheck $SourceEnabled
  ${If} $InstanceCount > 0
    ${NSD_CB_GetSelectionIndex} $InstanceList $0
    ReadINIStr $SelectedId "$PLUGINSDIR\instances.ini" "instances" "$0"
    ${NSD_GetState} $UpgradeRadio $0
    ${NSD_GetState} $SecondRadio $1
    ${NSD_GetState} $UninstallRadio $2
    ${If} $0 == ${BST_CHECKED}
      StrCpy $Mode "upgrade"
    ${ElseIf} $1 == ${BST_CHECKED}
      StrCpy $Mode "second"
    ${ElseIf} $2 == ${BST_CHECKED}
      StrCpy $Mode "uninstall"
      MessageBox MB_YESNO|MB_ICONQUESTION "Uninstall the selected copy? Saved games, the Source Code folder, modified files and unrelated files will remain." IDYES +2
      Abort
    ${Else}
      MessageBox MB_OK|MB_ICONINFORMATION "Choose upgrade, a second copy, or uninstall."
      Abort
    ${EndIf}
    Call ConfigureAction
  ${EndIf}
FunctionEnd

Function DirectoryPre
  ${If} $Mode == "upgrade"
  ${OrIf} $Mode == "uninstall"
    Abort
  ${EndIf}
FunctionEnd

Function DirectoryLeave
  ; Full destination/ownership validation is repeated in the worker before writes.
  ${If} $INSTDIR == ""
    Abort
  ${EndIf}
FunctionEnd

Section "Dino Story Garden"
  ${If} $Mode == "uninstall"
    IfFileExists "$INSTDIR\Uninstall.exe" 0 uninstall_missing
    DetailPrint "Uninstalling the explicitly selected copy: $INSTDIR"
    ExecWait '"$INSTDIR\Uninstall.exe" /S /INSTANCE=$InstanceId /RESULT="$ResultPath" _?=$INSTDIR' $0
    ${If} $0 != 0
      MessageBox MB_OK|MB_ICONSTOP "The selected uninstaller did not finish. Its files were left in place where possible." /SD IDOK
      SetErrorLevel 1
      Abort
    ${EndIf}
    Delete "$INSTDIR\Uninstall.exe"
    RMDir "$INSTDIR"
    Goto done
    uninstall_missing:
    MessageBox MB_OK|MB_ICONSTOP "The selected copy's uninstaller is missing. Nothing was removed." /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
  SetOutPath "$PLUGINSDIR\payload"
  File /r "${PAYLOAD_DIR}\*"
  WriteUninstaller "$PLUGINSDIR\payload\Uninstall.exe"
  SetOutPath "$PLUGINSDIR\source"
  ${If} $SourceEnabled == "1"
    File /r "${SOURCE_DIR}\*"
  ${EndIf}
  StrCpy $0 "Install"
  ${If} $Mode == "upgrade"
    StrCpy $0 "Upgrade"
  ${EndIf}
  DetailPrint "$0 -> $INSTDIR"
  nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\worker.ps1" -Action $0 -TargetPath "$INSTDIR" -InstanceId "$InstanceId" -PayloadPath "$PLUGINSDIR\payload" -SourcePath "$PLUGINSDIR\source" -IncludeSource "$SourceEnabled" -ReleaseVersion "${RELEASE_VERSION}" -SourceCommit "${SOURCE_COMMIT}" -ResultPath "$ResultPath"'
  Pop $0
  Pop $1
  DetailPrint "$1"
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONSTOP "Setup could not complete safely:$\r$\n$1" /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
  done:
SectionEnd

Function un.onInit
  SetShellVarContext current
  InitPluginsDir
  ${GetParameters} $Parameters
  ${GetOptions} $Parameters "/RESULT=" $ResultPath
  ${GetOptions} $Parameters "/INSTANCE=" $InstanceId
  ${If} $InstanceId == ""
    StrCpy $0 0
    lookup_instance:
      EnumRegKey $1 HKCU "${REGISTRY}" $0
      StrCmp $1 "" invalid_uninstall
      ReadRegStr $2 HKCU "${REGISTRY}\$1" "InstallPath"
      ${If} $2 == $INSTDIR
        StrCpy $InstanceId $1
        Goto found_instance
      ${EndIf}
      IntOp $0 $0 + 1
      Goto lookup_instance
    invalid_uninstall:
      MessageBox MB_OK|MB_ICONSTOP "This copy is not registered. No files will be removed." /SD IDOK
      SetErrorLevel 1
      Quit
    found_instance:
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetOutPath "$PLUGINSDIR"
  File /oname=worker.ps1 "${WORKER_FILE}"
  nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\worker.ps1" -Action Uninstall -TargetPath "$INSTDIR" -InstanceId "$InstanceId" -ResultPath "$ResultPath"'
  Pop $0
  Pop $1
  DetailPrint "$1"
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONSTOP "Uninstall stopped safely:$\r$\n$1" /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
SectionEnd
