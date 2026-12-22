# Start anywhere

![Start anywhere](board.jpg)

## Idea

"OK, but what is a variable?" is one red dot. Pull back and the page it's written on is one star in a sky of everything you could learn. A red line runs through that sky to a black hole: your plan. Dive back and the dot opens into a real lesson. Then other stars light up, each another place to start, and the whole sky falls into the full stop of "Start anywhere."

## Look

- An old star atlas: ivory paper, dark blue ink, thin rings and a dial for a rim. Between the pages is night: cream stars on deep blue, with constellations that turn out to be things people learn.
- **Red is the learner, and nothing else is ever red.** The dot is the question, the typing cursor, the fingertip in every lesson and the last full stop.
- The app fills a round window as large as the frame allows: 800 px of radius on the wide cut, and on the vertical one a horizon that runs off three sides. Its pieces are shown at two and a half to three times their size.
- Geist in sentence case. A constellation's name is at least 36 px on the vertical cut.

## Motion and sound

- One camera that never cuts, at 60 frames a second and 120 BPM. It leaves slowly, rushes, and stops dead on a beat.
- The path lights one stop a beat, each a note higher. A lesson's right answer sweeps the window's rim in red.
- A held violin note, a crescendo that lands with the whole sky, a full orchestra to the black hole, then marimba and plucked strings for the lessons. The last chord brings the first note back.

## Covers

A course (a variable to black holes), a language (a taxi) and an exam (a curve the learner drags). Between them the camera goes back to the sky, and the next star lights up with its name before the dive. Without that look at the sky, viewers took the change of subject for a mistake.

## Watch out

- The question is read in the first second, so it fills the frame and its neighbors appear around it while it's still there.
- Neighbors on the map are true neighbors, and every label is something Zoonk teaches: "Music theory", never "Guitar". People pause and check.
- An exam lesson has to be on that exam. The SAT has compound growth and no physics, while the Enem has both.
- Three slow taps beat seven quick ones, and an answer that isn't seen being given looks like a skipped step.
- Show only what there's time to read: "Correct!" without its explanation.
- Near stars smear into dashes when the camera flies sideways. A streak tapers to a point, and the faster it goes, the thinner and dimmer it is.

## Making one

`scripts/marketing/film/start-anywhere/` has the sky (`sky.mts`), the camera (`camera.mts`: places to be at on a beat, and the flight between them), the constellations (`figures.mts`) and the window (`lens.mts`). `films/start-anywhere/` has this film's map, path and lessons, with every moment in `beats.mts`. Everything on the map is one SVG a frame, so any frame can be drawn alone. Stars are seeded, as many at each distance as at the next, and each floats above or below the map, which gives the pull-back its depth.
