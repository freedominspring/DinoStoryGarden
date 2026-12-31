# Developer handoff · Dino Story Garden 1.2

This guide starts with a clean checkout. For the release-by-release record read [CHANGELOG.md](CHANGELOG.md). The source is usable without the original developer's computer. This repository does not contain an Android release key, profile, real save or a copy of an SDK.

## First ten minutes

1. Use an empty folder on a local drive, Git, Node 20 or newer, and Edge or Chrome. For a Git checkout run `npm ci --ignore-scripts` with the checked-in lock. Browser tests use Edge when available. You can point `EDGE_EXECUTABLE_PATH` at another Chromium-based browser. An installed browser avoids downloading one.
2. Double-click `game/index.html`. Launch Garden, tap a leaf, press Escape, return home, choose Dino Picnic, feed one friend and pause. Opening a browser directly uses its own local progress. Use a disposable browser profile for testing.
3. To include the 3D safari offline, run `node scripts/prepare-release.cjs HEAD` from a clean Git checkout and open `work/release-stage/game/index.html`. This exports the exact committed files. It also creates a local model table for browsers whose file URLs cannot fetch GLBs. Changes in your editor are invisible to this stage until committed. Staging renames the previous generated stage in work/ so that its evidence is preserved. Keep release history in Git and remove redundant staging copies only after verification.
4. For standalone sources from a ZIP or installer, use `node scripts/assemble-local.cjs` instead. This creates a separate local preview from the working files, with model bytes embedded. It does not manufacture a Git revision. Start a fresh repository for new development or fetch the published commit before an official release.
5. Run `node --test --test-concurrency=1 tests/core.test.cjs tests/controller.test.cjs tests/picnic.test.cjs tests/party.test.cjs`. See the test matrix below before changing timing or persistence.

## Where to make a change

| File | Owns | First regression check |
| --- | --- | --- |
| game/content.js | Six chapters, 36 levels, prompts, obstacles, words, three-page stories | Play a sixth level. Read to the last page. Reload with a story pending. |
| game/core.js | Deterministic rotating target, gap collision, hit and miss events, assistance, launch timing | Run core tests at normal and reduced speeds. |
| game/game.js | Garden state, home screen, storage, focus, renderer, reward and input dispatch | Tap with a second finger, pause, resume and reload. |
| game/index.html, style.css, excitement.css | Fixed-stage controls and responsive layout | Check 1280×720 and a short landscape viewport. Tab through settings. |
| game/celebration.js | Species selection, frame crops, movement, confetti and accessibility cue | First eight wins show eight species. No adjacent repeats. |
| game/picnic.js and picnic.css | Entire Dino Picnic scene, deterministic Round and waves, feeding rules, landscape, controls and dialogs | Complete all four rounds by holding, then by keyboard. |
| game/sound.js | Local Web Audio effects, voice cap and limiter, mute, volume and teardown | Mute before the next reward and check that earlier sounds stop too. |
| game/controller.js | Browser and Android pad snapshots, dead zone, stick gain, touch controls | Connect, show touch, pause, resume and disconnect. |
| game/safari/ | Independent 3D Windows entry point, two cameras, cart, path, models and input | Enter solo and duo. Verify distinct controls, meals, pause and exit. |
| android/ | Android shell, secure local asset route, input events, lifecycle and release signing | [Android developer guide](android/DEVELOPMENT.md) |
| installer/ | Windows setup UI, installation transactions, shortcuts, profiles, repair and rollback | [Windows installer guide](installer/README.md) |
| scripts/ | Committed-source stage, narration manifest, packaging and release evidence | Compare extracted files against the tag and generated inventories. |

## Scene and input contracts

The Garden view is 1280 by 720 logical pixels. The outer element scales to fit the viewport, preserving a centered landscape playfield. Canvas resolution is capped at device pixel ratio 2. Read the target's bounding rectangle when mapping pointer coordinates. Keep screen pixels and game units separate. The desktop Safari starts from its own HTML page and is not part of the Android asset set.

The main loop owns Garden, story and reward state. The home button for Picnic cancels the Garden frame, hides home and passes the audio instance, a motion setting, three decoded sprite sheets and a return callback to `DinoPicnic.start`. Picnic then owns input polling and animation. On exit it cancels its frame, releases captures and listeners, removes its section, and lets the return callback restart Garden. Keep one active frame loop. The controller code waits for neutral on transitions to prevent a held button from dismissing the next screen.

* Garden reads pointer-down on the canvas and launch control. A resting contact does not suppress new contacts. Cooldown and one shot in flight still apply. Keyboard Space and Enter launch. A and right trigger work through the standard gamepad mapping. D-pad or stick traverses menus, B goes back, Menu pauses. Left and right change a selected option.
* Picnic accepts a tap on any friend, a drag or hold, and a dedicated Feed control. Arrow keys or A/D steer. Space or Enter tosses the current fruit. The alternate keyboard scheme also maps F. P pauses, Escape handles Back. A or right trigger feeds, the stick or D-pad steers, and B or Menu pauses. The controller and keyboard can operate the reward dialog.
* Android routes trusted local WebView assets only. Its native device listener sends numeric snapshots and handles devices that the Web Gamepad API omits. On detection of an Xbox device the gameplay controls minimize, with a manual Show/Hide control. View or T toggles as well. Disconnect restores touch. Keep the setting reachable after focus and orientation changes. There is no speech capture, microphone, ad SDK or game server.

## Tuning the games

### Garden

A projectile travels from the bottom to a contact angle of π/2 in canvas coordinates. Angles are radians, measured clockwise on screen. Test against the projected arrival angle and circular distance. The physics step is at most 1/120 second. Normal shots have a 0.18 second cooldown. Gentle assistance halves rotation speed for four seconds following a miss. Classic can restart that round. A winning shot emits a hit followed by exactly one win. Progress and pending-story state are saved before the reward animation finishes. Do not advance a story until its final page is read.

For a new level, give it a stable numeric ID, chapter and zero-based index, target type, word, phrase, goal, speed, hit count and free arcs wide enough for the whole goal. The current six-by-six layout is an explicit constraint in content, chapter labels, shelf, save validation, final-story handling and tests. If expanding the count, search for 36, 6, 12 and pendingStory and plan a migration before shipping.

### Dino Picnic

The four waves use apples, oranges, pears and blueberries. Each has two rows. There are 6, 8, 10 and 12 diners, for 36 meals in a run. The rows reflect at the sides and step down 21 logical pixels, capped at 84. A child who stops tapping keeps all the meals already delivered. This is pretend play. Fruit choices model colors, counting and requesting food, not prehistoric diets.

The `Round` class keeps logic independent of DOM and rendering. The targeting helper downweights vertical distance on low taps. A launch reserves one hungry friend, and a meal counts only when it arrives. Overlapping touches cannot double-count a reserved friend. A hold repeats every 0.52 seconds. The renderer caps frame delta at 50 ms and draws a cached, seeded landscape per wave. The final bite starts a short delay, then the dancer and parent prompt. No independent Picnic save is written. A new visit starts with apples.

To add a wave, edit WAVES, update the fruit artwork and icon renderer, check cell spacing and the largest descent, adjust the completion text and tests, and regenerate narration. To change challenge, first vary row speed or stride. Keep the finite end, generous direct targeting and pause control. Use `DinoPicnic.snapshot()` to observe live state without altering it.

### New friends and new sounds

1. Keep a single attributed atlas under `game/assets`. Check transparency and padding at full resolution. Record exact dimensions, generation or purchase terms, file hash and any edits. Existing AI prompts are in [art notes](game/ART_NOTES.md) and [the new artwork record](game/assets/picnic-art.provenance.json).
2. Register a stable species ID, display label, spoken cue and audio ID in `celebration.js`. The first four species use the older pose sheets. The four new friends use cells 0–3 of the transparent two-by-two sheet. Each shuffled bag visits all available species. At a bag boundary the previous dancer is excluded from the first draw.
3. Add the measured frame in Picnic FRAMES. Also adjust the eight-species selection, dancer choices, sound index mapping, sheet loading, Android stage guards and coverage assertions. Do not infer a species from its localized name.
4. The procedural sound methods use seconds, hertz and normalized amplitude. Schedule relative to AudioContext.currentTime after a user action. Use `cue` to rate-limit effects and the existing tracking helper for cancellation. The master limiter and 40-voice ceiling protect against bursts. Toss is air and a rising pop, munch is two short filtered crunches, dino is a species-dependent chirrup, and parade is a series of short sparkling pops. Reuse the same audio instance and mute state. Do not create an audio context per launch.
5. Run `node scripts/build-audio-manifest.cjs`. Review the inventory diff. The spoken hooks cover phrases, story pages and species cues. Other strings are inventoried for later work. No voice recordings are bundled. Future reviewed local clips go in a packaged assets directory and map through `game/audio-map.js`. Test interruptions, mute, pause, language and missing files. Never put provider credentials in the game.

## Saves and upgrades

Garden stores version 1 JSON at `dino-story-garden-v1`. Fields include current level, completed IDs, optional pending story index, settings, and optional unfinished round with ID, hit angles, rotation and misses. A validated previous snapshot is stored under the same key plus `-previous`. Invalid primary data falls back to that snapshot. Without a valid copy a warning appears and temporary play leaves the original data alone. The confirmed reset clears progress. Controller calibration, effect volume and the keyboard preset use separate keys.

On Windows, work from the profile path in the selected instance's installation.json. Back up its full profile while its browser is closed. Keep the original directory, identity and launch path for an upgrade. A separate installation intentionally has its own progress. On Android, WebView storage belongs to the app and the appassets.androidplatform.net origin. A normal same-package, same-signer update retains data. Never clear storage or uninstall to resolve a signature mismatch. There is no cross-device save transfer or cloud recovery. Returning to old behavior on a real device requires a compatible update with a higher version code.

## Build and release

| Component | Tooling |
| --- | --- |
| Shared game | Classic JavaScript, Canvas, CSS, Web Audio, browser local storage. No runtime npm install. |
| Browser QA | Node 20+, Playwright 1.62.1, Chromium-based browser. |
| Windows | Windows PowerShell 5.1, NSIS 3 with Unicode support, Git, tar, 7-Zip. Desktop needs Windows Script Host and Edge or Chrome. |
| Android | JDK 21, Gradle wrapper 8.13, Android Gradle Plugin 8.13.2, platform 35, build-tools 35.0.0, AndroidX WebKit 1.12.1, minimum API 26. |

For a source release, review `git status --short`, increment both versions and the Android integer in release-version.json and package.json as applicable, regenerate narration, run tests, then commit. In a Windows PowerShell session set JAVA_HOME, ANDROID_HOME and DINO_SIGNING_PROPERTIES outside the repository. The latter points at a protected properties file described in the Android guide. A developer without the publisher's key can build a debug application under its separate identity. A developer key cannot update the publisher's APK.

```powershell
node scripts/build-audio-manifest.cjs
node --test --test-concurrency=1 tests/core.test.cjs tests/controller.test.cjs tests/picnic.test.cjs tests/party.test.cjs
node tests/picnic-browser.cjs
node tests/toddler-input.cjs
node tests/game-integration.cjs
node tests/reward-regression.cjs
git status --short
# From a clean, committed source revision
.\scripts\Build-Release.ps1 -BuildOnly
```

The Windows installer embeds a staged source tree and OS launchers. The APK receives a generated game directory containing only the two shared modes. The packaging script reads the actual installer and APK with 7-Zip, compares embedded source and game bytes, and re-extracts both ZIPs. The Windows ZIP includes setup, Android APK, instructions, MIT license and inner manifests. The separate source ZIP includes shared source once, Android and installer sources, and a per-file manifest. No private keys belong in any ZIP.

Use only isolated destinations for installer QA and a disposable seeded emulator for Android instrumentation. The native runner refuses physical device serials. Never automate instrumentation on a personal phone. The release scripts distinguish build-only packaging, automated result checks and release acceptance. For the exact tests and paths see the platform guides. Record observed test outcomes in the release notes. A successful compilation alone proves neither hardware behavior nor successful setup.

## Before a release

- Check the clean source commit, release tag, asset list, dependency versions, notices, all inner file digests, ZIP extraction, application ID, signing fingerprint, minimum API and version code. Compare the installed build against the tested bytes.
- Test a clean install, source-only export, source checked and unchecked, independent copy, conflict, rollback, upgrade, preservation of unknown files, both uninstall orders, actual shortcuts and first launch offline. Explicitly exercise the visible choices. Keep synthetic profile and edited-source sentinels for comparison.
- Test tap and hold, resting contacts, zoom lock, all rewards, story recovery, Safari duo, suspend/resume, volume, controller connected at launch, hotplug, manual re-show, reconnect and keyboard. Record real hardware separately from simulated input. Inspect a small landscape viewport and long labels. Check thermal stability and sound levels on a real device under adult supervision.
- Record unresolved tests precisely. `scripts/verify-release.cjs` checks the two automated receipts. The backup writer additionally expects a local reviewed acceptance file under the release stage, keyed to the exact commit and hashes. Keep it and raw QA logs private. Publish reviewed artifacts only. Read back every download and compare SHA-256.
- Use `git revert` for corrections and give the fix a new version. Keep published tags immutable. Preserve the old installation, save profiles and signing continuity. Never commit private evidence, raw conversations or station-specific backups.

## Safari controller calibration

The Safari menu cycles stick speed through 75%, 100% and 135% and radial dead zone through 10%, 15% and 32%. Both sticks and both players use the chosen values. The original defaults of 100% and 15% preserve existing profiles. Keep changes inside the Safari save and leave the Garden and Picnic profiles independent. Test by moving each stick slowly away from center, then sweeping to full travel. Change settings, reload the menu, connect two pads, pull a pad during a route, resume and confirm the remaining player keeps the original side. Mouse and touch use screen coordinates. Keyboard movement retains its original speed.

## Historical source map

The two historical tags use sanitized publication revisions. Original private source commits are listed below so that provenance fields inside older artifacts can be interpreted. They are identifiers, not extra branches to fetch. Code, assets, tests and installer logic retain their original bytes apart from line-ending conversion. Sanitization removed local paths and internal instructions, and replaced a machine-specific backup setting with an environment variable.

| Original commit | Publication commit | Purpose |
| --- | --- | --- |
| c3d5d5a | 7bafada | 1.0.0 portable Windows and Android source |
| 0cbec4d | 905de5b | Toddler controls and Windows installer |
| 4bc7c91 | 3441c3c | 1.1.0 release source |
| e4c5d9d | e9c4c45 | Historical verification record |

The first baseline was imported after it shipped. Earlier pre-Git editing sessions are unavailable. Release records from that era document the original binaries. Look at the corresponding release download manifest for the public rebuild hash. Only 1.1 Windows setup needs a privacy rebuild. Historical APKs preserve their original signing certificate.
