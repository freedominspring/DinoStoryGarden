# Dino Story Garden — build notes

The October 11 tapping-game update adds musical streaks, gold/green progress accents outside the collision surface, stronger leaf trails and impact squash, final-leaf cues, and a persistent illustrated stamp for each of the 36 adventures. Gameplay collision sectors, attached-leaf rules, rotation speeds, and exact 10/12-hit goals remain intact. Phone layouts enlarge controls and text. The main Tap button now fires on pointer press and suppresses the release-generated duplicate click.

The companion Android source project wraps this tapping game in an offline WebView with a local HTTPS-style asset origin. Native lifecycle hooks save and pause the game and audio; returning to the app waits for an explicit resume. Android Back navigates the game's pause/modal flow. The Android app excludes the heavier safari mode. Future ElevenLabs narration remains deferred, with the updated text inventory included.

The second mode, **Cretaceous Run**, is included under **safari/** and has its own Windows launcher. It uses local Three.js, three downloaded CC0 animated dinosaur models, eight downloaded licensed audio files, side-by-side cooperative play, and two Xbox-controller inputs. Its rules, controls, save behavior, and credits are documented in **safari/README.md**. The original tapping game and its T. rex dance celebrations remain available.

This build follows the later requested rotating-target game: launch leaves into clear spaces on a turning orb, avoid coral bumpers and attached leaves, and finish after 10 or 12 successful hits. This replaces the earlier design document's three-tap episodes. The implemented content covers all 36 stages across six chapters, rather than stopping after the original six-level prototype.

## Included

- **Gentle mode:** a miss leaves successful hits in place. After repeated misses, rotation temporarily slows.
- **Classic mode:** a miss restarts the current orb's hit progress.
- **Faster game rhythm:** default stage rotation is 0.9–1.58 radians per second, approximately three times the original pace. Slow, Easy, and Lively controls remain available; Gentle is still the default play style.
- **A T-rex party after every win:** randomly combine one of three silly looks with one of five dance routines. The party lasts about three seconds, then returns to the existing word celebration and next-adventure or earned-storybook flow. Reduced motion uses a gentler celebration.
- **Comfort controls:** sound effects can be muted, and reduced motion limits decorative movement.
- **Clear progression:** six stages per chapter, with a three-page original storybook after each chapter. Earned stories remain available on the library shelf.
- **Shared learning content:** one short focus label and adult-readable comment per stage, supporting pictures, a story goal, and a real-world conversation or play idea after completion.
- **Local play:** browser-based HTML, CSS, and JavaScript; a Windows launcher; full-screen control; pause; and saved progress in the current browser profile.
- **Simple offline sound:** synthesized launch, hit, bounce, page, and celebration effects, plus short dance riffs.

The six chapters are Hello Hollow, Picnic Patch, Shape Shore, Little Weather Woods, Feelings Footpath, and Storybook Grove. The stories introduce familiar characters, small problems and endings, helping, position words, simple quantities, change over time, and shared storytelling.

## Artwork

Four AI-generated PNG assets are included locally:

- **assets/dinosaurs.png:** the Pip, Nori, and Roo sprite atlas.
- **assets/orbs.png:** egg, seed, and sun target artwork.
- **assets/garden.png:** the garden background.
- **assets/trex-party.png:** three T. rex costumes with three dance poses each, animated by five different routines.

Small teaching objects, progress marks, projectiles, and story compositions also use simple canvas drawing. The same three dinosaur friends appear throughout the six chapters.

## Narration and deliberate limits

This is an **adult-read build**. Spoken narration and ElevenLabs recordings are deferred. The text inventory and local audio mapping are prepared for adding reviewed recordings later; no network speech service or microphone is required.

The educational content creates opportunities to talk and share stories. Speaking is never an unlock condition. Hit totals measure game progress; they do not represent counting ability, words learned, or a developmental score. Some action and relationship words depend on the adult's comment and story context rather than a complete animated demonstration.

The game uses one shared browser save, not multiple child profiles or cloud synchronization. Browser storage availability and the chosen browser profile determine persistence. Full screen is a browser display feature. The Windows launcher opens the local game; this is not a compiled Windows executable.

All scripts and images needed for play are packaged locally. No account, installation service, server, or internet connection is required.

See TESTING.md for the completed mechanics, browser integration, and visual checks.
