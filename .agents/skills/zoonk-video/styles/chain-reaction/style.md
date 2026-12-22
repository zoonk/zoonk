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
- Sounds are recordings, shaped by the ball's own speed: synthesized rolling, dominoes and notes were the first thing viewers called fake. Ease 3 to 6 kHz on anything steel, and let the rolling step back under a voice.

## Covers

Each machine is a subject and each phone shows the app doing the same thing at the same moment: the app's balance turns from "≠" to "=" as the brass one comes level, a call fills in as the tape plays, the exam gets its tick as the lock reaches 25%. A phone sleeps until the ball reaches it.

## Watch out

- **The app comes first and stays in the machine.** Hold each screen until it's read, and change it only once the camera has settled: viewers missed a change made half a second early.
- Show every hand-off. The ball that lands stays in the pan and another is let go, so the frame has to hold both.
- The funnel feels slow after three and a half seconds.
- Nothing may suggest Zoonk teaches what it doesn't, such as playing an instrument: "Music" is strings and notes.
- Light that suits one machine can shade the next. Look at every machine at full quality before the long render.

## Making one

`scripts/marketing/film/chain-reaction/` builds and renders the machine in Blender with no scene file: `run.py` works out where every part is from equations, `machines.py` builds the parts, `shots.py` stages the camera and focus for each shape, `light.py` and `looks.py` hold the sun and the materials, and `cues.py` takes the sound's times from the run. Time decides the slopes: say when the ball has to arrive and the rail follows.

1. **Block it in grey** (`build.py --look grey`): the whole run renders in two minutes. Settle time and framing here.
2. **Look at stills** (`--look final --frames 0,204 --size 960 --samples 24`): under a second each.
3. **Render two passes** with `--resume`, so a long one can stop and go on: `final` for the machine with its screens dark, and `screens` for the phones alone, once per language. `join.py` adds one to the other as light, which keeps white white and lets one machine serve every language.
4. **Lay words and sound over it** as `films/chain-reaction/`, which draws the joined frames as one picture. After changing a capture or a time, render that screen's whole stretch again, or its words change in the middle of a shot.

Textures and the room's light are CC0 and stay outside the repository, listed in `textures.json`.

Reference: Honda, "The Cog".
