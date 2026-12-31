# Dino Story Garden

A local dinosaur tapping game for a child and a grown-up. Includes 36 levels across six story chapters, AI-generated dinosaur sprites, animated feedback, and original synthesized sound effects.

**Version 1.2.0** adds Dino Picnic with four waves of fruit, eight dancing friends across Garden wins, effect volume and gamepad settings. Open the [developer guide](../DEVELOPER.md) for the current build workflow and controls.

**Version 1.1.0** resting fingers no longer block new taps; Android pinch/double-tap zoom is disabled; egg stages spin 15% faster. Wins now rotate among T. rex, Triceratops, Stegosaurus and Brontosaurus, with a pictured species label and future VoiceStudio narration hook. The preceding species is never selected twice in a row.

The latest Windows release is a setup EXE. If a registered copy is found, choose Upgrade, Install a second copy or Uninstall explicitly. The optional Source Code checkbox supplies editable source. Uninstall preserves the complete source folder and saved browser profiles. Release source, versions and asset hashes are recorded in Git; the distribution includes ZIP archives and a self-contained APK.

The October 11 version adds glowing leaf trails, bigger impact bounces, a musical streak reward every three consecutive successful taps, a last-three-leaves countdown, and a scrapbook of 36 illustrated dinosaur stamps. Winning an adventure collects its stamp; replaying it keeps the same stamp. Existing browser saves automatically show stamps for their completed adventures.

An offline Android APK of this updated **tapping game** is provided separately. It uses landscape full screen, larger phone controls, on-press tapping, local saves, and pause/resume handling when the app goes into the background. The Android package includes the six story chapters and T. rex parties. The 3D safari remains in the Windows/browser package.

Now includes **Cretaceous Run**, a second, fully 3D game mode: a cooperative on-rails food safari with two-player split screen, Xbox controller controls, three routes, animated dinosaur models, and downloaded licensed music and sounds. Select **Cretaceous safari** on the garden home screen, or double-click **Play Cretaceous Safari.cmd**. See [the safari guide](safari/README.md) for controls and credits.

## Play on Windows

1. Extract the complete **DinoStoryGarden** folder if it is inside a ZIP.
2. Double-click **Play Dino Story Garden.cmd**. It opens Microsoft Edge or Google Chrome in an app window and requests full screen. If neither is installed, it opens your default browser.
3. If full screen does not start automatically, use the game's full-screen button or press **F11**.

You can also open **index.html** directly. Keep the other files and the assets folder together. No installation, server, account, microphone, or internet connection is needed to play.

## How to play

- Click or touch the play area, or press **Space**, to launch a leaf toward the rotating orb.
- Aim for open space. Avoid the coral blocked sectors and leaves already attached to the orb.
- Land the required **10 or 12 hits** to complete the orb and continue the adventure.
- In **Gentle** mode, a blocked hit bounces away and successful hits remain. **Classic** mode resets the current orb after a blocked hit.
- Every win starts a **random, wacky T-rex dance party**: one of three silly looks and one of five dances. After about three seconds, the usual word celebration appears, followed by the next adventure or an earned storybook.
- Consecutive successful taps make musical streaks and sparkles. A bounce clears the streak, while Gentle mode keeps your leaves. The final three leaves get a clear countdown.
- Collect one illustrated dinosaur stamp for each completed adventure. **Our dinosaur stamps** on the home screen opens the scrapbook; stamps use the existing saved adventure progress.
- Press **Escape** to pause. The browser may use the first Escape press to exit full screen; press it again to pause. Use **F11** to toggle browser full screen.

The default rotation is now faster for a more lively game rhythm. **Slow, Easy, and Lively** settings still let you choose the pace, and Gentle remains the default play style. Reduced motion gives the T-rex party a gentler version and reduces decorative movement. Sound can be muted. Progress is saved in the current browser profile when browser storage is available. Another browser, private browsing, or moving the game folder may use a separate save; clearing browser data can remove progress.

## Story time and talking

Each chapter uses a tiny story, pictured words, and opportunities for a grown-up to model language. Read the short text aloud. Name what happens, leave a little space for a response, and expand a word into a small phrase: “Leaf” can become “More leaf!” Talking is invited; it is never required to unlock a level.

The game practices timing, waiting, noticing, vocabulary, simple number ideas, and story sequence. Completing a level shows game progress, not proof of word learning or a developmental assessment.

Spoken narration and ElevenLabs recordings are **not included yet**. Current audio consists of gentle synthesized launch, hit, bounce, page, and celebration sounds, plus a short bouncy riff for each dance. Sound starts after a player gesture. Your computer's volume still controls overall loudness.

## Adding narration later

**audio-manifest.json** inventories the implemented text: all 36 levels, six chapter names and book titles, 18 story pages, buttons, settings, messages, counters, accessibility labels, and canvas text. Each entry has a stable ID, exact text, context, pending status, and a null audio-file value. Decorative symbols are included for completeness; use a meaningful spoken control label when preparing their narration.

Automatic narration hooks cover **level phrases, story pages and reward species**. A level phrase is requested on entry, completion, and the Again button. A story line is requested when its page opens. When a dancing reward appears, the game requests `reward.species.trex`, `reward.species.triceratops`, `reward.species.stegosaurus` or `reward.species.brontosaurus`. Later reviewed VoiceStudio recordings can be mapped to these IDs in audio-map.js. Other manifest entries need later playback wiring. No recordings have been generated yet.

When ElevenLabs production is approved, review the scripts, generate and listen to each recording, and store approved files in a local **audio/** folder. Then add mappings in **audio-map.js**, for example:

```javascript
window.DINO_AUDIO_MAP = {
  'level.1.phrase': 'audio/level-1-phrase.mp3',
  'chapter.hello-hollow.story.page.0': 'audio/hello-hollow-page-1.mp3'
};
```

Use the exact runtime IDs from the manifest. Update each approved entry's status and audio-file path, and regenerate changed lines after text edits. Preserve punctuation for review; prepare natural spoken readings of counters and symbol-bearing labels. Files play locally, with one voice at a time, and follow the existing sound toggle. Keep any production API credentials outside the game files.

## Files

- **index.html** — game entry point and interface.
- **sound.js** — offline Web Audio sound effects; no recorded voices.
- **celebration.js** — random T. rex dance animations for every win.
- **assets/** — local visual assets, including AI-generated sprites.
- Other JavaScript and CSS files — editable game logic, learning content, and styling.
- **Play Dino Story Garden.cmd** — Windows browser launcher.

For a supervised play session, close other programs first. Full screen is a browser feature, not a child lock; operating-system shortcuts still work.
