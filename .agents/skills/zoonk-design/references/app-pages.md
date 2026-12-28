# Page templates

Every app page is one of these templates, built from the kit in `packages/learn/src/_components/` (`page.tsx`, `detail-page.tsx`, `list-group.tsx`) and the shell's `PageWithAside`, so learners always see where they are, what's on the page and where its main action is. A catalog page or a public page belongs to [the public site](public-site.md); a task is [a task](tasks.md); the buddy's tab is [a conversation](buddy.md).

## Tab root and section hub

Today, Plan and the buddy; Settings and Statistics: `Page` > `PageHeader` with the page's name as its title (`PageTitle`), nothing over it, and at most one line under it (`PageSubtitle`). A tab root has no bar of its own, so its own actions end its title row in the small size (the Plan's "Adjust plan" and "…", the buddy's "…"), and the main action is in the bottom bar.

- **Today** starts or continues the next stop. Only an exam in its last 30 days gets a line under the title. Show the stage number, lesson count and bar, then the chapter title with an exam's subject chip. The set that follows is named under this one only when it's next and has another name: never past a fight, never the same chapter again. A returning lesson sits above that title, outside the count. Highlight the next stop, show finished ones with a check and omit minutes on lesson rows. End with "Then:" and the next block's title and lesson count. Start or Continue sits in the bottom bar with any failure in its note. A long task takes the tile alone with its real length, Skip and Start. A finished goal shows its next-level offer and any fights still to win together.
  - Coming back after days away shows this same screen: nothing on Today reports time left, a pace, a rest day or lessons from earlier days.
  - Keep the notice core picks (`pickGoalTodayNotice`) for the visit once touched, so the learner sees what their answer did. Show Missions and the week in full beside the block on wide screens and as two rows below it on phones. The week, its sheet included, counts only the selected goal; Statistics has the totals across goals.
  - The reminder's ask is never on Today: it is the week's screen after the first finished lesson ([study loop](study-loop.md#a-tasks-end-is-a-story)). A learner or visitor without a goal gets the start form in Today's place.
- **Plan** opens with "Adjust plan" and the goal's "…", then the goal's measure and meter (an exam's date beside it). The readout opens the measure's sheet. "Adjust plan" holds content choices and an exam's date. Its aside holds suggestions, tests and links to the plan's other pages.
  - Give every goal one path of numbered stages ending at the goal flag. Open the current stage on its chapters and what closes them. Mark the stage with a filled number tile and the chapter with a highlight and lesson cells. Fold finished runs where they sit, keep the next two unfinished stages visible and fold the rest behind their count when at least three would fold.
  - An exam's Subjects follow the path and give access to every topic, so distant stages need only numbers and counts. Put [Skipped](plan-and-progress.md#the-path-and-its-stages) last.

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

## Profile

The page of a company or one of its products, for visitors too: who it is, then its views as tabs, each at its own address (`ProfilePage` in Main). The bar has the way back, Follow and "…". `ProfileHeader` draws the mark, the name with its blue check, one line, and one quiet row with its website and its social pages as icons. A view that's always there says what's missing with one mark and one line (`ProfileEmpty`), never by leaving. Whatever else gets a page of its own takes the same pieces.

- **Its courses** are one grid of equal cards (`CourseFinder`): one field that narrows them as someone types and sends the same words to have a plan made, then the topics, once there are eight courses to choose from. A phone keeps the field behind its icon here, and open on the company's own site, where nothing comes before it.
- **A product's page** goes through what people do with it, each thing beside the courses that teach it, then how to use it, numbered.
- **A company's own site** shows the same pieces under a bar with its small mark, its name and its pages. The bar, the page and its foot share one pair of edges.

## Browse

Explore courses: the title and its one line, the goal box for a goal no course covers ("Build my plan"), the categories that have courses as the shared tabs (`TAB_CLASS`), then the courses: one flat list on a phone (a picture or a flag, the title, its description, its size in lessons and hours), cards that fill the room and gain columns from `lg`. An empty category isn't listed; its page, reached from an old link, offers "Build my plan".
