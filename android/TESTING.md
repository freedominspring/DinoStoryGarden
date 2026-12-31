# Android validation

## Version 1.2.0, code 3

Run `node --test tests/controller.test.cjs` from the repository root. Six isolated simulation tests cover launch with Xbox present, hotplug, repeated snapshots, View and keyboard toggles, closing menus, reconnect, focus and wake, analog axes, latched taps, no-API fallback and calibration. They use a small test DOM. They cannot establish physical device behavior.

Use a dedicated disposable Android emulator with a previously installed signed app and synthetic partial progress. Build the test package with `android/build-release.ps1 -SkipPublish -BuildTests` or the tagged source build. Supply the actual emulator serial and a new results folder to `android/test-native.ps1`. The runner checks the emulator serial and QEMU flag before installing anything. It intentionally changes the simulated player's progress. Never point this suite at a personal device or a profile containing real progress.

The instrumented run records the prior save and checks it immediately after a normal update. It then tests six loaded sprites, multiple finger contacts, no zoom, pause/resume, simulated Xbox snapshots, toggle taps, T, disconnect and re-entry, Picnic launch, Back and return to Garden. It compares the Garden save before and after Picnic. Keep `results.json`, build output hashes, package/version evidence and emulator identity with the release evidence. A failing or missing report must not be counted as a pass.

### Physical-device acceptance worksheet

Record device, Android version, WebView version, connection type, build hash and the observed result for each check below. Use only an authorized test device. The final deployment phone receives installation readback only.

- Launch with an Xbox already connected. Verify that gameplay shows **Show Touch Controls** and menus remain reachable. Test A, B, View, Menu, stick, trigger and D-pad across both modes.
- Connect during a round. Restore controls by touch, hide via View, and restore via T. Check that held buttons and repeated detection never toggle more than once. Move the cart and feed with the stick and trigger.
- Pause and resume with controls shown. Confirm that the manual choice survives. Disconnect in the background and verify that controls return on wake. Reconnect for a fresh session.
- Adjust sensitivity and dead zone in Grown-ups. Verify focus, scrolling and persistence using controller, keyboard and mouse. Compare a slow stick sweep against the configured dead zone.
- Exercise multiple fingers, pinch prevention, Back, Home and save/load. Test sound with a controller as the very first input and verify that muting stops every new effect.
- Verify that leaving Picnic preserves the saved Garden round, settings and achievements.

This section is a test plan. Current execution and any outstanding hardware limitations belong in the matching release record.

## Historical results for version 1.1.0, code 2

Tested on 14 October 2026 with a headless Android 15 / API 35 x86_64 emulator, 1600 × 720 landscape, WebView 124.0.6367.219. Airplane mode was enabled and Wi-Fi disabled. The real v1.0.0/code1 app and its saved four-hit round were retained before the upgrade.

Thirteen native checks passed using a separately signed instrumentation APK against the non-debuggable release:

- Native WebView zoom support and built-in zoom controls are both disabled.
- Updating code1 to code2 preserves the complete saved round, current level, completed levels and settings exactly.
- A resting finger does not repeat launches. A second finger launches while the first rests, and a third finger launches while the other two rest.
- Real multi-pointer pinch movement leaves visualViewport.scale at 1, viewport width at 867 CSS pixels, and scroll offsets at zero. Moving held fingers does not create additional shots.
- Double tapping does not zoom.
- Back freezes rotation and resumes it correctly. Android Home followed by Continue also resumes rotation.
- No uncaught JavaScript exceptions occur during these sequences.

The native test also observed all five sprite PNGs loaded and level 1 speed 1.035. The candidate build passes lint with zero errors and nine advisory warnings. The release signature uses the retained RSA 3072-bit identity, allowing installation over v1.0.0.

Historical reproduction commands from the repository root follow.

```powershell
./android/build-release.ps1 -SkipPublish -BuildTests
./android/test-native.ps1 -Serial emulator-5556 -ResultsDirectory work/android-build/native-results
```

Use the actual serial reported by adb for a disposable emulator. The target emulator must already have a previous app installation so the test can capture and compare its save. The test helper is never included in the delivered game. It injects Android MotionEvents rather than dispatching synthetic browser PointerEvents, and it checks viewport metrics through the running WebView. The script fails on test failures, changed saves, version mismatches or uncaught runtime exceptions.

The publication build is made from the committed release stage via -GameDir/-SourceCommit; its sourceCommit must match game/release-info.json. Evidence is retained under work/android-release-1.1.0, including native-candidate/results.json and the final staged-build/native result when produced. Release records contain the source commit and artifact/asset hashes. Earlier validation is preserved by Git, including source-v1.0.0.

Limits: a physical phone and speakers were not tested; emulator audio output was disabled. VoiceStudio reward narration remains a later addition. WebView may emit seed/cache initialization diagnostics, separate from game JavaScript errors. Performance on every device or WebView version is not established.
