# Page templates

Every app page is one of these templates, built from the kit in `packages/learn/src/_components/` (`page.tsx`, `detail-page.tsx`, `list-group.tsx`) and the shell's `PageWithAside`, so learners always see where they are, what's on the page and where its main action is. A catalog page or a public page belongs to [the public site](public-site.md); a task is [a task](tasks.md); the buddy's tab is [a conversation](buddy.md).

## Tab root and section hub

Today, Practice and the buddy; Settings and Statistics: `Page` > `PageHeader` with the page's name as its title (`PageTitle`), nothing over it, and at most one line under it (`PageSubtitle`). A tab root has no bar of its own, so its own actions end its title row in the small size (the buddy's "…"), and the main action is in the bottom bar.

- **Today** starts or continues the next stop. Only an exam in its last 30 days gets a line under the title. Show the stage number, lesson count and bar, then the chapter title with an exam's subject chip. The set that follows is named under this one only when it's next and has another name: never past a fight, never the same chapter again. A returning lesson sits above that title, outside the count. Highlight the next stop, show finished ones with a check and omit minutes on lesson rows. End with "Then:" and the next block's title and lesson count. Start or Continue sits in the bottom bar with any failure in its note. A long task takes the tile alone with its real length, Skip and Start. A finished goal shows its next-level offer and any fights still to win together.
  - Coming back after days away shows this same screen: nothing on Today reports time left, a pace, a rest day or lessons from earlier days.
  - Keep the notice core picks (`pickGoalTodayNotice`) for the visit once touched, so the learner sees what their answer did. Show Missions and the week in full beside the block on wide screens and as two rows below it on phones. The week, its sheet included, counts only the selected goal; Statistics has the totals across goals.
  - The reminder's ask is never on Today: it is the week's screen after the first finished lesson ([study loop](study-loop.md#a-tasks-end-is-a-story)). A learner or visitor without a goal gets the start form in Today's place.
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
- **A chapter's page** lists lessons in plan order, with each fight where it comes, and an instrument's practice. Use the Plan's closer rows so the same stops look and work alike.
- The exam's main action is "New mock"; the notebook's is "Practice mistakes" ([study pages](study-pages.md)).

## Section page

A settings page or a stat's page: the section's header and tabs, the page's own title on a phone.

- Settings are rows that run to their column's end. A setting that is one switch or pick saves as it changes; only a page the learner types into (Profile) has "Save" as its main action, and a save that leaves its form up says so in a toast. A question with a detail (About you) is the list-and-detail grid, never a form in the aside. About you is the one page about the learner: each question's row holds its answer, their own sentences and what Zoonk remembers sit under the topic they belong to, and memory's switch ends the page. A remembered fact a question's row already shows isn't listed again. What a learner does with the account itself (download their data, share usage data, delete the account) lives on one page, Privacy.
- Plus inside the app compares its two plans side by side (`PlusPricing`): everyone not subscribed sees both, a free learner's Free card marked as theirs with what they've used today.
- A stat's page is a dashboard that fills the room with its readouts or rows and its chart ([statistics](study-pages.md#statistics)).

## Browse

Explore courses: the title and its one line, the goal box for a goal no course covers ("Build my plan"), the categories that have courses as the shared tabs (`TAB_CLASS`), then the courses: one flat list on a phone (a picture or a flag, the title, its description, its size in lessons and hours), cards that fill the room and gain columns from `lg`. An empty category isn't listed; its page, reached from an old link, offers "Build my plan".
