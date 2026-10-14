# Android validation — 11 October 2026

The final signed APK was installed and exercised on a headless Android 15 / API 35 x86_64 emulator, 1600 × 720 landscape, Android System WebView 124.0.6367.219. Airplane mode was enabled and Wi-Fi disabled during game testing.

Verified:

- Release build and Android lint succeed: 0 errors. Nine advisory lint warnings concern pinned dependency/SDK versions, compatibility attributes, orientation and launcher-icon resources.
- `apksigner verify --verbose --print-certs` verifies the RSA 3072-bit release signature using APK Signature Scheme v2. `zipalign -c` passes.
- The compiled manifest requests no permissions, including no Internet, microphone or storage permission. The package is `com.dinostorygarden.tapping`, version 1.0.0 (1), minimum API 26, target API 35.
- All 14 executable/art/narration game files match the tested tapping source byte for byte. The APK contains compiled DEX/resources, four sprite PNGs, and dependency license files. Safari assets are absent.
- Offline launch displays the complete home screen and landscape game. Real Android input taps launch leaves and advance the score from 1/10 to 4/10 with a three-hit streak.
- Android Back pauses the game. Two paused screenshots have zero changed pixels in the orb region. Back resumes animation; the same region changes by 56,911 pixels across successive screenshots.
- Android Home followed by returning opens the game's pause panel. Continue resumes animation; successive orb captures change by 56,907 pixels.
- The 4/10 partial score survives force-stop and relaunch. A prior partial score also survived installing an updated APK with the same signing identity.
- The tall display-cutout overlay reports an 84-pixel left safe inset. UIAutomator confirms the actual WebView begins at x=84; the HTML canvas and controls stay inside that viewport.
- The final native regression log has no uncaught JavaScript exceptions or application crashes.
- The source archive passes ZIP integrity checks and excludes generated builds/caches, machine-specific SDK paths, signing passwords and private keys. It includes the Gradle wrapper and complete packaged tapping source.

The native test found and fixed a queued animation-timestamp edge case: a resume timestamp could exceed the next frame timestamp, causing a negative time step. The game now clamps frame time at zero and explicitly clears its lifecycle pause when the player continues. Real Back and Home/resume sequences were rerun after the correction.

During this update, the web game passed 24 baseline game checks, 16 core checks, 42 party/celebration checks, and phone layout checks across all 36 levels. After the final timing correction, all 18 Android/gameplay checks were rerun successfully, followed by the native checks above. See the original web game's TESTING.md for scripts and scope.

Limits: no physical phone or its speakers were tested; the emulator audio device was intentionally disabled. ElevenLabs narration has not been generated. The emulator's first boot produced a Pixel Launcher ANR unrelated to this app; resetting that test launcher cleared it. WebView emitted seed/cache initialization diagnostics, but the final game regression had no uncaught exceptions. This does not establish performance on every Android model or WebView version.

Evidence in the original workspace: `work/android-build/final-build.log`, `final-lint.txt`, `signature-verification.txt`, `apk-permissions.txt`, `window-dump.txt`, and `native-final/results.json`, screenshots and runtime log. Clean device screenshots are delivered beside the APK.
