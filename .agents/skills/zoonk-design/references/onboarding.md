# Onboarding

The flow from a goal typed to a first lesson and a plan: where a goal is typed, `/start`, a new goal's setup, the overview, the waits and lesson 1's end. Its missions: [missions](missions.md).

**One focal point, one instruction per screen.** Each screen asks one thing, and a learner can always play a real lesson instead of waiting. Only a real lesson shows what Zoonk's lessons are, so nothing that merely looks like one (a quiz, a sample question, a game) fills a wait. The [study loop](study-loop.md) has what a lesson's end looks like.

## The start page

- Inputs only: "What do you want to learn?", the goal box, "Try a lesson" as one row between the box and the examples, four examples (an exam, a language, a subject, a quick question with its minutes), Continue as the one filled button. No buddy, no missions, no "how it works" rail: the overview says the way. An example's tap sends its words as the goal.
- "Try a lesson" opens the ready lessons (`GET /v1/ready-lessons`): a sheet on phones, a dialog on laptops, with search and one line saying they're ready to play now, no waiting. Rows: the course, its lesson, a play mark. No minutes: a time reads as something still to prepare. It opens on the list, never the search field, so a phone's keyboard stays down; later pages load as the list's end scrolls in. Hidden when the app language has none. It's the only list of ready lessons in the app: every wait offers it as "Play a lesson now", never rows of its own.

## After the goal is read

- **An open-ended goal is asked about before it exists.** When readings of the words differ in subject, first exercise, finish or scale (a company with no occasion, "get better at work", finals with no subjects), the reading asks one question per screen: 2 to 4 choices from the learner's words, and "Something else" opening "In your own words" in place; a free answer (their job) is one plain field. Each answer is read with the words, so it asks until the first exercise and finish are clear, then shows the card. Back keeps the answer. A subject alone ("music from scratch") is never asked about, nor a missing purpose, level, country or date. Answers live on the draft, apart from the words the card shows as typed.
- **The card's Edit** holds a learn goal's Goal, For (the purpose, never guessed: a whole subject whose words don't say it shows "Choose"), Where (employer or school) and Position. Purpose and role are never setup questions.
- **Required before anything else.** A first goal then picks its buddy: four buddies, Zu chosen, its name a field in the chosen card, one Continue that saves it at once (the draft remembers it for the tab), so the overview's buddy speaks with it. A name left as the buddy's own is saved as none, so it follows the language. The picker is one piece: Preferences and the buddy's tab draw the same card field. An exam's country and a choice that makes up the whole exam (`required` on the goal's onboarding) follow with the buddy saying why, one button, no Skip; an exam whose documents aren't read yet asks at the next screen change once the options are known.
- **The overview** (`guide`, the same object on the draft and on `GET /goals/{goalId}/onboarding`): the goal's name as the title, the buddy's one sentence, "Your first mission" and its four steps (set the goal, personalize, lesson 1, see your plan) with each one's state. "Set a goal" carries the required answers (`goalAnswers`: an exam's country, its version). Personalize counts only the questions that shape the plan (`planQuestions`), "Optional"; a language goal adds its level test as an offer, only when the language has one (`testMinutes`). A test that may follow an answer is never counted.
- **Where it shows.** For a goal with nothing required, on the read draft, before the goal is made: Personalize makes it and opens its questions; the other action makes it with `questionsLater`. A goal with a required question is made at the buddy's Continue (or the overview's press for a later goal) and asks it first; the overview then shows on the goal's page right after that answer (`overview` in its address), and no other visit brings it back.
- **The bar.** Personalize is the main action. Above it, quiet: "Play lesson 1" when it's ready, "Wait for lesson 1" when not. Either saves the choice (`questionsLater` at `POST /goals` or as an onboarding answer), which stops the build waiting for the plan's questions; answering one later takes it back. Required questions stay.
- **A later goal** gets one screen: its name, Personalize with its count, lesson 1's row and the same two actions. No buddy, no first mission, no About-you intro (`guide.firstGoal`).

## Questions

- The approved question screen, one reason per question in the buddy's voice (20px under the title), level first; no goal name over the title. Optional questions have Skip and a dash for each one the card or intro counted (none for one); required ones have Back only: no dashes, no ⋯, no Skip, an exam's country included. A single choice that makes up the whole exam is the screen's question.
- **A language's level test** is Personalize's last offer, a screen of its own: "Already know some {language}?", the minutes large, "{language} level test · Up to N questions", Skip and Start test. Lesson 1 is never a card beside it.
- **About you** comes after them behind its intro: its true count for the learner's language (`aboutYouQuestions`) drawn large, the topics left (work and studies, what you enjoy, what helps you learn), "Later, in Settings" and "Answer now". "Later" skips them for good from setup; Settings keeps them. Never for a language goal, never on Today.

## Waits

- **The goal's steps say what's coming** (`GuideSteps`, the overview's): the goal's name as the title, the buddy's line, and the step being written as a ring that fills with about how long is left ("Writing lesson 1", then "Building your plan"); put-off questions read "Questions for later". The wait's top bar is ✕ and ⋯: it's where the questions led, so it leaves rather than goes back. Its time ends on the run's deadline, however often it reconnects. When reads keep failing it says "Connection lost" with "Reconnect", which reads again without restarting the run.
- **"Play a lesson now"** is the wait's one way out, an outlined button in the bar: it opens the ready lessons, the goal's own course left out (`goalId`). Back returns to the wait. Every other wait (lesson 1 in the player, Today preparing, the session's) offers the same button.
- **A test's wait** (its questions still being written) has Skip as the quiet action beside "Play a lesson now", and no line under them: one saying the test waits on the plan pulled the eye away from Skip.
- **Nothing moves on by itself.** When lesson 1 is ready its title and a play ring take the strip's place (never a check, which means done) and "Start lesson 1" is the bar's one action. A press made before the change was visible never lands on what came up (`usePressGuard`).
- A stopped run turns the strip into "Try again".

## Its frame

- Onboarding is a page of the frame for everyone, visitors included (`OnboardingPage`), with no tab bar and no tab marked. Each screen's question is the page's title, and its answer and next step read down one column.
- **Its bar** is the page top (`OnboardingPageBar`): "‹ Back", the dashes while personalizing, and one "⋯" with "Finish later" and "Start over" (asks first). The first screen holds ✕ ("Leave").
- **A test** (placement, a level test, the Focus test) is a task from its first question to its result (`OnboardingTask`), with the lesson player's top.
- **The bottom bar** holds the main action and at most one quiet other action, drawn one way on every way into a goal: [the other action](other-action.md). Space between a title and the buddy's sentence is 20px on every screen that has both.

## Lesson 1's end and the plan

- Lesson 1 ends as any lesson does, top-aligned: the title and the buddy's line at the top, the steps under them. With the questions put off (`planReveal.questionsLater`), Personalize is offered once, with how many questions are left, as the main action with "See plan" above it; otherwise "See plan" is the one action.
- "See plan", on lesson 1's end and on the wait, counts "See your plan" done (`POST /goals/{goalId}/plan-reveal/views`), so a finished first mission plays its moment before the plan ([missions](missions.md#finishing-one)). A plan still being built opens on its wait, where See plan counts. The reveal (`PlanReveal`) then shows the plan's first lessons with Start (`reveal` in the address, since the plan already counts as seen), and "Tailor my plan" still offers the questions left. Until seen, Today and Plan show it.
- **A lesson tried from the start page** ends with the course it's part of, "Build my plan" and "Learn something else". **One tried in a wait** ends with the learner's own lesson under their goal's chip: ready, with "Start", or its strip, with "Continue".
