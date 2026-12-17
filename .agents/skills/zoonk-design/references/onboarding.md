# Onboarding

The flow from a goal typed to a first lesson and a plan: where a goal is typed, `/start`, a new goal's setup, a course's start and the tests they offer.

**Play comes first.** Someone who names a goal, or only wants to see what Zoonk is, is inside a real, whole lesson within seconds; setup is there for whoever wants it and never stands in front of a lesson or a plan. Only a real lesson shows what Zoonk's lessons are, so nothing that merely looks like one (a quiz, a sample question, a game) fills a wait: learners took it for the product. The [study loop](study-loop.md) has what a lesson's end looks like.

## Lessons to try

- **"Try a lesson"** is up to three rows (`SampleLessons`), each the first lesson of a course many goals follow: the kind's icon, the course with its lesson under it, the minutes and a play mark. The same words title the section, the row under a wait's strip and the lessons' own screen. Never call them "Quick lesson" or "Quick explanation", which name other things.
- They take the place of example goals wherever a goal is typed (the home page, `/start`, Today without a goal, the buddy's goal entry): playing one shows more than an example does. "Build my plan" stays the only filled button. With no lesson to show, the section isn't drawn, and nothing says so.
- A row plays at once, with no goal and no account. Waits up to lesson 1 and the plan offer them, a later lesson's wait doesn't, and a wait leaves the goal's own course out as the server decides it (`GET /v1/goals/{goalId}/sample-lessons`): the course its plan follows, the one its lesson 1 opens, or any in a language goal's language.

## From a goal to its first lesson

- **Once the goal is read, the screen is the choice of how to start** (`GoalChoice`): the goal's name as the title, nothing to confirm, and nothing made until a press. "Edit" in the bar opens what was read of the goal (`UnderstoodScreen`), whose facts stay labelled rows on phones, never bare chips. Several goals in one sentence, and a learner with no room for another goal, still get that card first.
- **Lesson 1 is written:** its card with the play ring, and "Tailor my plan first" with what it costs (its questions, its test, its minutes) over a plan's line of stops. "Play" is in the bar, a card acts on its own tap, and neither is drawn as picked.
- **Lesson 1 has to be written:** one line with a hollow stop and about how long it takes, the lessons to try, and "Get lesson 1". Any press makes the goal and starts the writing.
- While the goal is being made, the screen's controls wait, the way back included, and a late answer never moves a learner who has left.

## The wait

- **One strip says what's coming** (`SetupStrip`): a ring that fills, the real phase ("Writing lesson 1"), about how long is left, and the build's steps in a sheet behind a tap. Every wait for lesson 1, a plan, an exam's documents or a test draws it (`WaitStrip`), with the lessons to try beside it. Its time ends on the run's deadline, however often the stream reconnects. When lesson 1's reads keep failing, every wait still holding it being written, the plan's included and once the plan is done, says "Connection lost" with "Reconnect", which reads again without restarting the run; what the learner can start comes first.
- **A question is the screen; the strip is over it.** Each question has Skip, no total is shown, and "Try a lesson" is one row under the strip. Once the questions run out, or from that row, the lessons take the column (`WaitLessons`), and Back returns to the question. Where no lesson can be tried, the column holds the wait's own progress.
- **Nothing moves on by itself.** When lesson 1 is ready its title and a play ring take the strip's place (never a check, which means done) and "Start lesson 1" comes into the bar beside "Answer first". The question, the pick, the focus and the keyboard stay as they were. Wherever a wait swaps what the learner can press, a press made before they could see the change never lands on what came up (`usePressGuard`); on a question they moved to themselves, only a second quick touch on the bar whose touch moved them is held back, so Continue right after Back goes through.
- A run that stops turns the strip into "Try again"; the lessons to try stay.
- **Tailoring** (`?tailor=true`) is the one path that shows every question with the bar's dashes, then the buddy (first goal) and the optional test. A learner who passed a ready lesson 1 to tailor isn't offered it again over each question.
- Once lesson 1 was started for this goal (the start writes it on the goal, so another goal opening the same lesson never takes it back), setup is only the plan, and the questions left sit behind "Tailor my plan" beside the reveal's Start. After Start they're gone. A language goal is never asked about the learner's life: those answers pick examples, which its lessons don't use. Other goals ask one such question at a time in Today's notice, before a set's first stop, with Skip.

## Its frame

- Onboarding is a page of the frame for everyone, visitors included (`OnboardingPage`), not a task until a test starts, with no tab bar and no tab marked in the sidebar. It asks one thing at a time: each screen's question is the page's title, and what it asks, its answer and its next step read down one centered column, a long question included (its passage, table or chart, then the stem, its options and Confirm).
- **Its bar** is the page top (`OnboardingPageBar`): "‹ Back" to the previous screen, the dashes in the middle while tailoring, the one place the step shows, and one "⋯" (`StartOverMenu`) with "Finish later", which keeps the answers, and "Start over", which asks first. The first screen has no way back, so its left holds ✕ ("Leave"), which closes to where the flow was opened from and keeps the answers. Escape presses whichever is there, and a visitor's "Log in" ends the bar.
- **A test** (placement, a level test, the Focus test) is a task from its first question to its result (`OnboardingTask`): full screen, with the lesson player's top (✕, what it tests as the title, one segment a question) and no chip row. ✕ offers "Finish later" and, once stopping gives a result, "Stop and use my answers". "I don't know yet" sits beside Confirm.
- **A screen's chip** (`OnboardingSubject`) says what it's about ("ENEM", "About you", "You start here" over a result's chapter). What the bar doesn't draw about where the learner is (the time left) sits at the chip row's end in small mono gray, never inside the chip; a position the bar already shows isn't written again ([V2](show-first.md#v2-drawn-before-written)). A step without a chip keeps the chip's row, so every title starts at one height. A test is offered as cards (`TestOffer`): its mark, the most it asks, its minutes.
- **Every screen's actions are the bottom bar** (`OnboardingActions`): the other action, then the main one, and what failed (a save, a test's answers) in the bar's note. Skip is the way around and the "none" answer.
- The aside holds "How it works", then "Your plan so far", filling in with each answer, and the plan's reveal puts the path there. Today without a goal shows the same flow under its own title (`OnboardingEmbedded`). Choosing an answer marks it and Continue submits it, so a tap meant for this question never answers the next one. Back on the first question returns to the choice made on this visit.
- **The plan's reveal** (`PlanReveal`) is the last screen, shown once: "Your plan is ready" over the goal's name, the first set as a line of stops with the next one large and the lessons already done checked, the lessons left as rows with the first highlighted, one row to the path, and Start. It shows no dates, minutes, end date or what fits.

## Endings

- **Lesson 1** ends as any lesson does, and "See plan" opens the plan with no question in front of it.
- **A lesson tried where a goal is typed** ends with the course it's part of, "Build my plan" and "Learn something else".
- **A lesson tried in a wait** ends with the learner's own lesson under their goal's chip: ready, with "Start", or its strip, with "Continue". It changes in place if lesson 1 becomes ready meanwhile, and the other course isn't offered.
