# Build verification

## October 14, 2026 — toddler touch and release 1.1.0

100 browser checks passed: 24 baseline, 18 excitement, 42 reward/36-win regressions and 16 toddler-input checks. Real multi-touch CDP sequences held the first finger down while later second/third contacts launched on the canvas and Tap button. Pinch gestures left viewport scale, client width and game bounds unchanged; releases did not produce duplicate launches. All four reward species appeared. Only egg stages gained 15% speed; 10/12-hit goals and Gentle defaults remain intact. No console or page errors. Core mechanics also passed all 16 checks.

The new reward atlas and renderer passed 21 additional checks covering all species/poses, reduced motion, completion and varied selection. A seeded 1,200-choice run had no immediate species repeats.

Android candidate verification passed 13 instrumented checks on Android 15, including real multiple pointer contacts, zoom fixed at 1x, double tap, pause/resume and preservation of the full earlier save/settings. Windows setup candidate verification passed 23 real-EXE lifecycle checks for upgrade, independent copies, source enabled/disabled, source-tree/save/unrelated-file retention and rejection of tampered ownership records. Visible inspection confirmed options, checkbox and refusal to proceed without a choice; full UI selection automation was stopped via Escape and was not resumed.

Release artifacts are rebuilt from the final source commit; their final verification is recorded with the release. No physical phone or toddler playtesting was performed.

## October 11, 2026 — excitement and phone controls

**18 new browser checks passed**, with no browser errors. Real mouse/touch actions verified immediate pointer-press launching without a release duplicate, three-hit streak rewards, streak reset with retained Gentle-mode hits, final-two/one-leaf cues, the final-hit T. rex party, native background pause and supervised resume, persistent stamps, the 36-slot scrapbook, replay without duplicate stamps, Android Back behavior, and muting every new sound cue. A targeted resume regression injected an older queued animation-frame timestamp and delayed native wake; the game kept animating without a negative-time exception.

The existing **24 browser integration checks passed again** against this build. Exact 10/12-hit completion, touch/mouse/keyboard input, collisions, storybook flow through the final stage, saved progress, and settings remain intact. The **16 core mechanics checks** also passed. Additional phone layout and Android APK verification are recorded with the Android deliverable.

The **42 celebration regression checks passed again**, including an actual final projectile and complete T. rex dance in each of the 36 levels, no immediate repeat of the same costume/dance pair, pause/resume during a party, and reduced motion with mute. No page or console errors were reported.

Phone QA used true mobile/touch browser emulation at 800 × 360: 11 screens and all 36 word/phrase/goal layouts were checked. Ten real touch-down launches completed an adventure through streak rewards, T. rex celebration, the win stamp, and next-level navigation. Primary phone controls are 48–52 CSS pixels tall in this viewport. No panel overflow, word/orb overlap, goal/streak overlap, or browser errors were observed. These browser checks do not claim testing on a physical phone.

## October 8, 2026 — Cretaceous Run second mode

The new offline 3D safari passed 17 gameplay/asset browser checks, 15 browser checks with two simulated Xbox controllers, 10 isolated input checks, and three entry/cleanup/layout checks. Controller-only audio startup was also verified using the dedicated launcher's autoplay setting. All three downloaded dinosaur models and eight downloaded audio assets load locally. No browser errors were reported.

See [safari/TESTING.md](safari/TESTING.md) for coverage and limits. Physical Xbox hardware remains untested; controller simulation exercises the software bindings and complete menu flow.

## October 8, 2026 — faster targets and T. rex parties

**66 browser checks passed:** all 24 existing integration checks plus 42 targeted speed and celebration checks. No page or console errors were reported.

- Verified new default rotation from 0.9 radians/second in level 1 to 1.58 in level 36.
- Triggered an actual keyboard final projectile in every one of the 36 levels. Each victory displayed the T. rex popup, finished its dance, hid the overlay, and opened the normal win panel.
- Verified valid costume/dance choices and no immediate repeat of the exact combination.
- Verified pause/resume freezes and continues the dance, and reduced motion with muted sound still completes the celebration.
- Reviewed a rendered gameplay screenshot and confirmed successive rendered animation frames differ.
- The isolated celebration renderer also passed syntax and smoke checks for lifecycle, 100 nonrepeating selections, all five dances, atlas cropping, missing-image fallback, and reduced motion.

Verified on Windows using Microsoft Edge through Playwright, opening the game directly from its local file. No development server was used.

## Automated checks

**16 core mechanics tests passed.** Coverage includes angle normalization, blocked sector boundaries, attached-leaf exclusion, projectile travel, arrival-time rotation, frame independence, input cooldown, Gentle and Classic collision behavior, temporary assistance, exact win events, and invalid time inputs.

**24 browser integration checks passed, with no page or console errors.** Coverage includes:

- All three local PNG assets decode; all 36 levels and six chapters load.
- Mouse clicks, touchscreen taps, and Space launch one projectile; held-key repeats do not autofire.
- Both coral bumpers and attached leaves block shots; Gentle mode retains successful hits.
- Pause freezes the target; resume restarts it.
- Reload restores the current target and attached leaves.
- Actual keyboard shots complete representative 10-hit and 12-hit stages, including the final stage.
- Ordinary level completion, chapter storybooks, previous/next pages, the next chapter, and the final goodbye work.
- Home Play and story Next respond correctly to Space.
- Winning then reloading resumes the next level or the pending story.
- Reading a pending story through the library clears its pending status.
- A completed garden preserves partial progress during a replay; finishing the last story allows a fresh replay.
- Sound, motion, and speed settings persist.

## Visual checks

Reviewed rendered screenshots of the home screen, gameplay, successful-hit feedback, stories, and settings with reset confirmation. Checked every level for horizontal text overflow. Reviewed layouts at 1280×720, 1440×900, and 1024×768. Adjusted the dinosaur placement so longer word cards leave its face visible.

This verifies the implementation in the tested browser. Child playtesting and educational outcome evaluation have not been performed. The full-screen launch experience can also depend on the browser's existing windows and settings; F11 remains available.
