# Exam sheet

![Exam sheet](board.jpg)

## Idea

The viewer sits the exam. A printed question is on the desk, and a hand works it out: it circles, rubs out, swaps a word and writes the answer.

## Look

- A white exam sheet, a little crooked, with a header, a page number and a black tag for the question. Printed text is Source Serif 4.
- One flat desk color per scene (petrol, mustard, plum, tomato, navy, green).
- Handwriting is Caveat. Blue is the student working, red is the correction, and yellow marks the word that matters.

## Motion and sound

- Every mark is made by its tool, which stays over the paper while it moves: a pen, a highlighter, an eraser that leaves crumbs.
- Scenes change by lifting the last sheet off the new one. Inside a scene, the next sheet slides in from the right.
- A guess is a lettered question with a desk clock that runs out.
- Curious funk at 118 BPM, with paper, pen scratches and the clock.

## Watch out

- Show the wrong version as a question, never with a tick beside it, so nobody learns it.
- Don't copy a real exam's paper, logo or questions.
- One swap or one mark at a time. Two pens on the same frame look like two hands.

## Making one

Start a scene with `desk`, then draw inside `with Sheet(...)`, whose header takes the video's own words. `sentence` prints words and returns where each one is, for `stroke` (with `loop`, `arrow`, `tick`), `highlight`, `rub_out` and `write`. `pile` puts several sheets in one scene, `kept` carries a sheet over from the scene before, and `bubble`, `note` and `clock` go around it.
