/* Fixed, adult-read content. Hit totals track game progress, not learning mastery. */
(function () {
  "use strict";
  const chapters = [
    { id: "hello-hollow", name: "Hello Hollow", shortName: "Hello",
      color: "#72C6A2", accent: "#205E4D", subtitle: "Meet our dinosaur friends.",
      character: "pip", target: "egg", reward: "A picnic cloth",
      story: { title: "Pip and the Picnic", pages: [
        { text: "Pip has a leaf.", focus: "leaf", scene: "picnic" },
        { text: "Nori opens the picnic cloth. Nori helps Pip.", focus: "help", scene: "picnic" },
        { text: "Pip and Nori eat together. What a lovely picnic!", focus: "together", scene: "picnic" }
      ] } },
    { id: "picnic-patch", name: "Picnic Patch", shortName: "Picnic",
      color: "#79BFE1", accent: "#255777", subtitle: "A little picnic and a rolling ball.",
      character: "nori", target: "egg", reward: "A ball basket",
      story: { title: "The Ball Goes Home", pages: [
        { text: "The ball rolls out of the basket.", focus: "out", scene: "ball" },
        { text: "Pip rolls it back. Roll, roll, home!", focus: "roll", scene: "ball" },
        { text: "The ball is in the basket. The friends found its home.", focus: "in", scene: "ball" }
      ] } },
    { id: "shape-shore", name: "Shape Shore", shortName: "Shapes",
      color: "#F0C47A", accent: "#795025", subtitle: "Find a cozy place to rest.",
      character: "roo", target: "sun", reward: "A cozy shelter",
      story: { title: "A Place to Rest", pages: [
        { text: "Pip wants to rest. Roo brings a cozy mat.", focus: "mat", scene: "rest" },
        { text: "Roo makes a roof. Pip goes under it.", focus: "under", scene: "rest" },
        { text: "Pip rests on the mat. Cozy, cozy, rest.", focus: "on", scene: "rest" }
      ] } },
    { id: "weather-woods", name: "Little Weather Woods", shortName: "Woods",
      color: "#91BD83", accent: "#3B6638", subtitle: "Watch the weather and a little seed.",
      character: "roo", target: "seed", reward: "A little plant",
      story: { title: "The Little Seed", pages: [
        { text: "Roo puts a little seed in the soil.", focus: "seed", scene: "seed" },
        { text: "Pip adds water. Water, then wait.", focus: "water", scene: "seed" },
        { text: "Days pass. Later, a little plant grows.", focus: "grow", scene: "seed" }
      ] } },
    { id: "feelings-footpath", name: "Feelings Footpath", shortName: "Friends",
      color: "#ECA59A", accent: "#86483F", subtitle: "Help a friend and take a turn.",
      character: "nori", target: "sun", reward: "A gentle drum",
      story: { title: "A Turn for Everyone", pages: [
        { text: "Nori plays the drum. Nori has a turn.", focus: "turn", scene: "turn" },
        { text: "Now Pip plays. My turn, your turn.", focus: "your turn", scene: "turn" },
        { text: "The friends finish their music. All done playing!", focus: "all done", scene: "turn" }
      ] } },
    { id: "storybook-grove", name: "Storybook Grove", shortName: "Stories",
      color: "#B8A2D8", accent: "#594576", subtitle: "Remember our adventures together.",
      character: "pip", target: "egg", reward: "Our story shelf",
      story: { title: "Our Garden Story", pages: [
        { text: "First, Pip, Nori, and Roo open a book.", focus: "first", scene: "book" },
        { text: "Then they see their picnic, their plant, and their drum. We helped together!", focus: "then", scene: "book" },
        { text: "At the end, the friends share their story. Bye, friends!", focus: "the end", scene: "book" }
      ] } }
  ];

  // title, focus label, adult-read comment, story goal, physical-world connection.
  // The word orb is a game; stories and real objects supply each word's referent.
  const authored = [
    ["Hello, Pip!", "hello", "Hello, Pip. We can wave hello.", "Start our picnic story.", "Wave hello to a toy dinosaur together."],
    ["A Leaf for Pip", "leaf", "Pip has a leaf for the picnic.", "Help Pip reach the picnic.", "Find a leaf outside, or point to one in a book."],
    ["Roll, Little Ball", "roll", "A ball can roll. Roll, roll, home.", "Make a picture for our story.", "Roll a real ball gently to each other."],
    ["Open the Basket", "open", "Open the basket. The ball goes in.", "Help our picnic story grow.", "Open a small box and put a toy inside."],
    ["We Can Help", "help", "Nori helps Pip. We can help, too.", "Get the picnic ready.", "Let your child help put a napkin on the table."],
    ["Our Picnic Story", "together", "Pip and Nori enjoy their picnic together.", "Finish and open the picnic book.", "Have a tiny pretend picnic with two toys."],

    ["One Little Leaf", "one", "One leaf for Pip. We can show one finger.", "Start another picnic picture.", "Give a toy one pretend snack and say, 'One.'"],
    ["Two Little Cups", "two", "Two cups: one for Pip and one for Nori.", "Help our friends set the picnic.", "Set out two cups; touch each cup once as you count."],
    ["More Water", "more", "More water goes in the cup.", "Make the next picnic picture.", "During ordinary cup play, comment on adding more water."],
    ["Big and Small", "big", "A big ball and a small ball can both roll.", "Help the ball story along.", "Compare two safe toys of the same kind in different sizes."],
    ["Out of the Basket", "out", "The red ball rolls out of the basket.", "Find the ball's story picture.", "Move a toy out of a box and describe it."],
    ["The Ball Goes Home", "in", "The ball is back in its basket.", "Finish and open the ball book.", "Put a real ball in a basket together."],

    ["A Round Stone", "round", "Roo finds a round stone by the shore.", "Start a cozy shelter story.", "Find a large, safe round object and feel its edge."],
    ["A Square Mat", "square", "A square has four sides. Roo brings a square mat.", "Make a picture for Roo.", "Trace the edge of a square in a picture book."],
    ["On the Mat", "on", "Pip's ball rests on the mat.", "Help our cozy story along.", "Put a toy on a cloth and say where it is."],
    ["Under the Roof", "under", "Pip rests under the roof.", "Help Roo finish the shelter.", "Put a toy under a box roof together."],
    ["A Blue Blanket", "blue", "A blue blanket makes Pip's spot cozy.", "Make a cozy ending picture.", "Look for a blue cloth or another blue object together."],
    ["A Place to Rest", "rest", "Pip rests. Cozy, cozy, rest.", "Finish and open the cozy book.", "Make a comfortable resting place for a stuffed toy."],

    ["A Little Seed", "seed", "A little seed can grow into a plant.", "Start the little seed's story.", "Look at a seed or a plant picture together."],
    ["Water the Soil", "wet", "Water makes the dry soil wet.", "Make a picture for our plant.", "Notice how a little water makes a cloth wet."],
    ["The Wind Blows", "wind", "Wind moves the leaves. Watch them move.", "Help the woodland story grow.", "Watch leaves moving outside on a breezy day."],
    ["Rain on the Roof", "rain", "Rain falls. Our friends sit under the roof.", "Make a rainy-day picture.", "Listen to real rain, or tap gentle rain sounds on a cushion."],
    ["Later It Grows", "later", "We water, then wait. Later, a plant grows.", "Help finish the growing story.", "Look at a plant today and again on another day."],
    ["The Little Seed", "grow", "Days pass. The little plant grows leaves.", "Finish and open the seed book.", "Look closely at the leaves on a real plant."],

    ["Where Is the Ball?", "look", "Pip looks for the ball. We can look together.", "Start a story about helping.", "Look for a favorite toy together, without a time limit."],
    ["We Found It!", "found", "We found the ball. Pip is happy to see it.", "Make a happy story picture.", "When you find the toy, say, 'We found it!'"],
    ["Your Turn", "your turn", "Pip has a turn. Now it is Nori's turn.", "Help the friends share their story.", "Take comfortable turns rolling a ball."],
    ["Stomp and Stop", "stop", "Stomp, stomp, stop. Our dinosaurs can be still.", "Make a music picture.", "Stomp gently together, then pause whenever your child wants."],
    ["A Gentle Drum", "drum", "A drum makes a sound. Tap, tap, tap.", "Help the friends finish their music.", "Tap a cushion softly and copy a sound your child makes."],
    ["A Turn for Everyone", "all done", "The friends finish together. All done playing.", "Finish and open the friends book.", "Finish a short shared activity with an easy 'All done.'"],

    ["Open a Book", "book", "A book can hold a story. Let's open one.", "Start our last garden adventure.", "Let your child choose a familiar picture book."],
    ["First We Begin", "first", "First, our friends meet in the garden.", "Make the beginning picture.", "Look at the first picture in a familiar book together."],
    ["Then We Help", "then", "Then, Pip and Nori help their friend.", "Make the next story picture.", "Tell a tiny story about something you just did together."],
    ["A Cozy Ending", "the end", "Our friends rest. That is the end of their adventure.", "Make a cozy ending picture.", "Give a toy story an ending: 'The dinosaur goes home.'"],
    ["Tell It Together", "story", "We can tell our story with pictures and words.", "Put our garden story together.", "Follow your child's pointing while you describe a favorite picture."],
    ["Our Garden Story", "bye", "Our friends shared an adventure. Bye, friends!", "Finish and open our garden book.", "Choose a real picture book or say goodbye to a toy together."]
  ];

  // Arcade pace: about three times the original rotation speed.
  const speeds = [0.90, 1.02, 1.14, 1.26, 1.38, 1.50];
  const blockers = [
    [{ angle: 1.45, width: 0.22 }],
    [{ angle: 0.65, width: 0.22 }, { angle: 3.65, width: 0.22 }],
    [{ angle: 1.15, width: 0.24 }, { angle: 4.05, width: 0.22 }],
    [{ angle: 0.45, width: 0.24 }, { angle: 3.15, width: 0.24 }],
    [{ angle: 0.85, width: 0.22 }, { angle: 2.95, width: 0.22 }, { angle: 5.05, width: 0.22 }],
    [{ angle: 0.35, width: 0.22 }, { angle: 2.45, width: 0.22 }, { angle: 4.55, width: 0.22 }]
  ];

  const levels = authored.map(function (row, position) {
    const chapter = Math.floor(position / 6);
    const index = position % 6;
    const setting = chapters[chapter];
    return {
      id: position + 1, chapter: chapter, index: index,
      title: row[0], word: row[1], phrase: row[2], goal: row[3], bridge: row[4],
      hitsRequired: chapter === 0 ? 10 : 12,
      speed: Number(((speeds[chapter] + index * 0.016) * (chapters[chapter].target === 'egg' ? 1.15 : 1)).toFixed(3)),
      blocked: blockers[chapter].map(function (segment) {
        return { angle: Number((segment.angle + index * 0.11).toFixed(3)), width: segment.width };
      }),
      color: setting.color, target: setting.target, character: setting.character
    };
  });

  const strings = {
    "app.title": "Dino Story Garden",
    "app.subtitle": "Little taps. Lovely stories.",
    "ui.start": "Let's play",
    "ui.continue": "Continue",
    "ui.new_game": "Start again",
    "ui.home": "Home",
    "ui.back": "Back",
    "ui.pause": "Pause",
    "ui.resume": "Keep playing",
    "ui.settings": "Grown-up settings",
    "ui.close": "Close",
    "ui.quit": "All done",
    "ui.fullscreen": "Full screen",
    "ui.leave_fullscreen": "Leave full screen",
    "ui.sound": "Sounds",
    "ui.sound_on": "Sounds on",
    "ui.sound_off": "Sounds off",
    "ui.music": "Music",
    "ui.voice": "Voice",
    "ui.voice_off": "Grown-up reads",
    "ui.voice_later": "Recorded narration is coming later.",
    "ui.browser_voice": "Optional computer voice",
    "ui.reduced_motion": "Gentle motion",
    "ui.slow_speed": "Slower spinning",
    "ui.reset": "Reset progress",
    "ui.reset_confirm": "Start the garden again? This clears saved level and story progress.",
    "ui.reset_cancel": "Keep my garden",
    "ui.reset_accept": "Reset the garden",
    "ui.parent_tip": "A little idea for your grown-up",
    "ui.read_together": "Read and play together",
    "ui.story_shelf": "Our story shelf",
    "ui.open_story": "Open our story",
    "ui.next_page": "Next picture",
    "ui.previous_page": "Previous picture",
    "ui.replay_page": "Read it again",
    "ui.replay_story": "Tell it again",
    "ui.story_done": "The end",
    "ui.story_locked": "A story is growing here.",
    "ui.next_level": "Next little adventure",
    "ui.replay_level": "Play again",
    "ui.level_complete": "We did it!",
    "ui.chapter_complete": "A new story is ready!",
    "ui.game_complete": "Our garden of stories is complete!",
    "ui.goodbye": "All done. Bye, friends!",
    "ui.save_notice": "Your garden is saved on this computer.",
    "ui.controls": "Tap, click, or press Space to send a leaf.",
    "ui.timing_hint": "Send a leaf to a clear space.",
    "ui.wait_hint": "Wait for a clear space.",
    "ui.try_again": "Let's try another space.",
    "ui.gentle_help": "We can take our time.",
    "ui.pause_hint": "Esc pauses play.",
    "parent.progress_note": "The hit meter shows game progress, not counting skill or words learned.",
    "parent.talking_note": "Read the short line, pause, and respond to a look, gesture, sound, or word. Talking is always optional.",
    "parent.target_note": "The spinning target is a game. Use the story pictures and real objects to explore the words together.",
    "parent.time_note": "Short shared play is enough. Stop whenever it suits your family.",
    "parent.audio_note": "The prototype has sound effects and adult-read text. Reviewed ElevenLabs recordings can be added later."
  };

  // Stable IDs support a later narration manifest without asserting audio exists.
  chapters.forEach(function (chapter, index) {
    const prefix = "C" + String(index + 1).padStart(2, "0");
    ["name", "shortName", "subtitle", "reward"].forEach(function (field) {
      strings[prefix + "." + field] = chapter[field];
    });
    strings[prefix + ".story.title"] = chapter.story.title;
    chapter.story.pages.forEach(function (page, pageIndex) {
      const pageId = prefix + ".story.P" + String(pageIndex + 1);
      strings[pageId + ".text"] = page.text;
      strings[pageId + ".focus"] = page.focus;
    });
  });
  levels.forEach(function (level) {
    const prefix = "L" + String(level.id).padStart(2, "0");
    ["title", "word", "phrase", "goal", "bridge"].forEach(function (field) {
      strings[prefix + "." + field] = level[field];
    });
    strings[prefix + ".progress.label"] = "Adventure " + level.id + " of " + levels.length;
    for (let hit = 0; hit <= level.hitsRequired; hit += 1) {
      strings[prefix + ".progress." + hit] = hit + " of " + level.hitsRequired + " leaves";
    }
  });

  const content = { chapters: chapters, levels: levels, strings: strings };
  globalThis.DINO_CONTENT = content;
  if (typeof module !== "undefined" && module.exports) module.exports = content;
})();
