# Squared paper

![Squared paper](board.jpg)

## Idea

A page of squared paper, where everything is painted one square at a time. A number is that many squares, so the viewer sees the sum instead of believing it.

## Look

- White paper with a pale blue grid, or a whole page painted in one bright color (blue, pink, yellow, green, purple, orange). Every square is a little lighter or darker than the next.
- Short words and numbers are pixel letters in capitals, in Silkscreen. Anything longer is Geist at 800.
- Real app screens lie on top, on white cards with a dark edge.

## Motion and sound

- Squares pop in one after the other, and a scene opens as squares spreading from the top left corner.
- On a screen, a pixel hand taps, a ring marks the option, and small squares highlight the words.
- A guess is a row of squares that empties. `drain` empties a whole page, for time running out.
- Bouncy pop funk at 120 BPM, with soft rising pops and mouse clicks.

## Watch out

- One idea on the page at a time. Pixel letters are wide: keep them under ten characters a line.
- A screen shows the app as it is today, from the site's pictures. Never draw one, and never change what it says.
- When squares stand for an amount, their number is the real one.

## Making one

Every scene starts with `page`, and the video's first one with `first=True`. `fill` paints a `block`, a `drawing` typed as text, or an `icon`, and `pixels` paints words. `say` and `label` are for longer lines. Inside `with Screen(...)`, `ring` and `highlight` take the picture's own coordinates, 1080 across. The pictures come from the site: `pnpm site-pictures:pull`.
