# Cretaceous Run verification

Verified on October 8, 2026, on Windows with Microsoft Edge through Playwright, loading the game directly from its local file. WebGL rendered through the test browser's software graphics backend. No development server or runtime asset CDN was used.

## Gameplay and assets

**17 browser integration checks passed, with no console or page errors.**

- All three actual GLB dinosaur models load, animate, and render; no fallback models were used.
- Two-player mode creates two separate camera viewports. Solo uses the full screen.
- Actual Space and N input launches food for the correct player and scores independently.
- Matching snacks give the intended belly-fill bonus; other snacks still help. Satisfied dinosaurs stop the chase and enter the species journal.
- Pause freezes route movement, dinosaur animation, and audio; resume continues them.
- Players can keep feeding during the final time-gate countdown.
- Successful results, saved scores, retry, next route, camp, and route-preserving restart work.
- Empty ride meters, including exactly zero, open the friendly pit-stop result.
- All three routes reach their own completion condition. Long route durations were accelerated for these checks.
- All eight included downloaded Ogg files decode. The music, forest, and vehicle loops advance during play.

## Controller input

**15 browser integration checks passed using two simulated standard-mapped Xbox controllers**, with no page errors or console warnings. These exercise the real game's input polling and menu handlers.

- A starts two-player play without carrying the menu press into an accidental shot.
- Independent right-stick aiming, LT precision, held RT firing, and LB/RB food selection work for both players.
- Start and B pause/resume, and player two can resume the shared game.
- D-pad navigation and A confirmation work for camp, pause, restart, and results menus.
- Disconnect pauses the ride, preserves the other player's assignment, and allows a replacement controller to resume.
- Controller navigation can return to the original garden game.

**10 isolated input checks passed**, covering dead zones, stick precedence, frame-rate independence, pointer coordinates, stable controller assignment, held-button fencing at menu transitions, blur handling, vibration failure handling, and cleanup.

A separate controller-only audio check used the dedicated launcher's `--autoplay-policy=no-user-gesture-required` flag. A simulated controller started the safari while browser user activation remained false. All three audio loops advanced with sound enabled and no media errors. This cold headless run took about one to two seconds before playback time advanced; the original 500 ms timing assertion was too short.

Physical Xbox controllers, wireless adapters, actual vibration, and speaker output have **not** been tested. Automated input simulation verifies the software bindings and flow, not hardware-specific behavior.

## Entry, cleanup, and appearance

Three additional browser checks passed:

- The original game's new mode button opens the safari menu.
- Five start/camp cycles, each spawning nine dinosaurs, retained the same renderer allocation counts: 23 geometries and 7 textures. Removed instance resources were released.
- The menu fits the 1024 × 768 viewport.

Rendered menu, split-screen gameplay, and pause screenshots were inspected. Gameplay was also rendered at 1280 × 720 and 1440 × 900. Both player views show the trail, animated models, food launchers, reticles, and independent snack/score controls.

## Scope

This verifies the implementation in the tested browser. It does not claim a timed human playthrough of every route, physical controller certification, child playtesting, or measured educational outcomes. Browser performance depends on the PC's graphics hardware. The original tapping game's verification is documented in the parent folder's TESTING.md.
