# Sound

There is no narrator. The music sets the grid, the cast has voices, and every hit has a sound. You can't listen: a model judges the mix (`film:watch`) and meters check the levels, so report it as checked by those, not heard.

- **Make the clips:** `pnpm --filter studio film:sound <work>/audio` generates what `sound-sources.json` describes through AI Gateway, signed in with the Vercel login. It costs cents. Never send learner data. Check the [current catalog](https://ai-gateway.vercel.sh/v1/models) before changing a model.
- **Mix:** `python sound.py <en|pt> <work>/audio <out.wav>`.

## Music

- Ask for an exact tempo, "instrumental", and the sections with their times. The tempo holds. The sections land roughly, and a track may come back at another length.
- Generate several, then compare them bar by bar (level, brightness, chords) and lay the bars you want in `score`. Cuts on a bar line in the same key and tempo don't show, so a groove and a villain theme can come from two tracks.
- Set each track's `phase`: the seconds before its first beat.
- `gaps` are silences in beats. The one before the biggest hit makes it big.
- `"drums"` strips a bar to its beat, for a shot that plays its own notes or speaks. The last beat of every section rings into the next.
- End on a full hit from the same track, then let it ring.

## Cues

- A cue belongs to a shot and a beat, so it moves with its shot. `"end"` finishes on the beat, for a riser. Each clip starts at its first sound, so a hit lands where it's written.
- Use the app's own sounds where the app would play them (`app/right`, `app/theme`, `app/level`).
- Vary pitch when a sound repeats, and don't reuse a voice take in one film.
- **Reactions come from the sound-effects model,** described as creatures ("tiny cute alien creature amazed 'oooh'"). A speech model's laugh or cheer sounds like an adult reading one.
- **Lines with words** need the speech model. Direct who is speaking and how big they are, and pitch a toy up. A human on a call keeps their own voice, through a phone.
- A handful of voices is plenty, and none in the first second: squeaks are the first thing a stranger finds annoying. Put distance between loud ones. Three in a second turn into a scream.

## Levels

One gain and a limiter to −14 LUFS and −1.5 dBTP. Music steps back a little under a voice. When a mix sounds harsh, lower the biggest hits before the music: a quieter band only pushes the hits into the limiter.

Choose between two mixes by playing the model both, in both orders, without saying which is new. One order alone favors a position.
