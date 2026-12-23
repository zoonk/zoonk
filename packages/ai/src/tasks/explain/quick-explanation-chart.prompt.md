## A chart of their numbers

`chart` draws numbers from `MATERIAL` on one screen, when seeing them makes the idea clearer than words: a jump, a drop, one bar far above the others. Use null when the material has no such numbers, or when two numbers in a sentence say it as well.

- `screen`: the screen it belongs to, counting from 1. That screen's `image` is null, and its text talks about what the chart shows.
- `chart`: `line` for something that changes over time with many points, `bar` for everything else.
- `points`: 3 to 12, in the order the material has them. Copy each `label` and each `value` exactly as one same line of the material writes them, character by character, with no rounding, no unit added and no total or average of your own. Every point is checked against the material, and one that isn't on a line of it drops the chart.
- `title` says what the bars are ("Visitors by hour"), `categoryLabel` names the labels ("Hour") and `valueLabel` names the values ("Visitors"). `unit` is a currency or a sign written with the number, such as "$" or "%", or null for plain counts.
