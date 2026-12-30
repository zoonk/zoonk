# Learn and All stages

The home, where a learner starts their next lesson, and the whole plan behind it. The other templates are in [page templates](app-pages.md).

## Learn

`HomeScreen` is the home: where the learner is, and one lesson to start. From the top: the road (`Road`), the stage's name with "All stages", the cover, the stage's other lessons, then a short list. Under `lg` the cover's picture runs edge to edge; the road's line does too, and everything else shares the page's one left and right edge. Where the cover has room its picture sits beside its words, and the column is centered under a road that fills the page.

- **The cover** (`NextCover`) is what comes next: its picture, its name, one line and its one button, which sits under it and never in the bottom bar. The line keeps the room of two, so the button never moves from one day to the next. The button says Start, Continue or, for the Trickster, Fight; Skip sits beside it for a mock, an essay, a test and the Review. A thin line on the picture's lower edge is how far a lesson under way is, the page's only progress bar. A held lesson keeps its place with its picture uncolored.
- **What the cover can be instead** (core's `cover`): the exam's eve and day, with the checklist behind its button; after the exam, Keep studying beside Add result; new lessons still being written; a finished goal's next level, with the fights still to win as rows under it, or, without one, the first of those fights over "New goal".
- **A mark on the road opens what it is** (`getPlaceHref`, which All stages' rows use too): a number its stage, the Trickster his intro or his result. A call can't be pressed there, since while it's next it's the cover right under it. Once every lesson is done the buddy stands right beside the flag, a fight still to win or not.
- **The stage's lessons** follow in path order, then the finished ones in color with a check. They stay in sight whatever comes first: a mock or a Review never hides them.
- **The short list** always keeps one order, so nothing moves when a row leaves: a decision the plan needs, the missions (the first ones while they last, then the day's three), one's own page while it isn't finished or skipped, then one more at most (core's `quiet`): the day's mistakes, a lesson that came back, words to say again or the free lessons left. All of them are rows, never a card between them: a decision's row opens its sheet. A decision the learner touched stays for the visit, so they see what their answer did. Where the aside shows, it holds the missions in full, one's own page and the week, which counts only the selected goal; where it doesn't show, the week is in All stages' "…".
- **Another stage** opens at its own address from its number on the road or from All stages: its number is outlined, the buddy stays where the learner is, its lessons are rows that start, and "Back to Stage 11" returns ("Back to Learn" once the goal is finished). It has no cover, since nothing in it is next. It belongs to its goal, so switching goals lands on the new one's own Learn.
- Coming back after days away shows this same screen: nothing on it reports time left, a pace, a rest day or lessons from earlier days. An exam's last 30 days are a count under the road's flag.
- The reminder's ask is never here: it is the week's screen after the first finished lesson ([study loop](study-loop.md#a-tasks-end-is-a-story)). A learner or visitor without a goal gets the start form in Learn's place, and a plan still being made shows its first lesson as the cover, with the wait under it. A paused goal and one still in setup keep "All stages", where a goal is renamed, paused or archived.

## All stages

`/plan`, a pushed page from Learn at every size: the whole plan down one line to the goal's flag (`StageList`), numbers, names and pictures, with the Trickster or a call between groups.

- **Its title is in its bar** (`LearnPageBar`'s `heading`): the way back as a chevron, the goal's name and its number, "Adjust plan" and "…". Nothing goes between the bar and the line, so the page starts at the stages.
- **It opens at the learner's row,** which stands out in bold on a soft blue tint, before the first paint and on every new visit; going back finds the list where they left it (`useOpensHere`).
- **A stage opens on Learn**, a fight its intro, and a call Learn while it's next; any other call opens nothing. Neighbors that share a name and are all ahead or all done are one row, with one long mark from the first number to the last (core's `toStageRows`), so a name never shows twice in a row. A fight or a call splits them, and a stage under way keeps its own row.
- **An exam's subjects, or a plan's modules, are tabs that stay under the bar,** each with its share. One shows only its stages; pressed again, it leads on to its own page, which its chevron says. A subject the plan leaves out leads straight to its page.
- **What the plan asks or tells the learner now sits on the line, over their row** (new lessons on their way, a choice the exam leaves open, a change to undo). Past the flag, it's the next level and the certificate.
- **Everything else about the plan is behind the "…":** an active goal's week, its chapters or units, the exam and its date, skipped lessons, the tests that skip what they know, certificates, sharing, and what acts on the goal. The number opens what it counts.
- An exam's preparation, its estimated score and its subjects side by side are on the exam's page, since they measure readiness, not how much of the plan is done.
