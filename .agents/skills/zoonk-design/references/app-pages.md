# Page templates

Every app page is one of these templates, built from the kit in `packages/learn/src/_components/` (`page.tsx`, `detail-page.tsx`, `list-group.tsx`) and the shell's `PageWithAside`, so learners always see where they are, what's on the page and where its main action is. A catalog page or a public page belongs to [the public site](public-site.md); a task is [a task](tasks.md); the buddy's tab is [a conversation](buddy.md).

## Tab root and section hub

Practice and the buddy; Settings and Statistics: `Page` > `PageHeader` with the page's name as its title (`PageTitle`), nothing over it, and at most one line under it (`PageSubtitle`). A tab root has no bar of its own, so its own actions end its title row in the small size (the buddy's "…"), and the main action is in the bottom bar. Learn is the one tab root drawn its own way:

- **Learn** (`HomeScreen`) is the home: where the learner is, and one lesson to start. From the top: the road (`Road`), the stage's name with "All stages", the cover, the stage's other lessons, then a short list. Under `lg` the cover's picture runs edge to edge; the road's line does too, and everything else shares the page's one left and right edge. Where the cover has room its picture sits beside its words, and the column is centered under a road that fills the page.
  - **The cover** (`NextCover`) is what comes next: its picture, its name, one line and its one button, which sits under it and never in the bottom bar. The line keeps the room of two, so the button never moves from one day to the next. The button says Start, Continue or, for the Trickster, Fight; Skip sits beside it for a mock, an essay, a test and the Review. A thin line on the picture's lower edge is how far a lesson under way is, the page's only progress bar. A held lesson keeps its place with its picture uncolored.
  - **What the cover can be instead** (core's `cover`): the exam's eve and day, with the checklist behind its button; after the exam, Keep studying beside Add result; new lessons still being written; a finished goal's next level, with the fights still to win as rows under it, or, without one, the first of those fights over "New goal".
  - **The stage's lessons** follow in path order, then the finished ones in color with a check. They stay in sight whatever comes first: a mock or a Review never hides them.
  - **The short list** always keeps one order, so nothing moves when a row leaves: a decision the plan needs, the missions (the first ones while they last, then the day's three), then one more at most (core's `quiet`): the day's mistakes, a lesson that came back, words to say again or the free lessons left. All of them are rows, never a card between them: a decision's row opens its sheet. A decision the learner touched stays for the visit, so they see what their answer did. Where the aside shows, it holds the missions in full and the week, which counts only the selected goal; a phone has no week here.
  - **Another stage** opens at its own address from its number on the road or from All stages: its number is outlined, the buddy stays where the learner is, its lessons are rows that start, and "Back to Stage 11" returns. It has no cover, since nothing in it is next.
  - Coming back after days away shows this same screen: nothing on it reports time left, a pace, a rest day or lessons from earlier days. An exam's last 30 days are a count under the road's flag.
  - The reminder's ask is never here: it is the week's screen after the first finished lesson ([study loop](study-loop.md#a-tasks-end-is-a-story)). A learner or visitor without a goal gets the start form in Learn's place, and a plan still being made shows its first lesson as the cover, with the wait under it.
- **Practice** is a plain list of what there is to go back over, each row with how much its page holds (a mock exam with its real length) and only when it applies. It's the one place the Mistakes notebook shows a count. On a computer the sidebar lists the same pages.

## All stages

`/plan`, a pushed page from Learn at every size: the whole plan down one line to the goal's flag (`StageList`), numbers, names and pictures, with the Trickster or a call between groups.

- **Its title is in its bar** (`LearnPageBar`'s `heading`): the way back as a chevron, the goal's name and its number, "Adjust plan" and "…". Nothing goes between the bar and the line, so the page starts at the stages.
- **It opens at the learner's row,** before the first paint and on every new visit; going back finds the list where they left it (`useOpensHere`).
- **A stage opens on Learn**, a fight its intro. Neighbors ahead that share a name are one row, with one long mark from the first number to the last (core's `toStageRows`), so a name never shows twice in a row. A fight or a call splits them, and a stage the learner began keeps its own row.
- **An exam's subjects, or a plan's modules, are tabs that stay under the bar,** each with its share. One shows only its stages; pressed again, it leads on to its own page, which its chevron says. A subject the plan leaves out leads straight to its page.
- **What the plan asks or tells the learner now sits on the line, over their row** (new lessons on their way, a choice the exam leaves open, a change to undo). Past the flag, it's the next level and the certificate.
- **Everything else about the plan is behind the "…":** its chapters or units, the exam and its date, skipped lessons, the tests that skip what they know, certificates, sharing, and what acts on the goal. The number opens what it counts.
- An exam's preparation, its estimated score and its subjects side by side are on the exam's page, since they measure readiness, not how much of the plan is done.

## Detail page

A subject, a chapter, a unit, the exam, the Mistakes notebook, as Linear's issue view: `DetailLayout` with its bar, whose back link names what the page belongs to, then `DetailHero`: `DetailTitle` with nothing over it, and `DetailFacts`, one line of facts with the progress in it ("4 lessons · 26 min · 50% done"). The page's "…" is the last of its bar's actions (`ContentFeedbackMenu`) and nothing sits beside the name. The one main action ("Continue" or "Start") is in the bottom bar (`DetailContinueLink`); progress never goes inside the button. The sections follow flat on the page, and the page's properties (`DetailAsideSection`, `DetailProperties`: progress, details, practice, "Also") sit in the aside.

- **A subject's page** answers "how far am I, what's next, and is all of it covered?": its name as the exam's official guide writes it, its facts (area or source, weight on the exam, topics, chapters, percent done), its chapters with the next one marked, the exam's topics as the guide's own outline (each ticked and opening to the chapters that teach it, "Asked a lot" only when past exams set some apart, with its source behind the label), and in its aside its measure, facts, mind maps and "Ask {buddy} about this subject". A subject left out of the plan is marked "Not in your plan", and why opens from the mark. An exam subject the goal still counts keeps its preparation, muted, so the goal's number reads as the subjects it lists; one the learner took out shows none.
- **A chapter's page** lists lessons in plan order, with each fight where it comes, and an instrument's practice, drawn as in All stages.
- The exam's main action is "New mock"; the notebook's is "Practice mistakes" ([study pages](study-pages.md)).

## Section page

A settings page or a stat's page: the section's header and tabs, the page's own title on a phone.

- Settings are rows that run to their column's end. A setting that is one switch or pick saves as it changes; only a page the learner types into (Profile) has "Save" as its main action, and a save that leaves its form up says so in a toast. A question with a detail (About you) is the list-and-detail grid, never a form in the aside. About you is the one page about the learner: each question's row holds its answer, their own sentences and what Zoonk remembers sit under the topic they belong to, and memory's switch ends the page. A remembered fact a question's row already shows isn't listed again. What a learner does with the account itself (download their data, share usage data, delete the account) lives on one page, Privacy.
- Plus inside the app compares its two plans side by side (`PlusPricing`): everyone not subscribed sees both, a free learner's Free card marked as theirs with what they've used today.
- A stat's page is a dashboard that fills the room with its readouts or rows and its chart ([statistics](study-pages.md#statistics)).

## Browse

Explore courses: the title and its one line, the goal box for a goal no course covers ("Build my plan"), the categories that have courses as the shared tabs (`TAB_CLASS`), then the courses: one flat list on a phone (a picture or a flag, the title, its description, its size in lessons and hours), cards that fill the room and gain columns from `lg`. An empty category isn't listed; its page, reached from an old link, offers "Build my plan".
