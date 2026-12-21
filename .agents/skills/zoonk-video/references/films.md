# Making a film

The studio is [`scripts/marketing/film/`](../../../../scripts/marketing/film/). It needs Blender 5.3 or later, FFmpeg, and a Python environment outside the repo with `numpy`, `scipy`, `fonttools`, `brotli`, `skia-pathops` and `uharfbuzz`. The `pnpm --filter studio` commands run from the studio's folder, so give them absolute paths. Run the Python and Blender ones from `scripts/marketing/film/`. On macOS Blender is `/Applications/Blender.app/Contents/MacOS/Blender`, and `BLENDER` points `film:render` at another one.

| File                               | What it decides                                                     |
| ---------------------------------- | ------------------------------------------------------------------- |
| `cut.json`                         | the shots, in order, and how many beats each lasts                  |
| `words.json`                       | every word on screen, per language                                  |
| `film.py`                          | one function per shot: staging, acting and camera                   |
| `kit/`                             | the set and easing, the cast, the lesson toys, the letters          |
| `screens.mts`                      | the app screens the cards show                                      |
| `sound.json`, `sound-sources.json` | the score's bars and every cue, and the prompts that made the clips |

## Steps

1. **Find the story.** Write the beat list with [story](story.md), then set it in `cut.json` and `words.json`.
2. **Capture.** With `pnpm --filter studio studio` running, `pnpm --filter studio film:screens http://127.0.0.1:5199 <work>/tex`. Then make the letters, again after any change to the words: `python outlines.py words.json <work>/tex/outlines.json`.
3. **Board it.** Render stills of each shot's key beats and put them on one sheet. It takes seconds, so settle every layout here, in both shapes and both languages:

   ```sh
   blender -b -noaudio -P film.py -- --lang pt --cut tall --shot play,solve --still 0.5,2,3.5 --scale 25 --samples 12 --assets <work>/tex --out <work>/board
   ```

4. **Move it.** `pnpm --filter studio film:render --draft`, with the options of step 7, renders the whole cut small in a few minutes. Timing can't be judged from stills: sample the draft every quarter second and look at every frame.
5. **Score it** with [sound](audio.md), against the draft.
6. **Get it watched.** You can't watch or listen, so show the draft with its sound to a model that can: `pnpm --filter studio film:watch <draft.mp4> "<question>"`. Ask what a first-time viewer thinks the app does, what drags, what's too fast to read, what's covered or cut off, and what's out of sync, with timestamps. Check each finding against the frames before acting: asked for faults, it also reports some that aren't there. What comes back in several runs is real.
7. **Render.** Every cut and language, with its mix: `pnpm --filter studio film:render --lang en --cut wide --assets <work>/tex --audio <mix.wav> --out <file.mp4>`. Frames stay beside the file, so a stopped render continues and `--shots play` replaces only that shot. A change to `cut.json` moves every later frame, so it needs `--fresh`. A 4K cut takes about an hour. A sound change needs no new frames: running the same command again only rebuilds the video.
8. **Check the files** against [formats](formats.md): size, frame rate, length, loudness, a clean decode. Then open full-size frames from every shot of every file.

## Shape of a shot

- `Set` gives a shot its ground, light, camera, words and whip pans. `pick(wide, tall)` holds the two framings side by side: the vertical cut is staged for its own shape, never cropped.
- `@s.shot.on` runs for every frame and sets positions from the time in seconds. `B` is one beat. Write each move against the beat it lands on, so it stays on the music when the shot moves.
- Everything recorded becomes keyframes, so motion blur and split renders match.

## What looks right

- **Someone always acts.** Anticipate, stretch, squash and settle on every jump (`hop`, `stretch`, `squash`, `spring`). Eyes lead a move, the face changes with each beat, and antennas follow by themselves.
- **Words and characters never share a spot.** Stage the headline and the action in different thirds. A jump may cross a word for a moment, a landing may not.
- **Cards show one thing.** Crop the screen to its question and the part that changes, large enough to read on a phone. White words over a white card vanish, so keep cards below the headline while they slide in.
- **One idea per shot:** a verb, a toy doing it and the real screen beside it. Swap sides and camera angle between neighbors, or six shots read as one.
- **Pale grounds get less light** (`paleness`), or they wash out to white. Loose shapes stay behind the action, and confetti starts behind a face, not in front of it.
- **Grounds come from the store's five.** Neighboring shots never share one, and a prop never matches its ground.
