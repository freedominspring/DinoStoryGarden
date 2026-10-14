# Android build record

This directory contains the native source. The portable deliverables are named `DinoStoryGarden-Android.apk` and `DinoStoryGarden-Android-Source.zip`.

Pinned toolchain: Eclipse Temurin JDK 21, Gradle 8.13, Android Gradle Plugin 8.13.2, SDK platform 35, Build Tools 35.0.0, AndroidX WebKit 1.12.1. The supplied `gradlew` wrapper verifies the official Gradle distribution SHA-256. Source README and `build-release.ps1` explain rebuilding with a local SDK and private signing properties.

Only the tapping game's local HTML, CSS, JavaScript, narration manifest and four PNG atlases are packaged. ElevenLabs recordings remain a later addition. No Safari assets are included.

The release uses an RSA 3072-bit application signing key with APK Signature Scheme v2. Its private key and password properties remain under `work/android-signing/` in the original workspace, outside the source ZIP. Retain those private files securely for future updates; increase `versionCode` for a new release.

The build's first dependency download needs Internet access. The installed app is offline, has no ads, and its compiled manifest requests no Android permissions.

Official references:

- https://developer.android.com/develop/ui/views/layout/webapps/load-local-content
- https://developer.android.com/build/building-cmdline
- https://developer.android.com/studio/publish/app-signing
- https://developer.android.com/about/versions/15/behavior-changes-15#edge-to-edge

See `TESTING.md` for the actual validation record and device-test limits.
