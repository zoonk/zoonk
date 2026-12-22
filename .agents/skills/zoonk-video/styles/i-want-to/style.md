# I want to

![I want to](board.jpg)

## Idea

The sentence every learner starts with stays on screen, and the words after it act out what they say, one goal after another. Then the camera pulls back: the words were inside the app's goal box all along. The app answers one goal for real, and the last sentence is left blank for you.

## Look

- Black type on cream, black and cobalt grounds, one cobalt accent. Geist at weight 800, as large as the frame allows: if a frame could be a poster, it's right.
- No photos and no characters. The one thing that acts is the cursor: it lies down and becomes the middle line of a staff, types the goal, rounds into a fingertip to press the button, and ends up waiting for you.
- The app's box, plan and question are the only objects, large, on flat color.

## Motion and sound

- A goal reads in its first quarter second and holds for one to two seconds. "read music" sits on a staff and plays itself, a letter to a note, "ace the SAT" is filled in, "understand black holes" is eaten, "speak Spanish" flips, "invest" crashes and climbs, "switch careers" is switched.
- **Each goal is cut from the last by its own behavior:** a wave down the staff throws the letters off, the filled bubbles fall into the hole, the hole swallows the frame, the last letter of "invest" floods it.
- Then twelve goals on a drum fill, and a hard stop where someone is typing.
- The answer acts too: "Slower" lands letter by letter, each one later than the last.
- One drum track. Every goal adds one sound of its own, in the track's key, so together they play a tune.

## Covers

An exam in bubbles, a language in the flip, and any course as a word that can behave like itself. Pick goals by the behavior, among the subjects Zoonk teaches.

## Watch out

- **Show only goals Zoonk teaches:** what you learn by reading, answering, speaking or solving on a phone, such as a language, an exam, code, data or reading music. Leave out what lives in the hands or the body, such as playing an instrument, singing, cooking, drawing or repairs. The app turns some of them away ([`understand-goal`](../../../../../packages/ai/src/tasks/goals/understand-goal.prompt.md)), so check a new goal there first.
- **Say what the film is about on the first frame.** With only "I want to", viewers had no idea for twelve seconds. "What do you want to learn?" above it, small, is enough. The app itself arrives at about ten seconds.
- **Never squeeze or stretch a letter to fill a frame** unless the stretching is the joke. On the vertical cut, set each line as wide as the frame takes it, so short words come out huge.
- **The music never drops out to make a point.** Two viewers took slowed drums, and then hits over silence, for a broken file. Keep the groove going quietly and space clean hits over it.
- Words and app cards take turns: the words fill the frame, then leave, and the card gets it all.
- The lesson tapped in the plan is the one the question comes from.
- A text cursor hovering over a button looks like a glitch. Once it leaves the words it's a dot.
- "Correct!" and its reason need a second and a half, or the joke after them has no setup.
- The end card keeps moving to its last frame: the cursor tries a goal, deletes it and tries another. The address stays still.
- Portuguese needs its own goals and layout: "Quero" is one short word.

## Making one

[`films/i-want-to/`](../../../../../scripts/marketing/film/films/i-want-to/) is the first film, at 150 BPM and 60 frames a second, which moving type needs. Its kit, [`i-want-to/`](../../../../../scripts/marketing/film/i-want-to/), holds the letters as shapes:

- `type.mts` sets a word, bends its outlines point by point, and says whether a spot is inside its ink. Everything is drawn as vectors, so it stays sharp in 4K.
- `glyphs.py` writes those shapes to `glyphs.json`. Run it again to add a character.
- `poster.mts` has the flat page and the ways things move.

`screens.mts` swaps the studio's sample plan for the film's own as the page loads, so the app's components show the goal the film is about.

Reference: [Apple, Don't Blink](https://www.youtube.com/watch?v=jk6sz25OZgw).
