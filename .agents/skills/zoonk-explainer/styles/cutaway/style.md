# Cutaway

![Cutaway](board.jpg)

## Idea

A thing the viewer knows is cut in half, and the explanation is what they see inside: what moves, what pushes and what everyone gets wrong. The cut face is always the same red, so the eye goes to it.

## Look

- Solid 3D shapes on a backdrop of one color, with no horizon and one soft shadow. Each scene has its own color: yellow, sky, pink, cream, mint, lilac, cobalt or night.
- The cut face is red with thin stripes. The rest is off-white, so the inside stands out.
- Words are Bricolage Grotesque at 800, flat over the picture. A thin line joins a name to its part.
- Real app screens lie on white cards.

## Motion and sound

- The saw goes through, the front half drops away and the camera comes round to the inside.
- Air and water are threads with beads that ride them, so the viewer sees which part is faster. Forces are solid arrows that shoot out.
- A scene ends with its last frame cut in two by a red line, and the halves slide apart.
- Playful groove at 118 BPM with plucks and finger snaps. A saw, a blade between scenes, and small round pops for words.

## Watch out

- When a flow is the point of the scene, calculate it with its real equation. Viewers believe what they see.
- Check the usual explanation at a serious source first. The best video here is the one that shows why it's wrong.
- One object at a time, in the middle, turned slowly or not at all.
- A name goes on a card, with `back`, when threads run behind it.

## Making one

Every scene makes a `Stage`, adds shapes and calls `draw`, then writes over it. `Mesh` builds a shape: `turned` is a lathe, `half` is the same shape cut open, and `surface` takes any grid of points. `add` keeps a shape that doesn't change, and `once` takes one made for that frame. `sawn` moves the front half away, `flow` runs a thread along a path, `push` shoots an arrow, and `stage.on_screen` says where a `label` should point. `curve` smooths a few points into a profile or a path. A scene adds its own sound with `cue`: `wind`, `turn` or `line`.
