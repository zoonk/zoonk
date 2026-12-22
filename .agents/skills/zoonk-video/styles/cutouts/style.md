# Cutouts

![Cutouts](board.jpg)

**Used by:** the 2.0 launch film, `scripts/marketing/film/films/zoonk-2/`. Its kit is `scripts/marketing/film/cutouts/`.

## Idea

Everything worth knowing, cut out of old magazines and museum books and thrown on one table with the app. Each scene is a setup and a turn: "Ada Lovelace coded without a computer. You have Wi-Fi."

## Look

- Black-and-white photos with hard contrast and a white cut edge: statues, paintings, instruments, NASA pictures. Color comes only from the paper and the app.
- Flat torn paper in cobalt, orange, yellow, black and cream. One or two per scene, and neighbors differ.
- Geist at weight 800, set tight and huge. No second typeface.
- The app's real pieces, cut out and tilted a degree or two like everything else, so they belong to the scene.

## Motion and sound

- 24 frames a second at 120 BPM. Paper is slapped down or slid in over five or six frames, overshoots and settles, then twitches four times a beat. No smooth easing and no motion blur.
- Photos move in parts, like old cut-paper animation: a jaw drops, a grin splits along the teeth, a handset jumps off its cradle.
- A new sheet of paper slides over the last scene. Something heavy landing knocks the whole table.
- A dry 1970s drum break with real paper, metal and bells on top.

## Covers

A course (light, a chord, SQL), an exam (the gauntlet and "Final answer."), a language (the landlord call), anything (the pile).

## Watch out

- The jokes carry it, so a weak line sinks its scene. Write five for every one you keep, and write them again in Portuguese.
- Only public-domain, CC0 and NASA photos, listed in `photos.json` with their credit. Museum open-access collections (Cleveland, Getty) have the best ones. NASA's need a credit wherever the film is posted, and never its logo or an astronaut. Never a living person's face, and no private person's belongings with a story behind them.
- A dead historical figure appears as an artwork showed them, never doing something they wouldn't have.

## Making one

`photo`, `screen`, `torn` and `turn` in `paper.mts` place and move paper, `print` in `words.mts` sets the lines, and `puppets.mts` has the cutouts that move in parts. To add a photo, remove its background with any tool, then `node scripts/marketing/film/cutouts/cutout.mts <transparent.png> <name>`.
