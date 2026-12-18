# Onboarding

The flow from a goal typed to a first lesson and a plan: where a goal is typed, `/start`, a new goal's setup, the overview, the waits and lesson 1's end. Its missions: [missions](missions.md).

**One focal point, one instruction per screen.** Each screen asks one thing, and a learner can always play a real lesson instead of waiting. Only a real lesson shows what Zoonk's lessons are, so nothing that merely looks like one (a quiz, a sample question, a game) fills a wait. The [study loop](study-loop.md) has what a lesson's end looks like.

## The start page

- Inputs only: the title, the goal box, "Try a lesson" as one row between the box and the examples, four examples, Continue as the one filled button. No buddy, no missions.
- "Try a lesson" opens the ready lessons (`GET /v1/ready-lessons`): a sheet on phones, a dialog on laptops, with search and one line saying they're ready to play now, no waiting. Rows: the course, its lesson, a play mark. No minutes: a time reads as something still to prepare. Hidden when the app language has none.

## After the goal is read

- **Required before anything else.** An unclear goal is finished in its own words (no Skip). A first goal then picks its buddy: four buddies, Zu chosen, its name a field in the chosen card, one Continue. An exam's country and a choice that makes up the whole exam (`required` on the goal's onboarding) follow with the buddy saying why, one button, no Skip; an exam whose documents aren't read yet asks at the next screen change once the options are known.
- **The overview** (`guide`, the same object on the draft and on `GET /goals/{goalId}/onboarding`): the goal's name as the title, the buddy's one sentence, "Your first mission" and its four steps (set the goal, personalize, lesson 1, see your plan) with each one's state. "Set a goal" carries the required answer (`goalAnswers`). Personalize counts only the questions that shape the plan (`planQuestions`), "Optional"; a language goal adds its level test as an offer.
- **The bar.** Personalize is the main action. Above it, quiet: "Play lesson 1" when it's ready, "Wait for lesson 1" when not. Either saves the choice (`questionsLater` at `POST /goals` or as an onboarding answer), which stops the build waiting for the plan's questions; answering one later takes it back. Required questions stay.
- **A later goal** gets one screen: its name, Personalize with its count, lesson 1's row and the same two actions. No buddy, no first mission, no About-you intro (`guide.firstGoal`).

## Questions

- The approved question screen, one reason per question in the buddy's voice, level and purpose first. Optional questions have Skip; required ones never do.
- **About you** comes after them behind its intro: its true count for the learner's language (`aboutYouQuestions`), what it's about, why (personalized courses, better examples), "Later, in Settings" and "Answer now". Never for a language goal, never on Today; Settings keeps it.

## Waits

- **One strip says what's coming** (`SetupStrip`): a ring that fills, the real phase ("Writing lesson 1"), about how long is left. Its time ends on the run's deadline, however often it reconnects. When reads keep failing it says "Connection lost" with "Reconnect", which reads again without restarting the run.
- **"Play a lesson now"** is the wait's one way out: it opens the ready lessons, the goal's own course left out (`goalId`). Back returns to the wait.
- **Nothing moves on by itself.** When lesson 1 is ready its title and a play ring take the strip's place (never a check, which means done) and "Start lesson 1" is the bar's one action. A press made before the change was visible never lands on what came up (`usePressGuard`).
- A stopped run turns the strip into "Try again".

## Its frame

- Onboarding is a page of the frame for everyone, visitors included (`OnboardingPage`), with no tab bar and no tab marked. Each screen's question is the page's title, and its answer and next step read down one column.
- **Its bar** is the page top (`OnboardingPageBar`): "‹ Back", the dashes in the middle while personalizing, and one "⋯" with "Finish later" and "Start over" (asks first). The first screen holds ✕ ("Leave").
- **A test** (placement, a level test, the Focus test) is a task from its first question to its result (`OnboardingTask`), with the lesson player's top.
- **The bottom bar on a phone:** the main action full width and last, the one other action (Skip, "Later, in Settings", "Play lesson 1", "Wait for lesson 1", "See plan") quiet text above it, never side by side. On a laptop the two sit side by side, the main one last. Space between a title and the buddy's sentence is 20px on every screen that has both.

## Lesson 1's end and the plan

- Lesson 1 ends as any lesson does, top-aligned: the title and the buddy's line at the top, the steps under them. With the questions put off (`planReveal.questionsLater`), Personalize is offered once as the main action with "See plan" above it; otherwise "See plan" is the one action.
- "See plan" counts "See your plan" done (`POST /goals/{goalId}/plan-reveal/views`), so a finished first mission plays its moment before the plan ([missions](missions.md#finishing-one)). The reveal (`PlanReveal`) shows the plan's stages once, with Start.
- **A lesson tried from the start page** ends with the course it's part of, "Build my plan" and "Learn something else". **One tried in a wait** ends with the learner's own lesson under their goal's chip: ready, with "Start", or its strip, with "Continue".
