# Making a film

A film is drawn in a browser, frame by frame, by [`scripts/marketing/film/`](../../../../scripts/marketing/film/). A draft of 45 seconds takes about ten seconds, so look often. It needs FFmpeg, and the mix needs a Python environment outside the repo with `numpy` and `scipy`.

| File                                            | What it is                                                                          |
| ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| `stage.mts`, `page.mts`, `render.mts`           | the stage every film uses: shots in beats, layers, the renderer                     |
| `<style>/`                                      | a style's kit, such as `cutouts/` with its paper, its moving cutouts and its photos |
| `films/<film>/film.mts`                         | the shots in order, with the tempo and frame rate                                   |
| `films/<film>/words.mts`                        | every word on screen, per language                                                  |
| `films/<film>/screens.mts`                      | the app's pieces it shows                                                           |
| `films/<film>/sound.json`, `sound-sources.json` | the music's bars and every cue, and the prompts that made the clips                 |

The 2.0 launch has one film in each style: `films/zoonk-2/` in cutouts, the others named after their style. Start the next one from the film in its style.

## Steps

Run the `pnpm --filter studio` commands with absolute paths: they run from the studio's folder.

1. **Find the story** with [story](story.md), in the chosen [style](../styles/).
2. **Capture** the app's pieces. With `pnpm --filter studio studio` running: `node scripts/marketing/film/films/<film>/screens.mts http://127.0.0.1:5199 <work>/assets`. Crop to the app's own `data-slot`s, never to coordinates.
3. **Board it.** Save stills of each shot's key beats and put them on one sheet. Settle every layout here, in both shapes and both languages:

   ```sh
   pnpm --filter studio film:render --film zoonk-2 --lang pt --cut tall --assets <work>/assets --out <work>/board --still call:1.6,5 --still ada:3
   ```

4. **Score it** with [sound](audio.md).
5. **Watch a draft,** with `--from <shot>` and `--to <shot>` for part of it:

   ```sh
   pnpm --filter studio film:render --film zoonk-2 --lang pt --cut tall --assets <work>/assets --audio <work>/mix-pt.wav --draft --out <work>/draft-pt-tall.mp4
   ```

   Then sample it six times a second and look at every frame: a still can't show a beat with nothing on it, or a shot that has stopped moving.

6. **Get it watched.** You can't watch or listen, so show the draft to a model that can: `pnpm --filter studio film:watch <draft.mp4> "<question>"`. Ask, with timestamps, what the product is, how childish it looks, what drags, what's too fast to read and what sounds wrong, and for the Portuguese one, which lines sound translated. Ask two models: act on what both say or what you can confirm in the frames.
7. **Render** without `--draft`. The wide cut is 4K.
8. **Check the files** against [formats](formats.md), then open full-size frames from every shot of every file. For a 4K file, `python scripts/marketing/film/tiles.py <4k.mp4> <draft.mp4>` finds a frame where Chrome left a piece out, which sampled frames miss.

## Staging

- A shot's `draw` gets the moment and returns the layers it shows then, so any frame can be drawn alone. Write each move against the beat it lands on.
- `pick(wide, tall)` holds the two shapes side by side. The vertical cut is staged for its own frame, never cropped.
- Words take a `fit` width and shrink to it, so Portuguese fits where English did.
- Pick a frame rate that divides the beat evenly. The renderer refuses one that doesn't.
- Something moves in every second: a slow push, a small twitch, a part that talks.
- On the vertical cut, words and cards go in the [safe box](formats.md#vertical-for-reels-tiktok-and-shorts) and the picture fills the space below it. The address is the first thing a caption would hide.
- Words never sit on a photo's detail, and a card is large enough to read on a phone. Show half a screen large rather than all of it small.

For a style that isn't drawn in a browser, render its frames with its own tool and encode them with the same settings.
