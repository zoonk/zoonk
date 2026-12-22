# Sound

There is no narrator. The music sets the grid, a few voices belong to people on screen, and every move has a sound made by its material. You can't listen: a model judges the mix (`film:watch`) and meters check the levels, so report it as checked by those, not heard.

- **Make the clips:** `pnpm --filter studio film:sound <film> <work>/audio` generates what the film's `sound-sources.json` describes through AI Gateway, signed in with the Vercel login. It costs cents. Never send learner data. Check the [current catalog](https://ai-gateway.vercel.sh/v1/models) before changing a model.
- **Mix:** `python scripts/marketing/film/sound.py <film> <en|pt> <work>/audio <out.wav>`.
- **Keep the clips.** The same prompt never makes the same recording twice, and `score` and the voices' timing fit the ones that were chosen. Deliver `<work>/audio` with the film as `sound/`. For a new cut or language, start from that folder and ask the user for it when it's missing: `film:sound` only makes what isn't there.

## Music

- Ask for an exact tempo and "instrumental", and name what it must not be ("never cute, no whistling, no ukulele"). Without that, "playful" comes back as a toy commercial.
- Generate three, play them to a model back to back in two different orders, and take the one that wins both. One order alone favors a position.
- Set each track's `phase`: the seconds before its first beat. Lay the bars you want in `score`, in any order: cuts on a bar line in one key don't show.
- `gaps` are silences in beats, and something has to sound inside one, such as a ticking clock. With nothing in it, people hear a broken file. Check the bars too: a drum break has rests of its own.
- `"drums"` strips a bar to its beat, for a shot that speaks or plays its own notes. The last beat of every section rings into the next.
- End on a full hit from the same track, then let it ring.

## Cues

- A cue belongs to a shot and a beat, so it moves with its shot. `"end"` finishes on the beat, for a riser. Each clip starts at its first sound, so a hit lands where it's written.
- Use the app's own sounds where the app would play them (`app/right`).
- Vary pitch when a sound repeats, and keep repeated ones quiet: the same whoosh on every cut is the first thing viewers call annoying.
- **Lines with words** need the speech model: direct who is speaking and how fast. Time the shot to the finished clip, since a line often takes twice as long as planned. **A person on screen says real words,** never a grunt or a mutter: the sound-effects model makes those, and they come out like an animal. Record short words one at a time, so each lands on its beat and the jaw follows it.

## Levels

One gain and a limiter to −14 LUFS and −1.5 dBTP. Encoding adds to the peaks, so meter the finished `.mp4` too (`ffmpeg -i <file> -af ebur128=peak=true -f null -`). When it peaks over −1 dBTP, lower `ceiling` in the film's `sound.json` (−1.7 dB by default) by as much, and mix again. Music steps back under a voice (`duck`). When a mix sounds harsh, lower the biggest hits before the music: a quieter band only pushes the hits into the limiter.
