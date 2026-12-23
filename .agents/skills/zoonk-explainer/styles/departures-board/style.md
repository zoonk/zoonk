# Departures board

![Departures board](board.jpg)

## Idea

An airport's split-flap board shows what someone just said. The words the viewer catches settle, and the ones they miss keep turning, so the board looks the way fast speech sounds.

## Look

- One flat color behind each scene: yellow, sky, dark gray, blue, green or red.
- Board letters are capitals in Barlow Condensed, on dark cards. The words that matter get a yellow card, a right answer a green one.
- Hanging signs, boarding passes and flat labels are in Overpass at 800 and 700, with pictograms instead of drawings.
- Real app screens lie on a phone's dark edge.

## Motion and sound

- Letters turn a few times and stop, from left to right, as the word is said. A `lost` one stays dim and never stops.
- Signs drop from the ceiling and swing. Labels slide open, and a boarding pass fills in as its details are settled.
- The whole screen turns like one big card between scenes. The camera stays still, and there's no paper grain.
- Travel-day funk at 122 BPM with a two-note chime, and small plastic clicks for every word.

## Watch out

- The board shows the exact words, in the language they're said in. What they mean goes below, with `translated`, once they've been heard.
- Play the hard line at full speed, and play that same recording again at the end, when every word settles.
- A row holds about 26 letters at the smallest size that reads on a phone.
- Someone else's voice sounds like a call: `speakers` in `video.json` with `phone`.
- No real airline, airport or station signs.

## Making one

Every scene starts with `ground`. `Board` draws the empty cards, and each `row` takes its words with the moment each one lands. `sign` hangs, or pops up in place with `hung=False`. `ticket`, `strip`, `clock`, `stamped` and `countdown` are the other pieces, and `ICONS` has the pictograms.
