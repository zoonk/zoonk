# An exam's plan

How an exam's path is ordered, what a learner's answers change in it, and what its screens say about it. Core decides it (`plans/path/exam-*.ts`) and a screen only shows it. Stages, fights, long tasks and the exam's date are in [plan and progress](plan-and-progress.md).

**It may be the last lesson they get to.** Many learners study for half an hour after work, some with two weeks left, so the lessons that can win the most points always come first. The same order serves two weeks and a year: with less time a learner only gets less far down it. So nothing asks how long they have, says it isn't enough or shows how much of the exam is left out.

**The app does the weighing.** What each subject is worth, what the past papers ask, what this learner already knows and how much they study are all read for them; no screen asks them to choose what to cut. What they do by hand (a chapter next or later, a skip, "Add back", going deeper) stays possible, and always wins over the order.

## The order

- **It starts from the right paper.** Each position of a public selection has its own notice, so the position is asked before the exam is matched ([onboarding](onboarding.md)).
- **Subjects take turns by what they can still win this learner:** the notice's share of the score, less what they know. Inside a turn, the topic worth the most goes first. The notice is a fact, so it decides between subjects; how much a topic is asked is an estimate, so it decides only inside one. One ranking of every topic lets a subject cut into a few large topics crowd out the others.
- **A written test counts for a fifth of its points.** People who never studied for one already get about two thirds of them, and the plan's writing practice wins half of the rest, so a few lessons on planning, writing and revising are enough.
- **A topic's first visit is two lessons,** the two it needs most (`Skill.lessonOrder`), or all three when that's all it has. It comes back later for the rest, for less each time. What it builds on in its own subject comes right before it; another subject's topics wait for that subject's turns, or an essay would open with days of grammar.
- **How much a topic is asked** comes from this exam's own past papers. Where nobody counted those, what its organizer asks in its other exams counts for half (`scope: "board"`), and the plan's own estimate fills in the rest.
- **What the learner has seen stays put:** the stages they began, the one Learn shows next and a fight they reached. New answers change what comes after those, so the next lesson never changes under them and is always written already. Only their own move takes it from there.

## What the learner shows

- **What they say they know comes later, and is checked.** Review asks up to three of its ten questions on those topics, one of each subject before a second and the ones worth the most first, and a miss brings the topic back.
- **A learner who never said gets asked.** Someone who skipped the question, or gave a level without naming subjects, may be strong in any of them, so Review checks each subject the same way until its first miss. Someone who said they start from zero is never asked about what nobody taught them.
- **Only answers given before the plan taught a topic say it was known already.** Right ones afterward show how the lesson went, so they never move the order.
- **A topic they keep missing comes back within days.** Misses on two different days, half of its latest answers or more (`getSkillMistakeSignal`), say its first visit didn't win its points, so that visit stops counting: its next lessons come before more of its subject. Only one visit is given back, or a topic that won't stick would take the place of everything else. Someone who misses everything gets fewer topics and more of each.
- **A known topic is offered to skip, never removed.** Once three or more unaided answers in a row are right and too unlikely to be luck, "Skip topic" sits beside Start when that topic is next, with Undo after. One further ahead moves behind the rest until then. A lesson that vanished on its own would read as missing content. One miss since, even in a lesson's own topic, ends the offer, and an old mock's too.
- **A topic they know is one stage,** however many lessons it has, since nobody studies them. Skipped, it stays where they passed it, so no number they've seen changes, and it never fills a fight. Its mark is `StatusMark`'s fast-forward, never the check of what was studied, and its page has "Add back".
- **The Focus test has two lengths in All stages.** The quick one (six questions) compares subjects, and it's the one onboarding and Learn offer. The full one asks up to 30, never more than half the exam's own paper, so it's no mock: two hard-to-guess answers skip a topic and the basics it builds on, until a practice miss brings them back. Once the learner has an answer, only the full one is offered. The subjects it suggests come from its own answers, never practice, so they always agree with the answers its result shows.
- **A mock moves what it caught.** The topics missed come next, and the result names the ones that moved, once the plan has followed. A blank says nothing about what's known.
- **Every other change is silent.** A learner who studied yesterday finds the next lesson, not a notice that the plan changed.

## On screen

- **"Asked a lot"** marks a topic this exam's own past papers ask often, on the corner of the next lesson's picture (`CoverTag`) and at the end of its row in All stages while it's still ahead. It's the reason a lesson comes now, said once and only where it's still useful. Beside the subject's name it would say the whole subject is asked a lot, and in Learn's heading it would be one more line to read before Start. What the organizer asks elsewhere moves the order and is never shown as this exam's.
- **"What each subject is worth"** draws it: a bar as long as the subject's share of the score, its number at the bar's end, filled as far as the learner is ready in it, so the gray left is where the points are and no legend is needed. The subject that counts most and its part of the exam come first. On a phone the bar takes a line of its own: squeezed beside the name, everything next to an essay worth 40% is a stub nobody can read. How ready they are is a number only on the subject's page. It shows only when the notice gives every subject's share. Otherwise the rows show preparation alone.
