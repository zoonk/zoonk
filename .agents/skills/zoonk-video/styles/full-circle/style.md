# Full circle

![Full circle](board.jpg)

**Used by:** `scripts/marketing/film/films/full-circle/`. Its kit is `scripts/marketing/film/full-circle/`.

## Idea

"Everything you've ever wanted to learn is right in front of you." Every cut keeps one circle in the same place at the same size: a cup of coffee, an astrolabe, an eye, the moon, a lesson, the microphone in a call. Then each object becomes its lesson, and the last two circles become the "oo" in Zoonk.

## Look

- Real photos from straight above, each object on its own surface: blue linen, yellow cotton, dark wood, red gingham, green metal. No two neighbors share one, and an object and its phone always do.
- One hard sun from the upper left. Every object throws its shadow the same way, longer when it's taller. Bright and saturated: when it feels like dusk, it's too dark.
- The circle has a radius of 410 px. Its center is the middle of the wide frame, and (540, 1120) on the vertical one, which leaves room for the words above it.
- White words at one size, bottom left on the wide cut, that build the sentence across the film.

## Motion and sound

- Hard match cuts at 120 BPM that speed up from one a second to four, into the app at eight seconds. Near the end, thirteen subjects run past at four and then six a second and stop on the eye. That run comes last because by then the app has earned "Learn anything."
- Inside each picture something moves: the label spins, the pupil opens, a quarter of the pizza leaves, a plane crosses the moon.
- **Each lesson opens on the app's own circle,** filling the film's circle, and pulls back to the phone. "From a record" cuts to the C on a keyboard, "From a slice" to the answer's button, "From a coin" to the microphone.
- Each object brings its own sound on the beat, over a warm groove.

## Covers

A language is the call's microphone, an exam is the answer's button after a slice of 25%, and any subject Zoonk teaches has something round: a compass, a petri dish, a coin, a dome, a planet, a page of an old astronomy book.

## Watch out

- **The photos decide the film.** Museums (the Met, Cleveland), NASA and Wikimedia Commons have sharp ones, free to use. A 4K frame needs about 1,600 px across the circle. Change the list of objects to fit the great pictures.
- **Prefer CC0.** A CC BY photo has to be credited in every post, short captions included. NASA's need a credit too.
- **Only subjects the app teaches** belong in the run: no instrument, dish or craft.
- One wooden table under everything looks pasted, and turns the film brown.
- A screen has to be full. Capture it on a viewport as short as the part you show, so its own bottom bar comes into the frame.
- Nothing dark crosses words, a screen or the name. The light from the window goes under them.
- Words over a busy photo take a little soft shade.
- The pairing has to be literal. A coffee before a call about rent confused viewers, and a coin before asking the price didn't.
- "Two circles" only reads as the logo when both keep the letters' size and spacing.

## Making one

`table.mts` holds the circle, the pictures and the light, and `phone.mts` the phone that pulls back from a circle on its screen. `screens.mts` measures those circles in the app by `data-slot` and captures each one large.

The prepared pictures are too heavy for the repo, so they travel with the film, like its sound: ask the user for its `pictures/` folder and put it in the assets folder as `photos/`. `photos.json` has every source and license. For a new object, find its edge, move it onto the circle at twice the stage's size (one and a half times for the vertical cut), and lay it on a [Poly Haven](https://polyhaven.com/textures) surface lit from the same side. The scripts that did it are in `pictures/prepare/`.

References: [Nike, You Can't Stop Us](https://www.youtube.com/watch?v=pcXTnyCmQbg), [Claude, Keep thinking](https://www.youtube.com/watch?v=oYTDHC3gqug).
