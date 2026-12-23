# One thing leads to another

![One thing leads to another](board.jpg)

## Idea

You press one button and one thing leads to another. A brass finger taps "Build my plan" on a phone, a steel ball rolls, and every machine it passes is something to learn: dominoes marked with years, a glass funnel, a balance, piano hammers, a tape deck that speaks, a number lock that opens on the right answer. At the end the camera looks back down the table and it was one path all along.

## Look

- Birch, satin brass, steel and clear glass in hard, low afternoon sun, with crisp window shadows, cool shade and one cobalt part in every frame. A single orange-brown means the brass and wood are too saturated.
- Close: the machine fills the frame and the ball is large. Bare wall reads as a render, so glass, coils and posts stand behind each machine, out of focus. The funnel is the exception: only lit wall behind it, or the ball gets lost.
- Real proportions. A 2 cm ball, and hammers that match a photo of a grand's action.
- One label per machine in white Geist, at the bottom on the wide cut and at the top on the vertical one, never where the ball passes behind it.

## Motion and sound

- One camera move with no cut, in 34 seconds. It tracks the ball, so the ball stays sharp under a 108-degree shutter.
- Every hit lands on a beat at 120 BPM. The track's dry clicks slip in under the funnel, its strings come after the last hammer, and the band enters on the right answer.
- Sounds are recordings, shaped by the ball's own speed: synthesized rolling, dominoes and notes were the first thing viewers called fake. "Shrill" can sit lower than it sounds: here it was glass ringing near 1.3 kHz, so look at the spectrum before cutting. Let the rolling step back under a voice.

## Covers

Each machine is a subject and each phone shows the app doing the same thing at the same moment: the app's balance turns from "≠" to "=" as the brass one comes level, a call fills in as the tape plays, the exam gets its tick as the lock reaches 25%. A phone sleeps until the ball reaches it.

## Watch out

- **The app comes first and stays in the machine.** Hold each screen until it's read, and change it only once the camera has settled: viewers missed a change made half a second early.
- Show every hand-off. The ball that lands stays in the pan and another is let go, so the frame has to hold both.
- The funnel feels slow after three and a half seconds.
- Nothing may suggest Zoonk teaches what it doesn't, such as playing an instrument: "Music" is strings and notes.
- Light that suits one machine can shade the next. Look at every machine at full quality before the long render.

## Making one

`scripts/marketing/film/chain-reaction/` builds and renders the machine in Blender with no scene file. `run.py` works out where every part is from equations, `machines.py` builds the parts, `shots.py` stages the camera, the focus and the cover for each shape, `light.py` and `looks.py` hold the sun and the materials, and `sounds.py` shapes a recording by a part's motion. Time decides the slopes: say when the ball has to arrive and the rail follows. `films/chain-reaction/` has this film's words, screens and `cues.py`, which writes its score from the run.

Blender comes with its own Python. `join.py`, `cues.py` and `sound.py` need one with `numpy`, `scipy` and `pillow`. Put what `textures.json` lists in `<work>/textures`: each ambientCG set unzipped into a folder of its name (2K JPG), and the Poly Haven files beside them (4K). All are CC0 and stay outside the repository.

```sh
film=$PWD/scripts/marketing/film work=<folder outside the repo>
machine() { pnpm dev:render blender --background --factory-startup --python $film/chain-reaction/build.py -- --assets $work/assets "$@"; }

# 1. The phones' screens, with the studio running, then the whole run in grey: two minutes. Settle time and framing here.
node $film/films/chain-reaction/screens.mts http://localhost:5199 $work/assets
machine --cut wide --out $work/grey/wide

# 2. A few stills, under a second each. Look at every machine, in both shapes.
machine --look final --textures $work/textures --cut wide --frames 24,204,350 --samples 24 --out $work/stills/wide

# 3. The frames, for each cut (tall is --size 1920): the machine once with its screens dark, then the screens per language.
machine --look final --textures $work/textures --cut wide --size 3200 --resume --out $work/frames/wide/machine
machine --look screens --lang en --cut wide --size 3200 --resume --out $work/frames/wide/en

# 4. Both as one picture, in the folder the film reads: <assets>/<language>/<cut>.
python $film/chain-reaction/join.py $work/frames/wide/machine $work/frames/wide/en $work/assets/en/wide

# 5. The cover of each cut, one picture for every language.
machine --cover --look final --textures $work/textures --cut wide --size 3840 --samples 256 --out $work/assets

# 6. The sound: the clips, then the score and the clips made from the run, then the mix.
pnpm --filter studio film:sound chain-reaction $work/audio
python $film/films/chain-reaction/cues.py $work/audio
python $film/sound.py chain-reaction en $work/audio $work/mix-en.wav

# 7. The film.
pnpm --filter studio film:render --film chain-reaction --lang en --cut wide --assets $work/assets --audio $work/mix-en.wav --out $work/en-wide.mp4
```

- `join.py` adds the screens as light, which keeps white white and lets one machine serve every language. It stops when either folder lacks a frame.
- `--resume` lets a long render stop and go on. It keeps what's in the folder, so after changing a capture, a time or the scene, render that whole stretch again without it (`--frames 508:616`) and join it again. Half a stretch changes its words in the middle of a shot.
- Before the long render, look at every 48th frame at full quality (`--every 48`, into a folder of its own).
- Generated clips are never the same twice, so start from the film's own `sound/` folder when there is one.

Reference: Honda, "The Cog".
