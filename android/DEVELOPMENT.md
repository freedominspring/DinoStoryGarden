# Android developer handoff

This guide covers the Android host for the tapping game and Dino Picnic. Start in [README.md](README.md) for the toolchain and [TESTING.md](TESTING.md) for checks. Each platform uses the artwork and gameplay code in [game](../game/). Windows also has its own 3D safari and installer.

## Start from a clean checkout or source extraction

1. Open the folder containing `game/`, `android/`, `scripts/` and `release-version.json`. Keep them together. An Android Studio project opened from `android/` still needs its sibling files.
2. Install the [pinned prerequisites](BUILD.md) and set `JAVA_HOME` and `ANDROID_HOME`. For a private debug run, use `android/gradlew.bat -p android assembleDebug` from the repository root. The debug application ID ends in `.debug` and has separate data. A debug key cannot update an installed release.
3. If the repository is on a dedicated work volume, use project-local scratch and cache directories. Set `TEMP`, `TMP`, `ANDROID_USER_HOME` and `GRADLE_USER_HOME` in the build process before launching the wrapper. The release script sets its Gradle home to `work/android-tools/gradle-cache`. Keep the SDK and JDK outside the checkout.
4. For the signed Android build, supply private signing properties as described in the [source README](README.md). A local candidate can use `-SkipPublish`. A tagged production build uses the matching commit and staged `game/release-info.json`. Never include the private identity, developer-specific local paths, emulator profile or progress in an artifact.
5. For the first launch check, disable networking on a disposable emulator. Both modes must reach gameplay using only the APK. Upgrading an existing installation requires the same package and signer, a higher version code, and a normal data-preserving update.

## Runtime map

| Location | Responsibilities |
| --- | --- |
| [MainActivity](app/src/main/java/com/dinostorygarden/tapping/MainActivity.java) | Owns one WebView, cutout-safe sizing, asset routing, lifecycle and Back. |
| [GardenGamepads](app/src/main/java/com/dinostorygarden/tapping/GardenGamepads.java) | Tracks physical controller devices through Android InputManager, maps button and stick input to numeric snapshots, coalesces motion reports. |
| [controller.js](../game/controller.js) | Converts snapshots to Gamepad-like values, keeps an Xbox session’s overlay choice, applies stick calibration and adds settings to the grown-up panel. |
| [game.js](../game/game.js) | Owns the Garden save, game state, audio and the Android lifecycle callbacks. |
| [picnic.js](../game/picnic.js) | Owns the separate feeding game and its pause/reward screens. |
| [app/build.gradle](app/build.gradle) | Reads the shared version and synchronizes runtime assets into `work/android-build/generated-assets/game`. |
| [TouchInstrumentation](app/src/androidTest/java/com/dinostorygarden/tapping/TouchInstrumentation.java) | Runs Android gestures and upgrade checks in a separate test package. |

### Updating assets

Edit `game/` once. The Gradle Sync task includes root HTML, JS, CSS, the audio inventory, release metadata and `assets/**`. A newly added subdirectory alongside `assets/` needs an explicit inclusion pattern and a package-content test. Keep licensing notices and source credit files. A required-file guard catches missing scripts, styles and six current sprite atlases. Update it alongside renames, extraction tests and the release asset manifest. The 3D Windows files live outside this set.

The private WebView origin is `https://appassets.androidplatform.net/assets/game/index.html?android=1`. Keep the origin and the local storage key `dino-story-garden-v1` stable across upgrades. A changed origin can make a valid save appear missing. Android permissions, network navigation, file URLs, external content access and remote debugging stay disabled. Audio is unlocked by game actions. The engine allows controller-driven playback because events forwarded through JavaScript evaluation are outside the browser’s gesture detection. Never autoplay on launch.

## Controller contract

1. On initialization, returning to the foreground and after the asset page loads, Java calls `DinoController.sync([[deviceId, isXbox], ...])`. The listener also supplies updated snapshots after hotplug. A physical device needs a gamepad or joystick input source. For Xbox identification the adapter uses Microsoft vendor ID or an Xbox/XInput-style product name. Unbranded clones may work as ordinary controllers without automatic touch minimization. Device numbers are session-local. Java sends no device names, addresses or credentials.
2. `key(id,index,down)` forwards recognized keys and filters repeated presses. `move(id,values)` carries left X/Y, right X/Y, HAT X/Y and left/right trigger values. The right trigger can also arrive on GAS and the left on BRAKE. A pressed analog trigger and its matching button count as one control. Other key sources pass to the WebView unchanged.
3. Only the active game loop polls `DinoController.pads()` once per frame. Polling twice would consume latched taps twice. Hardware snapshots take precedence over a browser’s possibly stale gamepad list on Android. A normal desktop uses the browser API. Standard buttons include A/B at 0/1, triggers at 6/7, View/Menu at 8/9, and D-pad up/down/left/right at 12–15.
4. In Android gameplay, the first Xbox minimizes touch controls. Tap the visible toggle, press T, or press Xbox View to change visibility. A repeated snapshot, another controller or a same-session wake must preserve this choice. Once the last Xbox disconnects, controls return. A newly connected Xbox begins another session. The Garden canvas and menus remain interactive throughout. Picnic controls are managed by `setTouchVisible`. Its pause and end dialogs suppress the toggle.
5. On blur or backgrounding, `clear()` forgets held buttons and stick motion while leaving the player’s visibility preference intact. Runtime wake resynchronizes actual devices. InputManager callbacks stop on activity destruction. Native events never replace Android touchscreen dispatch. Keep that separation so an additional finger can feed or launch while another rests.
6. Call `calibrateAxis(raw)` once per analog axis. The default 19% dead zone suppresses drift. Remaining travel scales smoothly to full range at normal sensitivity. The grown-up choices are 10%, 19% or 32% for the dead zone and 0.75, 1.0 or 1.35 for sensitivity. These choices use the independent local storage key `dino-controller-v1`. Invalid values fall back to defaults.

## Diagnosing regressions

| Symptom | Start here |
| --- | --- |
| Blank screen after packaging | Compare actual APK entries under `assets/game/` with the release stage. Check script order, filenames and case. |
| Controller works in a browser only | Check InputManager snapshots and supported device sources. Test both HAT and key-style D-pad reports. |
| Show Touch Controls immediately disappears | Check for an unintended session reset in `sync` and ensure only the active game loop polls. |
| Finger appears stuck after pause | Confirm both native background and JS blur handlers clear held input and Picnic releases its current pointer. |
| Progress disappears after updating | Check application ID, signing certificate, WebView origin, save key and profile. Protect the existing installation and data while investigating. |
| Trigger or stick keeps moving on resume | Confirm `suspend()` cancels queued motion and `clear()` resets the JS pad model. |

## References

See Android’s [controller input guide](https://developer.android.com/games/sdk/game-controller/controller-input), [device listener API](https://developer.android.com/reference/android/hardware/input/InputManager.InputDeviceListener), and [WebView local content guide](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content).
