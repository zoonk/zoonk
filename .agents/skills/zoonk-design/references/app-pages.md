# Page templates

Every app page is one of these templates, built from the kit in `packages/learn/src/_components/` (`page.tsx`, `detail-page.tsx`, `list-group.tsx`) and the shell's `PageWithAside`, so learners always see where they are, what's on the page and where its main action is. A catalog page or a public page belongs to [the public site](public-site.md); a task is [a task](tasks.md); the buddy's tab is [a conversation](buddy.md).

## Tab root and section hub

Today, Plan and the buddy; Settings and Statistics: `Page` > `PageHeader` with the page's name as its title (`PageTitle`), nothing over it, and at most one line under it (`PageSubtitle`). A tab root has no bar of its own, so its own actions end its title row in the small size (the Plan's "Adjust plan" and "…", the buddy's "…"), and the main action is in the bottom bar.

- **Today** has one job: starting or continuing what's next. Its title has nothing beside it and one line under it only in an exam's last 30 days. Then the block that's next (`TodaySet`): its name, the chapter or topic it teaches, over its meter (`SetMeter`), and its stops as rows, the next one the highlighted tile, each with its kind's mark (`KindMark`, or the Trickster's face), its title, its minutes and at most one muted line; a done stop is one quiet line with a check, muted, never struck. The day's Review is a row after the day's first finished lesson, and one muted row names what follows ("Then:" the next block). Start or Continue, in the bottom bar, opens the next stop, and what it's doing or what failed is the bar's note. A long task next (a mock, an essay, a test) is the tile alone with its real length, and the bar holds "Skip" and "Start". Lessons not written yet get ready on their own or, when nobody is writing them, with the one action that prepares them. A finished goal's Today is its next-level offer.
  - Coming back after days away shows this same screen: nothing on Today reports time left, a pace, a rest day or lessons from earlier days.
  - The aside holds the one notice core picks (`pickGoalTodayNotice`), which stays for the visit once touched so answering it shows what the answer did; then Missions and the week (`WeekDaysRow`). Below the aside's width they follow the block, then "Practice anytime", which only phones and tablets show.
  - The reminder's ask is never on Today: it is the week's screen after the first finished lesson ([study loop](study-loop.md#a-tasks-end-is-a-story)). A learner or visitor without a goal gets the start form in Today's place.
- **Plan**: its title with "Adjust plan" and the goal's "…", then the goal's measure as the readout (an exam's date beside it), the plan's meter, and either the path for goals without subjects ("Your path": each stage with its chapters and what closes it, no dates anywhere, the current chapter's lessons as cells) or the subjects with their bars. Its aside holds the suggestion slot and "More" (the tests and the plan's other pages); the readout opens the measure's sheet. "Adjust plan" holds only content choices and, for an exam, its date: never a time a day, study days or a finish date. Where there's no sidebar, the exam's page and the mind maps close the page as rows.

## Detail page

A subject, a chapter, a unit, the exam, the Mistakes notebook, as Linear's issue view: `DetailLayout` with its bar, whose back link names what the page belongs to, then `DetailHero`: `DetailTitle` with nothing over it, and `DetailFacts`, one line of facts with the progress in it ("4 lessons · 26 min · 50% done"). The page's "…" is the last of its bar's actions (`ContentFeedbackMenu`) and nothing sits beside the name. The one main action ("Continue" or "Start") is in the bottom bar (`DetailContinueLink`); progress never goes inside the button. The sections follow flat on the page, and the page's properties (`DetailAsideSection`, `DetailProperties`: progress, details, practice, "Also") sit in the aside.

- **A subject's page** answers "how far am I, what's next, and is all of it covered?": its name as the exam's official guide writes it, its facts (area or source, weight on the exam, topics, chapters, percent done), its chapters with the next one marked, the exam's topics as the guide's own outline (each ticked and opening to the chapters that teach it, "Asked a lot" only when past exams set some apart, with its source behind the label), and in its aside its measure, facts, mind maps and "Ask {buddy} about this subject". A subject left out of the plan is marked "Not in your plan", and why opens from the mark. An exam subject the goal still counts keeps its preparation, muted, so the goal's number reads as the subjects it lists; one the learner took out shows none.
- The exam's main action is "New mock"; the notebook's is "Practice mistakes" ([study pages](study-pages.md)).

## Section page

A settings page or a stat's page: the section's header and tabs, the page's own title on a phone.

- Settings are rows that run to their column's end. A setting that is one switch or pick saves as it changes; only a page the learner types into (Profile) has "Save" as its main action, and a save that leaves its form up says so in a toast. A question with a detail (About you) is the list-and-detail grid, never a form in the aside. What a learner does with the account itself (download their data, share usage data, delete the account) lives on one page, Privacy.
- Plus inside the app compares its two plans side by side (`PlusPricing`): everyone not subscribed sees both, a free learner's Free card marked as theirs with what they've used today.
- A stat's page is a dashboard that fills the room with its readouts or rows and its chart ([statistics](study-pages.md#statistics)).

## Browse

Explore courses: the title and its one line, the goal box for a goal no course covers ("Build my plan"), the categories that have courses as the shared tabs (`TAB_CLASS`), then the courses: one flat list on a phone (a picture or a flag, the title, its description, its size in lessons and hours), cards that fill the room and gain columns from `lg`. An empty category isn't listed; its page, reached from an old link, offers "Build my plan".
