# Dino Story Garden

An offline dinosaur game for supervised shared play. The tapping game has 36 adventures, six picture storybooks, musical hit feedback and a stamp scrapbook. Cretaceous Run adds a separate 3D cooperative safari for Windows.

## Source and releases

- `game/`: the one canonical copy of browser source, sprite atlases, models and audio.
- `android/`: native Android host and instrumentation tests. Game files are staged under `work/` when building.
- `installer/`: per-user Windows setup, launcher and owned-file uninstall worker.
- `scripts/`: reproducible staging, build and release recording.
- `tests/`: browser and core regression tests.
- `releases/`: small version/commit/asset/artifact hash records.

Generated APKs, EXEs, exports, caches, test installs and signing secrets are excluded from Git. There is no archive copy for each version. Git tracks the source and each distinct canonical asset; tags identify release source.

## Latest downloads

The stable filenames are `outputs/DinoStoryGarden-Setup-latest.exe` and `outputs/DinoStoryGarden-Android.apk`. The existing APK download filename is retained. The same verified files are copied to `DINO_BACKUP_DIR`. Only this game's two latest filenames and its latest metadata are replaced.

Windows setup detects registered copies and requires an explicit upgrade, second-copy or uninstall choice. An optional checkbox installs editable source in **Source Code**. Copies have independent browser profiles. Uninstall keeps saved profiles, modified source and unrelated files. Android uses package `com.dinostorygarden.tapping` and the same private signing identity for updates. Device saves survive an APK update; clearing app storage or uninstalling Android removes those saves.

## Build an update

Use Node.js 20+, NSIS, Java 17/21 and the Android SDK tools documented in `android/README.md`. Private signing files remain outside Git. Set `JAVA_HOME`, `ANDROID_HOME` and `DINO_SIGNING_PROPERTIES` when using a different build PC.

1. Change canonical source and increment `release-version.json`'s version and Android version code.
2. Run appropriate tests. `npm install --ignore-scripts` supplies pinned browser test tooling; use the installed Edge browser or supply its path through the test helper's environment setting.
3. Refresh narration text inventory with `node scripts/build-audio-manifest.cjs`. Commit all release source, tests and installer code. Keep generated files out of the commit.
4. Run `scripts/Build-Release.ps1 -AndroidSerial <running-emulator-or-test-device>`. It stages the recorded commit, generates offline Safari data, builds both artifacts, runs installer/native tests, verifies that results match artifact hashes, then makes the verified backup copies and release record. `-BuildOnly` allows separate final QA before publication using verify-release.cjs and record-release.cjs.
5. Commit `releases/<version>.json`, then create `source-v<version>` pointing to that record's **sourceCommit**, not the later metadata commit. Release recording refuses mismatched, changed or untested artifacts.

Do not publish an old APK alongside new Windows code. `-SkipAndroid` builds Windows only and deliberately skips automatic mixed-platform publication; use it only when the user has paused Android work, and record/verify the Windows-only release separately.

## Restore an older release

Read its record in `releases/`, create a detached Git worktree at `sourceCommit`, and use `scripts/prepare-release.cjs <commit>` to recreate its game payload. The asset hashes identify the exact art/audio. Rebuild with the recorded version's source and pinned toolchain, using the retained private Android key. Rebuilt EXEs may have different binary timestamps even when source and assets match.

The imported `source-v1.0.0` baseline preserves the previously shipped October 11 game/native code. Its old Android project expects game files in `app/src/main/assets/game/`; supply a generated game stage there when rebuilding that baseline. Its portable Windows game predates the setup installer. Earlier pre-Git iterations cannot be reconstructed from this repository.

## Toddler update 1.1.0

New touch contacts can launch leaves while other fingers remain on the screen. Single-flight timing and a short cooldown prevent duplicate shots. Pinch and double-tap zoom are disabled in the Android host and game viewport. Egg stages rotate 15% faster; speed settings and Gentle assistance still apply.

Wins choose a dancing T. rex, Triceratops, Stegosaurus or Brontosaurus without repeating the preceding species. The three existing T. rex costumes and five dances are included. `reward.species.*` local narration hooks are ready for later VoiceStudio recordings; no new voice recordings are included.
