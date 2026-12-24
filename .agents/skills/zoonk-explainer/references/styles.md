# Adding a style

A new playlist needs a look no other playlist has. The style goes into this repository in the same task as the video that first uses it, so the next video, on any machine, starts from it.

1. **Pick one object the subject already has,** and build the world from it: money is a receipt, a machine is a kit. It decides the materials, the colors, the type, the sounds and how one scene becomes the next. Put it beside the other [boards](../SKILL.md#one-style-per-playlist): from one small frame, nobody should confuse them.
2. **Write it** as `scripts/marketing/explainer/styles/<name>.py`, with underscores for spaces. No other file lists the styles: a video names its own in `video.json`. A style has
   - its colors, added to `COLORS`
   - `SOUNDS`: what each cue plays, as clips with a delay, a level in dB and a side. A cue that isn't there plays the shared sound in `sounds.py`, where a new sound goes too
   - `finish(canvas)`: what covers every frame, such as paper grain
   - `change(canvas, gone, last_frame, new_frame)`, when the last scene moves too as the new one opens. It draws both frames, and its `change` cue plays by itself. Without it, the new scene opens over the last one's frame. `OPENING` changes how long that lasts
   - `PUSH`, when the frame should move a little with every line
   - `STEPS`, how many poses a second the style has, when it moves like stop motion
   - `@backdrop` on every function that covers the whole frame, which reads its size from `frame_size` and not from `WIDTH` and `HEIGHT`, so a [vertical video](vertical.md) can paint it too. Everything else is placed on the stage
   - `SPOKEN`, the color of the caption's word being said on a tall frame, when it isn't `yellow`, `CAPTION_FACE`, when it isn't Geist, and `TALL_TOP`, when something of the style takes the top of that frame
   - the transition that opens a scene, a headline, a countdown for a guess, and its pieces, each a function that draws for any moment
3. **Keep one video out of it.** Text on screen comes from the scene, since the style serves every language. A piece that only one video needs stays with that video.
4. **Make its example** in `scripts/marketing/explainer/examples/<name>/`: three short scenes on a neutral subject that show its pieces, with their `VERTICAL` and the `video.json` that directs its voice and music. It's what the playlist's first video is copied from, and that one records the [track they all share](making.md#the-playlists-track).
5. **Get the user's yes** on the playlist's first video, and bring what they said back into the style.
6. **Document it** as `styles/<name>/` here, with its row in [the skill](../SKILL.md). `pnpm agent-rules:check` fails while the row is missing.
   - `style.md`, under the headings the others use
   - `board.jpg`, drawn from the example: `stills scripts/marketing/explainer/examples/<name> --out .agents/skills/zoonk-explainer/styles/<name>/board.jpg`

Real brands, banknotes, app icons and living people stay out of a style. Fonts are the repository's Geist and Geist Mono, and a style can add one of its own to `FACES`. Any new font or picture needs a license that allows it, kept beside it and noted in `THIRD_PARTY_NOTICES.md`.
