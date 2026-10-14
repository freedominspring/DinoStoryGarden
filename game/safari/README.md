# Cretaceous Run

A second mode for Dino Story Garden: a nonviolent 3D safari for one or two players. Your time gate has lost power and your guided cart is stranded in the Late Cretaceous. Hungry dinosaurs follow the vehicle; launch snacks to fill their belly meters so they stop to eat and leave the chase. Keep the ride smooth until the gate opens.

## Play

Extract the complete DinoStoryGarden folder and double-click **Play Cretaceous Safari.cmd** in its parent folder. Select **Two-player safari** or **Solo**. The garden home screen also has a **Cretaceous safari** button.

The dedicated Windows launcher opens Edge or Chrome full screen in a local game browser profile. It enables sound without requiring a mouse click, so an Xbox controller can start the entire session. The profile is stored at **%LOCALAPPDATA%\DinoStoryGardenSafari**. If the browser does not open full screen, press **F11**. You can also open safari/index.html in Edge or Chrome; a normal browser tab may need a click before audio can play.

No server, account, API key, microphone, or runtime internet connection is needed. All models, library code, sounds, and music are included locally. The 3D mode needs a browser with WebGL 2 and graphics acceleration.

## Xbox controllers

Connect one or two Xbox controllers through Windows USB, Bluetooth, or the Xbox wireless adapter. Press a controller button so the browser can discover it. The first connected pad is player one; the second is player two. Surviving assignments stay stable if another controller disconnects. Disconnecting a controller pauses an active safari.

| Control | Action |
| --- | --- |
| Right stick | Aim |
| Left stick | Alternative aim when the right stick is centered |
| RT or A, held | Launch food repeatedly |
| LT, held | Precise, slower aiming |
| RB or Y | Next food |
| LB or X | Previous food |
| Menu / Start | Pause or resume |
| D-pad | Move between menu choices |
| A in menus | Select the focused choice |
| B | Back; pause/resume during a ride; leave results for camp |

The game requests short vibration feedback for launches, food hits, and satisfied dinosaurs where the controller and browser expose vibration. Every gameplay action, route choice, restart, pause, and results action is accessible through the controller menus.

## Keyboard, mouse, and touch

| Action | Player one | Player two |
| --- | --- | --- |
| Aim | WASD or arrow keys | IJKL |
| Feed | Space, held | N, held |
| Previous / next food | Q / E | U / O |
| Precision aim | Shift | LT on a controller |

Escape pauses/resumes. Enter selects a menu choice; arrow keys move menu focus. Move the mouse in either half of the screen to aim for that player; hold the left button to feed. In Solo, the whole screen belongs to player one. Touch-and-hold on a player's half also aims and feeds. Food buttons are clickable.

## Routes and rewards

- **Fern Valley:** a relaxed two-minute ride.
- **River Rush:** a two-and-a-half-minute adventure with more followers and herds.
- **Golden Crater:** a three-minute sunset escape with the busiest chase.

Both players ride the same cart, but have separate cameras, aim, food choices, and scores. A dinosaur can be fed by either player. Matching its pictured snack preference fills the belly faster and gives a bonus. Any food still helps. Food is unlimited, and aim assist starts enabled.

Satisfied dinosaurs stop following. Feed several in quick succession to build the shared snack combo, collect more points, and earn up to three stars. Unfed dinosaurs that crowd the vehicle reduce its smooth-ride meter; an empty meter creates a friendly pit stop and a chance to retry. Feeding remains available during the final gate countdown.

Best scores for each route, sound/assist preferences, and discovered species are saved in the current browser profile. The dedicated launcher and a normal browser use separate profiles; use the same launch method to continue the same safari save. The original tapping-game launcher retains its existing browser save.

The three dinosaurs are T. rex, Triceratops, and Ankylosaurus. A small field journal introduces their names and a simple fact when first fed. Snack preferences and the time gate are playful game rules. The game encourages noticing, matching, timing, sharing a goal, and saying what the dinosaurs are doing.

## Assets and sources

The dinosaur models are downloaded rigged 3D GLBs from [Gobkit's official dinosaur pack](https://gobkit.itch.io/gobkit-free-dinosaur-pack), offered under CC0. Original models and exact source/license records are in **assets/models/**. Embedded local copies in **assets/model-data.js** allow offline loading without a server. Only friendly idle/walk clips and eating poses are used.

Eight downloaded audio assets provide music, forest ambience, vehicle hum, launches, soft food impacts, chirps, and rewards. Seven use CC0; the qubodup motor loop uses CC BY 3.0. Required attribution, source links, licenses, and preparation changes are in [AUDIO_CREDITS.md](AUDIO_CREDITS.md). Keep those credits with distributed copies. Modern bird recordings are atmosphere and playful cues.

The bundled renderer is **Three.js 0.186.1**, under the MIT license. Its license is retained in **vendor/THREE-LICENSE.txt**. Landscape, route, cart, food launchers, projectiles, and particles are original procedural 3D meshes. No runtime CDN is used.

## Editing

- **safari.js:** routes, world, scoring, food, UI, and audio playback.
- **input.js:** two-player controller, keyboard, and pointer input.
- **dinosaur-models.js:** offline GLB loading, rig cloning, and animations.
- **safari.css / index.html:** interface.
- **assets/audio/audio-manifest.json:** exact audio provenance and technical metadata.

See **TESTING.md** for verification details. Physical Xbox hardware testing remains a separate check from the automated controller tests.
