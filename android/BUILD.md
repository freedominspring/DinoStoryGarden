# Android build record

This directory contains the native source for version 1.2.0 / code 3. The stable Android deliverable is `../outputs/DinoStoryGarden-Android.apk`, as declared in root `release-version.json`. Source and assets are kept once in Git, with release records linking versions, source commits and SHA-256 hashes; exported packages are not used as history backups.

Pinned toolchain: Eclipse Temurin JDK 21, Gradle 8.13, Android Gradle Plugin 8.13.2, SDK platform 35, Build Tools 35.0.0, AndroidX WebKit 1.12.1. The supplied `gradlew` wrapper verifies the official Gradle distribution SHA-256. Source README and `build-release.ps1` explain rebuilding with a local SDK and private signing properties.

Story Garden and Dino Picnic share local HTML, CSS, JavaScript, a narration manifest and six sprite atlases staged from canonical `../game/` through a generated directory in `../work/`. The Windows safari stays outside the APK. VoiceStudio narration remains deferred.

Retain the RSA 3072-bit application signing key used for version 1.1.0 and verify APK Signature Scheme v2 plus the certificate fingerprint on every candidate. Its private key and password properties remain under `work/android-signing/` in the original workspace, excluded from Git and packages. Retain those private files securely for future updates; increase `androidVersionCode` in the root `release-version.json` for a new release.

The build's first dependency download needs Internet access. The installed app is offline, has no ads, and its compiled manifest requests no Android permissions.

Official references:

- https://developer.android.com/develop/ui/views/layout/webapps/load-local-content
- https://developer.android.com/build/building-cmdline
- https://developer.android.com/studio/publish/app-signing
- https://developer.android.com/about/versions/15/behavior-changes-15#edge-to-edge

See [TESTING.md](TESTING.md) for the current test plan and historical results and [DEVELOPMENT.md](DEVELOPMENT.md) for the developer handoff.
