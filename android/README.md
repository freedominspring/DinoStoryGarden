# Dino Story Garden — Android source

A small native Java shell for the offline dinosaur tapping game. Canonical game code and media live once in `../game/`; Gradle stages the tapping files under `../work/android-build/generated-assets/`. Safari mode is excluded. Package ID: `com.dinostorygarden.tapping`. Minimum Android version: Android 8.0 (API 26). Compile/target API: 35. App version: 1.1.0 / version code 2.

## Build

Pinned build dependencies:

- JDK 17 or 21 (the supplied APK was built using a portable Eclipse Temurin JDK 21).
- Gradle 8.13, downloaded by the included Gradle wrapper.
- Android Gradle Plugin 8.13.2.
- Android SDK Platform 35 and Build Tools 35.0.0.
- AndroidX WebKit 1.12.1, for `WebViewAssetLoader`.

Install the SDK components using Android Studio's SDK Manager or Google's command-line tools. Accept the SDK license terms when prompted. The first Gradle build downloads its pinned dependencies; the installed game itself uses no network connection.

For a development build, set `JAVA_HOME` and `ANDROID_HOME`, then run `gradlew.bat assembleDebug` on Windows or `./gradlew assembleDebug` on macOS/Linux. The debug application has a `.debug` package suffix, so it can coexist with the signed release app.

For a signed release, use your existing release key or create an RSA key with Java's `keytool`. Keep the key and its passwords private and backed up. Create a separate `signing.properties` file outside this source directory:

```properties
storeFile=C:/private-keys/dino-story-garden-release.jks
storePassword=YOUR_PRIVATE_STORE_PASSWORD
keyAlias=dino-story-garden
keyPassword=YOUR_PRIVATE_KEY_PASSWORD
```

Then run:

```powershell
.\build-release.ps1 -AndroidSdk 'C:\Android\Sdk' -Jdk 'C:\Java\jdk-21' -SigningProperties 'C:\private-keys\signing.properties' -SkipPublish
```

The script finds the existing portable tools and private signing properties under `../work/`. Use `./build-release.ps1 -SkipPublish -BuildTests` for a candidate plus its separate test APK. Publishing requires `-GameDir` pointing to the committed release stage and `-SourceCommit` matching that stage's `release-info.json.sourceCommit`; the root release script supplies them. A release build runs lint, verifies signature/alignment, and refreshes the stable deliverable `../outputs/DinoStoryGarden-Android.apk`, using the filename in `release-version.json`. All generated assets, project caches and Gradle build outputs stay under `../work/`.

On other platforms, set `ANDROID_HOME`, `JAVA_HOME`, and `DINO_SIGNING_PROPERTIES`, then run `./gradlew assembleRelease lintRelease`. The internal APK is `../work/android-build/project/app/outputs/apk/release/app-release.apk`.

The private key used for the delivered APK is retained in the original build workspace under `work/android-signing/` and excluded from Git and packages. Use that same key and increase `versionCode` to install an update over the delivered app. A newly generated key produces a separate signing identity and cannot update the existing installation.

## Native behavior

- Full-screen landscape WebView with touch and local storage.
- Native zoom support is disabled without intercepting touch events, so each new finger can reach the game while other fingers rest on the screen. Game CSS and viewport settings also prevent page zoom and scrolling.
- Camera-cutout safe margins resize the actual WebView, including Android 15 edge-to-edge behavior.
- All HTML, sprites, JavaScript, styles, and sound assets are packaged in the APK.
- Local files are served through `https://appassets.androidplatform.net/assets/game/` inside WebView. No server is running.
- No Internet, microphone, camera, storage, account, advertising, or analytics permissions.
- External navigation and unhandled network requests are blocked.
- Backgrounding invokes `DINO_ANDROID.pause()`, saves game state, stops sounds, and suspends the WebView timers. Returning invokes `wake()`; the game remains paused until the player continues.
- Android Back invokes `DINO_ANDROID.back()` to handle game menus and pausing.
- The launcher icon is extracted from the game's existing AI-generated dinosaur atlas.

The compiled APK requests no permissions. There are no ads, analytics, account sign-in, or network-dependent runtime libraries. Dependency licenses and upstream notices are included under `app/src/main/assets/licenses/` and therefore also inside the installed APK.

## Updating game assets

Edit the canonical files in `../game/`. The `stageGameAssets` Gradle task automatically refreshes generated assets and excludes Safari. Do not copy game PNGs into this source tree. The entry URL includes `?android=1` to enable the game's Android layout. Native integration uses `window.DINO_ANDROID.pause()`, `wake()`, and `back()`.

Source history and asset hashes are kept in Git/release records. Generated APKs, caches, signing keys and exported packages are excluded. The release workflow refreshes only the latest APK and verifies any backup by SHA-256.

## Native gesture test

`app/src/androidTest/.../TouchInstrumentation.java` compiles into a separate test APK, never the shipped app. It injects genuine multi-pointer Android events, checks pinch/double-tap viewport scale, resting fingers, secondary-finger launches, Back/Home resume, and saved progress during an upgrade. See TESTING.md for results and commands. The shipped WebView keeps debugging disabled.

## Official references

- [Android local WebView content and WebViewAssetLoader](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content)
- [Build Android apps from the command line](https://developer.android.com/build/building-cmdline)
- [Android app signing](https://developer.android.com/studio/publish/app-signing)
- [Android Gradle Plugin releases and compatibility](https://developer.android.com/build/releases/gradle-plugin)
- [AndroidX WebKit releases](https://developer.android.com/jetpack/androidx/releases/webkit)
