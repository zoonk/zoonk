# Cards

The pictures of an [engineering post](../../zoonk-social-post/references/engineering-posts.md), one for each step of its story. All are 1600×1400: X shows a post's pictures as a row and crops any wider than about 1.18:1. Copy a sample to start one, outside the repo:

- **A numbers card** shows one measured result: a before and an after per item, the few other numbers that matter, and how they were measured. [`next-16-5.js`](../numbers/next-16-5.js) is the Next.js 16.5 upgrade.
- **A code card** shows a few lines: the cause, the fix, or a check's output. [`pipefail.js`](../numbers/pipefail.js) is a pipe that hides a failing test.

A moment in the app is a [social picture](../../zoonk-social-post/references/pictures.md) instead.

## The look

1. **A mono kicker naming what changed** (`Next.js <b>16.4.6 → 16.5.0</b>`), then **the headline** in one plain phrase. A code card's says what the reader learns ("The fix: end the rule in a class"). A chart's names what was measured and by how much, such as "Production builds, up to 41% faster". Name what a person does or waits for ("Searching long documents"), not the inner step that changed ("Splitting texts into sections"). Two sentences that build up to the number ("We stopped X. Y became Z.") read as a slogan; how it was done goes in the post, or on its own code card.
2. **One chart or one panel of code.** The chart is a pair of thin bars per item on one axis from zero, the before in a quiet grey, the after in the text color, each value at its bar's end and the change at the row's right. The card computes the change from the raw numbers, so give it unrounded medians. The code is the code that was run, a few short lines, with a color only on the part to look at (`bad`, `good`) and its comments `quiet`.
3. **Up to three numbers under it:** the strongest other results, each with what it measures in plain words. None is fine; the chart or the code then takes the room.
4. **The method in the footer** of a card with numbers: what ran, how many times, on what, in a line or two, so nobody reads it as a general benchmark. The card puts zoonk.com and the logo in the corner.
5. **Names a stranger knows:** "Web app", not the repository's name for it.

**Always black,** with no light version. The chart's two greys are emphasis, not identities, so every bar carries its value and the legend names both series.

## Making one

1. **Measure or run it first.** For a chart: same code on both sides, the two versions alternated so machine load hits both alike, several runs each and the median. Keep the raw runs: the card's numbers must come from them. A code card shows code you ran ([prove it](../../zoonk-social-post/references/engineering-posts.md#prove-it-before-you-write-it)).
2. **Write the data file:** `name`, `unit`, `digits`, `rows` (`key`, `before`, `after`) and `copy` per language (`kicker`, `title`, `chart`, `rows` labels by key, `series` (the two legend labels), `stats` as `{ value, what }` written as they print in that language, `foot`). A code card has `code` in its `copy` instead of `chart`, `rows` and `series`. Bar values print in each language's format on their own. A row that starts at 0 has no percent change, and the render refuses it.
3. **Render** every card of the post, in every language it goes out in:

```sh
node .agents/skills/zoonk-video/numbers/render.mjs --card <data file> --card <another> --out <dir>   # <dir>/<lang>/<name>.png
```

Narrow a try with `--langs en`. Each card renders at 2× and is reduced to its exact size; `<dir>/check/` holds a 400 px copy of each.

## Checking

- The render fails, with nothing saved, when a block's words overflow it, anything reaches past the card's margins, or the chart, the code or the numbers run into the footer. Cut rows or words before shrinking the type.
- Look at every card at full size and at 400 px, in both languages: the headline, the changes and the big numbers must read in the feed; bar values may not.
- Every number against its measurement, every claim scoped to what was measured, no English in a Portuguese card.
