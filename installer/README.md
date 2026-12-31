# Windows installer and maintenance guide

## Installing or exporting the source

1. Choose **Extract all** on the Windows release ZIP. Keep its contents together and run **DinoStoryGarden-Setup-latest.exe** from the extracted directory. Check the release hashes first. The Windows game runs offline in Microsoft Edge or Google Chrome and uses Windows Script Host and Windows PowerShell 5.1. No administrator account, service or startup task is required.
2. For a fresh game choose **Install for this Windows account** and select an empty, dedicated local folder. With existing copies, the list shows their names, versions and paths. Select the correct copy and explicitly choose **Upgrade**, **Install a separate second copy**, or **Uninstall**. A second copy starts with independent progress. Upgrade and uninstall stay in the selected registered directory.
3. Optionally select **Add a desktop shortcut for this copy**. Start menu links are included for the Garden and Safari launchers. Open Dino Picnic from the Garden home screen. Each link carries the first eight characters of its installation ID and uses the installed dinosaur icon. Earlier manually created links, including an unnumbered desktop shortcut, remain user-owned. Upgrade retains a previously selected managed desktop shortcut.
4. For editable code, check **Also extract complete source with the game** or choose **Extract Windows and Android source only**. The source page shows the size and destination. **Browse** picks a parent, then appends a versioned folder name. Type a different unused destination if needed. An existing destination, even an empty source folder, is refused. Source-only mode creates no launcher, program registration or game installation.
5. Review the target paths and choose **Confirm**. Use **Cancel** before confirmation to leave the installation unchanged. Keep the source and program trees separate. Do not choose a development repository, a cloud placeholder or a redirected folder for the installation.

The default game path is `D:\Games\DinoStoryGarden\<instance-guid>`. The default developer snapshot goes in `D:\Source\Dino Story Garden Source v<version>`. The version in this filename comes from the packaged release. If a default destination is unavailable, choose another suitable destination explicitly. There is no fallback installer location.

The companion Android APK in the ZIP runs separately on Android. Windows setup never deploys it. The snapshot includes `game/`, `android/`, `installer/`, `scripts/`, `tests/`, the shared media and build instructions. `SOURCE_RELEASE.json` identifies the exact source revision and recorded game asset hashes. Git history and private signing material live outside the snapshot.

## Instance data and ownership

| Item | Location and handling |
| --- | --- |
| Browser profiles | `%LOCALAPPDATA%\DinoStoryGarden\Profiles\<guid>\Garden` and `Safari` by default. The Garden profile also holds the feeding game. On upgrade the worker always retains the exact previously recorded `profilePath`. |
| Program ownership | `installation.json` in the installation root. Schema 2 records SHA-256 for files and shortcut paths, created directories, product, version, commit, profile and extracted snapshot locations. Schema 1 ownership records are accepted for older copies. |
| Registration | `HKCU\Software\DinoStoryGarden\Instances\<guid>` contains the installation path and manifest digest. The corresponding Apps entry is under `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\DinoStoryGarden-<guid>`. |
| Logs | `%LOCALAPPDATA%\DinoStoryGarden\SetupLogs\<transaction>.json` records selected action, paths, file results, preservation and failures. Keep these local because they contain account-specific paths. |
| Icons | `DinoStoryGarden.ico` is embedded in setup and the uninstaller, installed beside the two VBS launchers and referenced from the dedicated Start menu and optional desktop links. Do not point shortcuts at installer staging or source files. |

Close the selected copy before upgrading or uninstalling it. For a manual save backup, close both browser windows for that copy, locate `profilePath` in its manifest and copy that entire directory to protected storage. Keep the original intact. Browser data can include private information. Never include profiles in a release or commit. Preserve the same account, path and origin when restoring and check progress in the application before treating a backup as usable.

The worker refuses a changed manifest, redirected path, nested installation, mismatched registration or colliding unrelated file. If a runtime file was edited, upgrade reports the path and stops before changing program files. Back up the edit separately and move the edited file out of the way before retrying, or install a second copy. Uninstall leaves saves, all extracted or legacy source, modified files, edited shortcuts and unknown files intact. Empty directories are pruned only if setup recorded creating them.

## Build from a frozen revision

Use NSIS 3 with Unicode support, the Modern UI 2 headers, nsDialogs, nsExec and the System plugin. The builder looks for `C:\Program Files (x86)\NSIS\makensis.exe`. Prepare the exact tracked source and generated runtime with the release scripts in the repository root. Set the build process temporary directory to a suitable project work folder before packaging. For the Windows step alone use the staged metadata rather than entering a version by hand.

```powershell
$stage = Get-Content -LiteralPath .\work\release-stage\stage-info.json -Raw | ConvertFrom-Json
.\installer\Build-Setup.ps1 -GameDir $stage.gameDir -SourceDir $stage.sourceDir -Version $stage.version -Commit $stage.sourceCommit
```

The default builder output is `outputs\DinoStoryGarden-Setup-latest.exe` plus an `.exe.json` sidecar. An alternate `-OutputFile` accepts a candidate path. The installer scripts, icon and NSIS input come from the staged revision, so commit installer edits before freezing. The builder validates matching source and game metadata, stages both snapshots under `work\installer-build\<guid>` and embeds the per-file `package.json` inventory in setup. The NSIS-generated uninstaller is hashed on installation. Keep the staging contents local for verification. ZIP delivery, Android signing, release records and remote publication belong to the parent release process.

## How setup works

- `DinoStoryGarden.nsi` gathers UI or silent options, enumerates per-user registrations and displays the review page. The installer passes a private UTF-16 options file to the included worker. The installed uninstaller uses the same worker. Removal through a newer setup never executes an arbitrary EXE found at a registered path.
- `Install-Worker.ps1` serializes changes with a local mutex. It checks identities, existing paths, selected running profiles, content hashes and destination space. Source files are verified in a fresh sibling folder before a final rename. A completed source export remains yours even if a subsequent game installation fails.
- Each changed game file and shortcut has an entry in the transaction journal before replacement. Setup verifies staged bytes and the final file. The installation manifest and registry entries are published after copying and shortcut creation. Runtime upgrades preserve recorded save paths, including earlier installations outside the new defaults.
- `Launch-Game.ps1` reads only the installed manifest and opens the requested local HTML in an isolated Edge or Chrome app window. A missing supported browser produces a message. Copying loose program files without the manifest cannot recreate a registered installation.

## Failure handling and recovery

An ordinary write failure triggers rollback. The log records `rollbackFailures` and the transaction folder if one was created. If rollback completed, check the old copy before retrying. Resolve a locked file by closing the selected game normally. Ensure the volume has room for staged files and the previous runtime, then retry with the original selection. A failed source transfer may leave a `.partial-<id>` directory. Preserve evidence and select a fresh destination.

If power loss or an interrupted process leaves an incomplete transaction, do not launch the affected copy or rerun setup over a mixture of two versions. A developer should perform the following steps with the original log and the sibling `.DinoRollback-<id>` folder.

1. Preserve the whole journal, the current installation and its separate profile. Verify the selected ID and target against `action.json` and the registration. Reject unexpected file locations or redirected paths.
2. Review `files.jsonl` from the last complete line backwards. Each entry records the destination, previous backup path if any, original SHA-256 and intended replacement SHA-256. Verify each backup against `original`. Leave already restored files alone. For a missing destination or one matching `after`, restore the corresponding verified backup. For a new file without a backup, retain it separately if necessary and remove it only if its hash still equals `after`. Preserve any unexpected edits and investigate first.
3. Compare the two selected HKCU keys against `registry.json`. Restore their earlier named values and value types only after restoring the program files. A new interrupted install may have had no previous entries. Never edit another instance or import a registry snapshot from another account.
4. Check the restored manifest digest against `ManifestSha256` and compare the runtime and link hashes. Verify the previous launch and saved progress before discarding any recovery material. User source and profile folders are always outside this rollback.

## Silent actions and tests

Pass `/S` and a specific `/MODE=install|second|upgrade|uninstall|source`. Use `/INSTANCE=<guid>` for upgrade or removal, `/TARGET="<empty installation folder>"` for a new game and `/SOURCE=1 /SOURCETARGET="<new source folder>"` to include source. `/MODE=source` already enables source extraction. `/DESKTOP=1` requests a dedicated desktop link. Optional `/RESULT="<new JSON filename>"` writes an extra local receipt in an existing folder. Silent install refuses an ambiguous existing-copy selection. The executable returns zero for success and a nonzero code on refusal or error.

```powershell
.\installer\Test-Setup.ps1 -Setup .\outputs\DinoStoryGarden-Setup-latest.exe
```

The test uses a unique D drive subtree for program files, source, child-process temporary files, logs and synthetic save data. It exercises the actual executable with temporary per-user registration and Start menu links. It leaves evidence under `work\installer-qa` by default. The combined release script overrides this with `work\release-stage\windows-qa`. Inspect the run's `summary.json`, individual action receipts and setup hash. A failed test can leave a registered test copy. Identify that exact ID from the evidence before removing it.

Before release, also exercise a clean first install and each visible choice, confirm cancellation from the review page, inspect the checked desktop link, launch the installed modes, verify a saved game survives an upgrade, and verify the neighboring copy still launches after uninstall. Check both an older supported version and the new version in a disposable environment. The silent suite checks shortcut fields and fixtures. Real visible interaction, browser launch and device testing require separate evidence.
