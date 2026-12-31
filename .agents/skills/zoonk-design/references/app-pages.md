# Page templates

Every app page is one of these templates, built from the kit in `packages/learn/src/_components/` (`page.tsx`, `detail-page.tsx`, `list-group.tsx`) and the shell's `PageWithAside`, so learners always see where they are, what's on the page and where its main action is. A catalog page or a public page belongs to [the public site](public-site.md); a task is [a task](tasks.md); the buddy's tab is [a conversation](buddy.md).

## Tab root and section hub

Practice and the buddy; Settings and Statistics: `Page` > `PageHeader` with the page's name as its title (`PageTitle`), nothing over it, and at most one line under it (`PageSubtitle`). A tab root has no bar of its own, so its own actions end its title row in the small size (the buddy's "…"), and the main action is in the bottom bar. Learn is the one tab root drawn its own way ([Learn and Full plan](learn.md)).

- **Practice** is a plain list of what there is to go back over, each row with how much its page holds (a mock exam with its real length) and only when it applies. It's the one place the Mistakes notebook shows a count. On a computer the sidebar lists the same pages.

## Detail page

A subject, a chapter, a unit, the exam, the Mistakes notebook, as Linear's issue view: `DetailLayout` with its bar, whose back link names what the page belongs to, then `DetailHero`: `DetailTitle` with nothing over it, and `DetailFacts`, one line of facts with the progress in it ("4 lessons · 26 min · 50% done"). The page's "…" is the last of its bar's actions (`ContentFeedbackMenu`) and nothing sits beside the name. The one main action ("Continue" or "Start") is in the bottom bar (`DetailContinueLink`); progress never goes inside the button. The sections follow flat on the page, and the page's properties (`DetailAsideSection`, `DetailProperties`: progress, details, practice, "Also") sit in the aside.

- **A subject's page** answers "how far am I, what's next, and is all of it covered?": its name as the exam's official guide writes it, its facts (area or source, weight on the exam, topics, chapters, percent done), its chapters with the next one marked, the exam's topics as the guide's own outline (each ticked and opening to the chapters that teach it, "Asked a lot" only when past exams set some apart, with its source behind the label), and in its aside its measure, facts, mind maps and "Ask {buddy} about this subject". A subject left out of the plan is marked "Not in your plan", and why opens from the mark. An exam subject the goal still counts keeps its preparation, muted, so the goal's number reads as the subjects it lists; one the learner took out shows none.
- **A chapter's page** lists lessons in plan order, with each fight where it comes, and an instrument's practice, drawn as in Full plan.
- The exam's main action is "New mock"; the notebook's is "Practice mistakes" ([study pages](study-pages.md)).

## Section page

A settings page or a stat's page: the section's header and tabs, the page's own title on a phone.

- Settings are rows that run to their column's end. A setting that is one switch or pick saves as it changes; only a page the learner types into (Profile) has "Save" as its main action, and a save that leaves its form up says so in a toast. A question with a detail (About you) is the list-and-detail grid, never a form in the aside. About you is the one page about the learner: each question's row holds its answer, their own sentences and what Zoonk remembers sit under the topic they belong to, and memory's switch ends the page. A remembered fact a question's row already shows isn't listed again. What a learner does with the account itself (download their data, share usage data, delete the account) lives on one page, Privacy.
- Plus inside the app compares its two plans side by side (`PlusPricing`): everyone not subscribed sees both, a free learner's Free card marked as theirs with what they've used today.
- A stat's page is a dashboard that fills the room with its readouts or rows and its chart ([statistics](study-pages.md#statistics)).

## Profile

The page of a company or one of its products, for visitors too: who it is, then its views as tabs, each at its own address (`ProfilePage` in Main). The bar has the way back, Follow and "…". `ProfileHeader` draws the mark, the name with its blue check, one line, and one quiet row with its website and its social pages as icons, the words level with the mark's middle however few they are. A view that's always there says what's missing with one mark and one line (`ProfileEmpty`), never by leaving. Whatever else gets a page of its own takes the same pieces.

- **What it teaches is a list of titles** (`TitleRows`): a lesson or a course is one row, its title in the list's largest words beside a thin icon in the same ink (24px) or a photo of theirs (48px), as many rows in a line as whole titles fit: one on a phone, two on a laptop, three on a wide screen. People come looking for a title, and what's beside it only helps to find it again, so a photo is never larger here, the first lesson's included: with large ones, the pictures were what people saw and the titles were what they had to search for. In a list with any photo every row has a photo's room, so the titles start on one edge. `LessonCoverPicture` draws both, never a screenshot, whose words nobody can read that small, and never a drawing in color, which makes ten companies' pages look like one.
- **A row says nothing every row would say:** no "1 min", since they're all short, and no "How to" over titles that already say it. Under a title goes only what sets it apart: the product it's about in a mixed list, how many lessons it has when it's more than one, or its language when that isn't the reader's. A product's own lessons go in one list under its name, why it's worth it first.
- **One field finds any of them** once there are eight to choose from, with the topics beside it (`CompanyLessons`). It narrows the list as someone types, by what a lesson's screens say too, and what nobody finds goes to the company in the same words. Under fewer, an empty field in the list's first column asks "Looking for something else?" itself: a heading over it was the loudest thing on the page, over the lessons. Its button comes with the first word, in room kept for it.
- **A person's jobs** (`Timeline`) are grouped by company: its name once, beside a mark as tall as that line (20px), then every job there, even one they came back to, with at least twice the room between companies as between two of its jobs. Larger, ten companies' logos are the heaviest thing on the page and say the least. Words have one edge: the years sit in the photo's column, so every company and title start where the name does, and on a phone the years end the title's line. On one's own page a job is one press that opens it, its chevron ending the title's line and the first one's press taking in the company, and only visitors' pages link the company; an empty tab is its add button alone (`AddButton`), where the first row's words will start.
- **A product's page** goes through what people do with it, each thing beside the courses that teach it, then how to use it, numbered.
- **A company's own site** shows the same pieces under a bar with its small mark, its name and its pages. The bar, the page and its foot share one pair of edges.

## Browse

Explore courses: the title and its one line, the goal box for a goal no course covers ("Build my plan"), the categories that have courses as the shared tabs (`TAB_CLASS`), then the courses: one flat list on a phone (a picture or a flag, the title, its description, its size in lessons and hours), cards that fill the room and gain columns from `lg`. An empty category isn't listed; its page, reached from an old link, offers "Build my plan".
