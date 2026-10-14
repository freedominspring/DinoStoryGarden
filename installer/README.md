# Windows setup

`Build-Setup.ps1` compiles the per-user NSIS setup. The release pipeline supplies a game staging folder and the source snapshot exported from the same Git commit:

```powershell
./installer/Build-Setup.ps1 -GameDir ./work/release-stage/game -SourceDir ./work/release-stage/source -Version 1.1.0 -Commit <full-commit-id>
```

The stable output is `outputs/DinoStoryGarden-Setup-latest.exe`. Its `.exe.json` sidecar records version, source commit and SHA-256. Build staging is temporary and excluded from Git. The release pipeline records asset hashes and copies the verified latest setup to the requested backup folder; the installer does not manage backups.

Setup uses NSIS 3 with `RequestExecutionLevel user`, and needs no administrator access. Existing copies appear in an instance selector with explicit upgrade, independent-copy and uninstall choices. No choice is preselected. A new copy receives a fresh GUID and a dedicated directory; a registered copy can only be upgraded in its registered location. A nonempty unmanaged destination is rejected.

The optional source checkbox installs the supplied snapshot in `Source Code`. Edited source files survive upgrades. Uninstall preserves the entire Source Code folder, including unmodified dependencies, media and any development files the user adds. The default developer build without `-SourceDir` includes an editable code snapshot and explains how to reuse the installed media; production releases supply the full Git-exported source.

Each installation has Garden and Cretaceous Safari Start menu shortcuts. A hidden launcher opens Edge or Chrome as a visible fullscreen app. It stores profiles under `%LOCALAPPDATA%\DinoStoryGarden\Profiles\<instance-guid>\Garden` and `Safari`, outside the installation. These profiles remain after uninstall. Prior portable-launcher profiles are left untouched.

`installation.json` lists installed paths, their SHA-256 hashes and this instance's shortcuts. Its own hash is recorded in the per-user registry. Upgrade and uninstall reject changed, missing or inconsistent ownership manifests and redirected/reparse paths. Uninstall removes individual unchanged owned runtime files; it does not recursively delete the installation tree. The entire Source Code subtree, user additions, edited files and external saves remain. Shortcuts are restricted to the two GUID-derived names in the current user's Start menu.

Run lifecycle QA with:

```powershell
./installer/Test-Setup.ps1 -Setup ./outputs/DinoStoryGarden-Setup-latest.exe
```

The test uses isolated folders under `work/installer-qa`, exercises the real EXE, and records JSON evidence. It covers source enabled/disabled, upgrade, a second copy, destination rejection, ownership-manifest corruption, selected-instance removal, retained edited source and saves. It leaves its deliberately preserved test files as evidence.

For automation, setup accepts `/S /MODE=install|second|upgrade|uninstall`, `/INSTANCE=<guid>` for an existing copy, `/SOURCE=0|1`, `/TARGET="<empty-folder>"` for a new copy and `/RESULT="<json-path>"`. Without an explicit mode, silent setup refuses to modify any existing installation.

Implementation references: [NSIS script reference](https://nsis.sourceforge.io/Docs/Chapter4.html), [nsDialogs controls](https://nsis.sourceforge.io/Docs/nsDialogs/Readme.html). The built EXE is unsigned unless the release owner supplies a signing certificate.
