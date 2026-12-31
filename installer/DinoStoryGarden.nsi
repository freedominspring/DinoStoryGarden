Unicode true
!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!ifndef RELEASE_VERSION
!define RELEASE_VERSION "1.2.0"
!endif
!ifndef SOURCE_COMMIT
!define SOURCE_COMMIT "unrecorded"
!endif
Name "Dino Story Garden ${RELEASE_VERSION}"
OutFile "${OUTPUT_FILE}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
InstallDir "D:\Games\DinoStoryGarden"
!define MUI_ICON "${ICON_FILE}"
!define MUI_UNICON "${ICON_FILE}"
ShowInstDetails show
ShowUninstDetails show
VIProductVersion "${RELEASE_VERSION}.0"
VIAddVersionKey "ProductName" "Dino Story Garden"
VIAddVersionKey "FileDescription" "Dino Story Garden per-user setup"
VIAddVersionKey "FileVersion" "${RELEASE_VERSION}"
VIAddVersionKey "LegalCopyright" "Copyright (c) 2026 Joseph Leo Hickey III"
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
Var DesktopCheck
Var DesktopEnabled
Var SourceOnlyRadio
Var SourceTarget
Var SourceEdit
Var Browse
Var Review
Var InstanceVersion
Var ConfirmText
Var SelectedId
Var SelectedPath
Var ResultPath
Var Parameters
Var CommandMode
Var DirectoryOverride
Var RegistryBase
Var FixtureId
!define REGISTRY "$RegistryBase"
!macro SelectRegistry
  StrCpy $RegistryBase "Software\DinoStoryGarden\Instances"
  ReadEnvStr $0 DINO_SETUP_FIXTURE
  StrCpy $FixtureId ""
  ${If} $0 != ""
    ${GetFileName} "$0" $FixtureId
    StrCpy $RegistryBase "Software\DinoStoryGarden\Fixtures\$FixtureId\Instances"
  ${EndIf}
!macroend
!define MUI_CUSTOMFUNCTION_GUIINIT MarkFixture
Function MarkFixture
  ${If} $FixtureId != ""
    GetDlgItem $0 $HWNDPARENT 1028
    SendMessage $0 ${WM_SETTEXT} 0 "STR:[fixture $FixtureId]"
    SendMessage $HWNDPARENT ${WM_SETTEXT} 0 "STR:Dino Story Garden ${RELEASE_VERSION} [fixture $FixtureId]"
  ${EndIf}
FunctionEnd
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
Page custom ActionPage ActionLeave
!define MUI_PAGE_CUSTOMFUNCTION_PRE DirectoryPre
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE DirectoryLeave
!insertmacro MUI_PAGE_DIRECTORY
Page custom SourcePage SourceLeave
Page custom ReviewPage
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TEXT "Your selected action is complete. Start installed copies from the Windows Start menu. Saved games and extracted source survive uninstall."
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function NewInstance
  System::Call 'ole32::CoCreateGuid(g .r0) i.r1'
  StrCpy $InstanceId $0 36 1
  StrCpy $INSTDIR "D:\Games\DinoStoryGarden\$InstanceId"
FunctionEnd

Function .onInit
  SetShellVarContext current
  !insertmacro SelectRegistry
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
  ${GetOptions} $Parameters "/DESKTOP=" $DesktopEnabled
  ${GetOptions} $Parameters "/SOURCETARGET=" $SourceTarget
  ${If} $DesktopEnabled == ""
    StrCpy $DesktopEnabled "0"
  ${EndIf}
  ${If} $SourceEnabled == ""
    StrCpy $SourceEnabled "0"
  ${EndIf}
  ${If} $SourceTarget == ""
    StrCpy $SourceTarget "D:\Source\Dino Story Garden Source v${RELEASE_VERSION}"
  ${EndIf}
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
  ${If} $Mode == "source"
    StrCpy $SourceEnabled 1
    StrCpy $DesktopEnabled 0
    StrCpy $InstanceId ""
    StrCpy $INSTDIR "$SourceTarget"
    Return
  ${ElseIf} $Mode == "install"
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
    StrCpy $DesktopEnabled 0
    StrCpy $SourceEnabled 0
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
  ReadRegStr $InstanceVersion HKCU "${REGISTRY}\$SelectedId" "Version"
  StrCpy $InstanceId $SelectedId
  StrCpy $INSTDIR $SelectedPath
FunctionEnd

Function ActionPage
  !insertmacro MUI_HEADER_TEXT "Dino Story Garden" "Choose an action. Each installed copy has independent saves."
  nsDialogs::Create 1018
  Pop $ActionDialog
  ${If} $InstanceCount > 0
    ${NSD_CreateDropList} 0 0 100% 75u ""
    Pop $InstanceList
    StrCpy $0 0
    ${DoWhile} $0 < $InstanceCount
      ReadINIStr $1 "$PLUGINSDIR\instances.ini" "instances" "$0"
      ReadRegStr $2 HKCU "${REGISTRY}\$1" "InstallPath"
      ReadRegStr $3 HKCU "${REGISTRY}\$1" "Version"
      ReadRegStr $4 HKCU "${REGISTRY}\$1" "DisplayName"
      ${NSD_CB_AddString} $InstanceList "$4 | $3 | $2"
      IntOp $0 $0 + 1
    ${Loop}
    SendMessage $InstanceList ${CB_SETCURSEL} 0 0
    ${NSD_CreateFirstRadioButton} 0 23u 100% 14u "Upgrade the selected copy and keep its progress"
    Pop $UpgradeRadio
    ${NSD_CreateAdditionalRadioButton} 0 39u 100% 14u "Install a separate second copy"
    Pop $SecondRadio
    ${NSD_CreateAdditionalRadioButton} 0 55u 100% 14u "Uninstall the selected copy and keep saves and source"
    Pop $UninstallRadio
  ${Else}
    ${NSD_CreateLabel} 0 0 100% 34u "Play Dino Story Garden, Dino Picnic and Cretaceous Safari. The game needs Microsoft Edge or Google Chrome."
    Pop $0
    ${NSD_CreateFirstRadioButton} 0 40u 100% 20u "Install for this Windows account (${RUNTIME_MIB} MiB)"
    Pop $SecondRadio
    ${NSD_Check} $SecondRadio
  ${EndIf}
  ${NSD_CreateAdditionalRadioButton} 0 71u 100% 14u "Extract Windows and Android source only"
  Pop $SourceOnlyRadio
  ${NSD_CreateCheckBox} 0 96u 100% 16u "Also extract complete source with the game (${SOURCE_MIB} MiB)"
  Pop $SourceCheck
  ${NSD_CreateCheckBox} 0 116u 100% 16u "Add a desktop shortcut for this copy"
  Pop $DesktopCheck
  ${NSD_SetState} $SourceCheck $SourceEnabled
  ${NSD_SetState} $DesktopCheck $DesktopEnabled
  ${NSD_OnClick} $SourceOnlyRadio ChoicesChanged
  ${NSD_OnClick} $SecondRadio ChoicesChanged
  ${If} $InstanceCount > 0
    ${NSD_OnClick} $UpgradeRadio ChoicesChanged
    ${NSD_OnClick} $UninstallRadio ChoicesChanged
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function ChoicesChanged
  Pop $0
  ${NSD_GetState} $SourceOnlyRadio $1
  StrCpy $2 0
  ${If} $InstanceCount > 0
    ${NSD_GetState} $UninstallRadio $2
  ${EndIf}
  ${If} $1 == ${BST_CHECKED}
  ${OrIf} $2 == ${BST_CHECKED}
    EnableWindow $DesktopCheck 0
    EnableWindow $SourceCheck 0
  ${Else}
    EnableWindow $DesktopCheck 1
    EnableWindow $SourceCheck 1
  ${EndIf}
FunctionEnd

Function ActionLeave
  ${NSD_GetState} $SourceCheck $SourceEnabled
  ${NSD_GetState} $DesktopCheck $DesktopEnabled
  ${NSD_GetState} $SourceOnlyRadio $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $Mode "source"
  ${ElseIf} $InstanceCount > 0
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
    ${Else}
      MessageBox MB_OK|MB_ICONINFORMATION "Choose an action before continuing."
      Abort
    ${EndIf}
  ${Else}
    StrCpy $Mode "install"
  ${EndIf}
  Call ConfigureAction
FunctionEnd

Function DirectoryPre
  ${If} $Mode == "upgrade"
  ${OrIf} $Mode == "uninstall"
  ${OrIf} $Mode == "source"
    Abort
  ${EndIf}
FunctionEnd

Function DirectoryLeave
  ${If} $INSTDIR == ""
    Abort
  ${EndIf}
FunctionEnd

Function SourcePage
  ${If} $SourceEnabled != 1
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Choose a new source folder" "Complete Windows, Android and shared source requires ${SOURCE_MIB} MiB."
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateLabel} 0 3u 100% 39u "Choose a parent folder with Browse or type a new folder name. Setup preserves existing source folders and will refuse to overwrite them."
  Pop $0
  ${NSD_CreateDirRequest} 0 48u 77% 15u "$SourceTarget"
  Pop $SourceEdit
  ${NSD_OnChange} $SourceEdit SourceChanged
  ${NSD_CreateBrowseButton} 79% 47u 21% 17u "Browse..."
  Pop $Browse
  ${NSD_OnClick} $Browse BrowseSource
  ${NSD_CreateLabel} 0 81u 100% 34u "Source stays separate from the installed game. You keep this folder if you uninstall."
  Pop $0
  nsDialogs::Show
FunctionEnd

Function BrowseSource
  Pop $0
  nsDialogs::SelectFolderDialog "Choose a parent for the new source folder" "D:\"
  Pop $0
  ${If} $0 != error
    ${NSD_SetText} $SourceEdit "$0\Dino Story Garden Source v${RELEASE_VERSION}"
  ${EndIf}
FunctionEnd

; Mirror edits while the control is live. On some systems the edit handle
; cannot be read reliably when advancing from the directory wizard.
Function SourceChanged
  Pop $0
  ${NSD_GetText} $0 $SourceTarget
FunctionEnd

Function SourceLeave
  ${If} $SourceTarget == ""
    MessageBox MB_OK|MB_ICONINFORMATION "Enter the path of a new source folder."
    Abort
  ${EndIf}
  ${If} ${FileExists} "$SourceTarget"
    MessageBox MB_OK|MB_ICONINFORMATION "Choose a new folder. This destination already exists."
    Abort
  ${EndIf}
FunctionEnd

Function ReviewPage
  !insertmacro MUI_HEADER_TEXT "Review before continuing" "Check the selected copy and folders. Cancel to leave them unchanged."
  nsDialogs::Create 1018
  Pop $Review
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:Confirm"
  StrCpy $ConfirmText "Dino Story Garden ${RELEASE_VERSION} | $Mode"
  ${If} $Mode == "upgrade"
  ${OrIf} $Mode == "uninstall"
    StrCpy $ConfirmText "$ConfirmText$\r$\nSelected version $InstanceVersion | $InstanceId"
  ${EndIf}
  ${If} $Mode != "source"
    StrCpy $ConfirmText "$ConfirmText$\r$\n$INSTDIR"
  ${EndIf}
  ${If} $SourceEnabled == 1
    StrCpy $ConfirmText "$ConfirmText$\r$\n$\r$\nSource (${SOURCE_MIB} MiB)$\r$\n$SourceTarget"
  ${EndIf}
  ${If} $DesktopEnabled == 1
    StrCpy $ConfirmText "$ConfirmText$\r$\n$\r$\nAdd desktop shortcut."
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 136u "$ConfirmText"
  Pop $0
  nsDialogs::Show
FunctionEnd

; Unicode sidecar avoids command-line length limits and interpolation of user paths.
!macro RunWorker ACTION
  FileOpen $3 "$PLUGINSDIR\choices.txt" w
  FileWriteUTF16LE /BOM $3 "${ACTION}$\r$\n$INSTDIR$\r$\n$InstanceId$\r$\n$SourceEnabled$\r$\n$SourceTarget$\r$\n$DesktopEnabled$\r$\n$ResultPath$\r$\n${RELEASE_VERSION}$\r$\n${SOURCE_COMMIT}$\r$\n"
  FileClose $3
  nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\worker.ps1"'
  Pop $0
  Pop $1
  DetailPrint "$1"
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONSTOP "The requested action stopped.$\r$\n$1" /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
!macroend

Section "Dino Story Garden"
  SetOutPath "$PLUGINSDIR"
  File /oname=package.json "${INVENTORY_FILE}"
  ${If} $Mode != "uninstall"
    ${If} $Mode != "source"
      DetailPrint "Preparing game files ($INSTDIR)"
      SetOutPath "$PLUGINSDIR\payload"
      File /r "${PAYLOAD_DIR}\*"
      WriteUninstaller "$PLUGINSDIR\payload\Uninstall.exe"
    ${EndIf}
    ${If} $SourceEnabled == 1
      DetailPrint "Preparing source ($SourceTarget)"
      SetOutPath "$PLUGINSDIR\source"
      File /r "${SOURCE_DIR}\*"
    ${EndIf}
  ${EndIf}
  DetailPrint "Verifying files, storage and ownership..."
  !insertmacro RunWorker "$Mode"
SectionEnd

Function un.onInit
  SetShellVarContext current
  !insertmacro SelectRegistry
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
  StrCpy $DesktopEnabled 0
  StrCpy $SourceEnabled 0
  !insertmacro RunWorker "uninstall"
SectionEnd
