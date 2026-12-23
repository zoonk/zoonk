# Cardboard

![Cardboard](board.jpg)

## Idea

A tiny shop built on a cutting mat, from cardboard someone cut and painted by hand. The viewer follows the money as things they could pick up: notes in a drawer, a price on a tag, a line in a notebook.

## Look

- Corrugated board with its wave showing on every edge, paint that lets the brown through and one warm lamp. The mat is green, and the wall behind has the scene's color: sky, mustard, pink, cream, salmon, sand or teal.
- The colors are poster paint: red, yellow, green, blue, pink and cream. Green is money that came in, and red is money that went out.
- Words are Londrina Solid Black, as letters cut from board or on a tag with a punched hole. Regular is for a notebook's lines.
- Real app screens lie on a brown card.

## Motion and sound

- Twelve poses a second, and no piece is ever put back in quite the same place. Things drop in with a small bounce, people hop as they walk, and notes jump from one place to another.
- A scene opens as the two flaps of a box.
- Handmade groove at 120 BPM with a cardboard-box kick, finger snaps and a double bass. A thump when something lands, a drawer that rolls, bank notes, and paper for the words.

## Watch out

- Money the viewer has to follow is always the same object. A sale that wasn't paid yet never looks like a note in the drawer.
- A note stands for a round amount, so a pile can be counted at a glance. Say on screen when the figures are made up or leave something out, such as taxes.
- Notes are plain cards with a number. Never draw a real one.
- Words over the model need a tag or thick letters. Keep them on the wall or the mat, off the shop.

## Making one

Every scene makes a `Model`, adds pieces and calls `draw`, then writes over it. `shop` has a sign, a door and a drawer that slides out, and without its `front` it shows the inside. `person`, `money`, `notebook` and `calendar` are ready, and `till` is the drawer alone. For anything else, `Board` cuts a `sheet` from an outline or makes a `carton`, and `model.card` and `model.write` put words on it. `dropped`, `hop`, `walking` and `nudged` say where a piece is at any moment. Give what changes a name that changes too, since `add` and `write` keep a piece by its name. Words and things that drop make their own sound, and a scene adds the others with `cue`: `drawer`, `open`, `note`, `write`, `line`, `slide` or `tear`.
