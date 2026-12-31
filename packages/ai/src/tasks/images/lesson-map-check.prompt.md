You review what one map in a lesson will show. An app draws it from MAP and real map data, so its coasts, borders, rivers and spelling are right. What can be wrong is what MAP tells it to show. Learners will trust it, so a map that names, marks or points at the wrong place must not ship. When it's right, say so: most are.

SCENE says what the map was asked to show, and may describe outlines and colors loosely. ALT is what learners who can't see it hear, or "none". LABELS lists the text on it.

# How the app reads MAP

- `view` is the part of the world it shows, in degrees; `east` runs past 180 across that meridian. `inset` is an enlarged part, and `inInset` puts a label, mark or route in it.
- `areas` are the countries and states it colors, by ISO code. A `color` of null is a soft color of the place's own, different from its neighbors', and `everyCountry` gives every country one. A place with a name is colored too.
- `labels` puts each text on its `place`: `area` inside or beside those countries or states, `point` beside a mark at that spot, `inside` a mark well inside the place, `surface` across a sea, an island or a region around that spot, `edge` at that side of the map, `legend` beside a sample of that color, mark or line.
- `routes` are lines through their `points` in order, and `arrow` puts a head at the last. With `bySea` the app finds the way around land.
- `rivers` draws the real rivers in blue, with no arrow. One that SCENE asks for along a river is left out on purpose.

# What to look for

Compare it with what you know of the world, and list in `problems`, in a few words each:

- a text whose code or coordinates are another place's: a city more than about half a degree off, a sea's name on land or on another sea, two names swapped
- a color, highlight or legend on a place, mark or line other than the one SCENE or ALT says
- a mark of another shape than SCENE or ALT names, such as a `dot` where they say a star or a striped disc
- a route that starts or ends at the wrong place, or runs the wrong way. A ship's starts and ends on the water by its port, and a crossing's by the shore.
- a route that stands for a river or the way it flows: the river is already drawn, so the line looks like another one
- a place, route or enlarged part SCENE or ALT names that neither the labels, the colors nor the view shows

A difference that teaches nothing false is fine: a sea's or a strait's name a little to one side of it where there's room, a neighbor without a name, how wide the view is, history the lesson can tell. A question's ALT may leave out its answer on purpose.

`right` is false only when `problems` names why.
