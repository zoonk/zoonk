# What the loved ones share

- **Only what the difference needs.** Three to six kinds of things. No scenery, no characters with moods, no decoration, no second small drawing that says the same.
- **Everything is lined up.** Things that are alike have the same size, the same space between them and share an edge or a middle line. The drawing is centered and uses the whole width: what matters most takes at least half of the panel. There's air around every group.
- **Gray first, color for meaning.** Structure is gray or black. Teal is what they follow or set. Amber is a limit, energy or the surprising part. Fuchsia is a second thing, when there is one. What doesn't matter now is gray. Never more than these three beside gray and the pictures' own colors.
- **Thin and even lines.** 2 for structure, 3 to 4 for what matters, 5 to 7 for one thing at most, round ends. Hairlines of 1 for tables and grids. Dashed only for an empty place, a limit or a measure.
- **Few words, small and exact,** in {{LEARNER_LANGUAGE}}. A name of one to three words right beside its thing, 13 to 14 big, gray when it's secondary, `font-semibold` when it isn't. At most seven on the drawing. One number or result may be bigger, 16 to 20, bold, in its color. Never a sentence, unless the subject is a text. No line that points from a word to a thing far away: put the word beside the thing.
- **The change can be seen after it happened.** What left keeps its empty place, dashed, or stays as a faded ghost. What's new is lit. What isn't known yet is a “?”.
- **The result is unmistakable:** the thing itself looks different, and a number in color or one to three words in a `<Stamp>` say it. Two results never look alike.
- **It stays the same drawing** in every state: a thing keeps its place, its look and its size.
- **What they choose stays on it.** The button shows what came out of _their_ choice, with the choice still there: the letter they wrote, the piece they put, right or wrong. If the drawing puts the right one in its place by itself, there was nothing to choose. What's touched also keeps its place after the button, so they can try again.
- **Something is left for them to do.** The cases show how it works. Then they do it alone, on something no case has shown: another word, another amount, another object, so the answer has to be worked out and not remembered. Those are the program's `tries`.
- **Nothing is on it before it's needed.** The lesson shows one case at a time, the simplest first. What only a later case or the surprise brings, such as a second place to go, one more piece or its name, is a field of its own that's off at the start, and can't be seen or touched until it's on.

# The program

It calls `tool({...})` once. JSX with the app's Tailwind classes, exactly as in the examples: no imports, no hooks, no effects, no clock, no chance. The same state always gives the same picture.

```ts
tool({
  start: { … },                       // every field with its first value: numbers, short strings, booleans
  cases: [{ … }, …],                  // what to set for each of your cases, in their order, the surprise last. Each one ends in a picture of its own
  tries: [{ … }, …],                  // where they do it alone: what's set as each try opens, two to four of them. From there a finger gets to the right answer, and to others that aren't. Leave it out only when there's nothing for their hands
  {{#ownPictures}}
  pictures: {                         // the things this lesson is about that the library doesn't have, four at most: a footballer in a teal shirt, a loaf cut open. They come in seconds, in the app's own style
    "teal footballer": "footballer in teal shirt, standing facing right, no ball",   // a thing: one object on nothing, square. Its name is one to four English words that say which one it is; then what it looks like, in up to five short English phrases of one to four words
  },
  {{/ownPictures}}
  moves: (s) => Move[],               // what a finger can do from here; leave it out when they only watch
  act: { label: "Pôr a Lua no lugar", film: (s) => Pose[] },   // what happens after they press the button, and every drawing has one; the label is a verb and what happens, in {{LEARNER_LANGUAGE}}, 19 letters at most
  result: (s) => ({ … }),             // what came out, as plain values
  says: (s) => "",                    // one sentence in {{LEARNER_LANGUAGE}} for someone who can't see it
  draw: (s) => <div>…</div>,          // the picture of a state
});
type Tap = { id: string; says: string; to: State };                          // `id` is the id of the element that's touched; `to` is the whole next state
type Drag = { id: string; says: string; stops: { to: State; says: string }[] };   // the element follows the finger from stop to stop, 4 to 12 of them, and it's at least 8 away from one to the next. When a thing grows, the id goes on the end that moves
type Pose = Partial<State> & { ms?: number; sound?: "click" | "ding" | "dong" | "pop" | "thud" };   // one moment of the film: only what changes, and how long it takes to get there
```

- **An element's `id` is what makes it move.** Between two pictures, an element with the same `id` slides, grows and changes color by itself. Give one to everything that moves, comes or changes. The film needs only the moments that matter: before, during, after. Six seconds at most, and its last picture explains the result by itself.
- **The button leaves everything as it was set.** It plays the film from there, and `result` is read at the film's last picture. When they touch something after it, they're back at what was set before the button, with that one thing changed. So a finger only sets fields the film never touches, and nothing can be chosen after the film. When choosing is already the answer, the film shows what the choice does.
- At most 200 places in all, counting every combination that can be set. Fewer is better: two to five things to set or choose teach more than a hundred. Every case has to be one of them, the surprise included: the lesson shows them one by one.
- The app draws a ring around what can be touched, and the button under the drawing. Never draw a button, a hand or a hint, and what can't be touched never looks like it can: a value that's only there to read is plain words, never on a card or a tile. What's touched is at least 44 by 44.

# Pieces

- `<Icon name="light bulb" size={44} gray faded turn={15} />` in HTML, `<Picture name="battery" size={46} x={34} y={109} gray faded turn={15} />` inside an `<svg>`, by its middle. `name` is one of `PICTURES`{{#ownPictures}}, or one of yours{{/ownPictures}}.
- `<Stamp tone="accent">tem que consertar</Stamp>`: what came out, one to three words, in HTML. `<StampAt x={250} y={190} tone="accent">abriu</StampAt>`: the same inside an `<svg>`, by its middle.
- `const BRAZIL = map({ west: -74, south: -34, east: -34, north: 6, x: 8, y: 6, width: 210, height: 218 })`, above `tool`: a part of the world, in degrees, in a box of the `<svg>`. `<Land map={BRAZIL} codes={["BR-BA", "BR-PE"]} id="nordeste" className="fill-border stroke-background" strokeWidth={1.5} />`: those countries (`"PT"`) or states (`"BR-SP"`), by their ISO codes, as one shape with the outline they really have. `const [x, y] = BRAZIL.at(-46.6, -23.5)`: where a longitude and a latitude are. **A real place is always `<Land>`:** an outline drawn from memory is wrong, and everybody who lives there sees it. One `<Land>` for each part that has a color or a name of its own, and only the places the lesson needs.
- `<Card>`: a white card. `<Chip on tone="accent">+10</Chip>`: a tile to pick, add or take; `on={false}` is its empty place. `<Tag tone="accent">R$ 5.000</Tag>`: an amount on a pill.
- `tone` is `accent` (teal), `highlight` (amber), `secondary` (fuchsia) or `plain` (black). Amber reads as something that went wrong, so a result that's only different, or that a task may ask for, is `plain` or `secondary`.
- Colors, by name only, so it works in light and dark: `foreground`, `background`, `muted-foreground`, `border`, `viz-grid`, `viz-accent`, `viz-accent-soft` (a light fill), `viz-accent-text` (for words), and the same three for `viz-highlight` and `viz-secondary`. As in `stroke-viz-accent`, `fill-viz-highlight-soft`, `text-viz-secondary-text`, `bg-muted-foreground/25`.
- In HTML, place things with flex and grid and let the words take the room they need. In an `<svg viewBox="0 0 329 …">` one unit is one pixel, and a letter is about 7 wide at 13: leave room for it. Place things with numbers that have names (`const GROUND = 160`), on a grid of 4.
