# Onboarding's waits

What a learner sees while lesson 1, a test's questions or the plan is written. The flow around them: [onboarding](onboarding.md).

- **The goal's steps say what's coming** (`GuideSteps`, the overview's): the goal's name as the title, the buddy's line, and the step being written as a ring that fills with about how long is left ("Writing lesson 1", then "Building your plan"); put-off questions read "Questions for later". The wait's top bar is ✕ and ⋯: it's where the questions led, so it leaves rather than goes back. Its time ends on the run's deadline, however often it reconnects. When reads keep failing it says "Connection lost" with "Reconnect", which only reads again.
- **"Play a lesson now"** is the way out of a wait that tells no story, an outlined bar button: it opens the ready lessons, the goal's own course left out (`goalId`). Back returns to the wait. Lesson 1 in the player, Learn preparing and Up next have it too. The list stays open as the wait ends.
- **A test's wait** (its questions still being written) has Skip as the quiet action beside "Play a lesson now", and no line under them to pull the eye from it.
- **Nothing moves on by itself.** When lesson 1 is ready its title and a play ring take the strip's place (never a check, which means done) and "Start lesson 1" is the bar's one action. A press made before it showed never lands on it (`usePressGuard`).
- A stopped run turns the strip into "Try again", and a cap on lesson 1 turns the wait into [its gate](limits.md#a-cap).

## How a plan works

A first goal's wait for lesson 1 opens on a guide to its plan (`HowItWorks`): nine or ten things the plan comes with, enough to last the wait (four for a quick question), each a screen with one drawing, a title and a line or two. They come before a learner can have seen them, and what a feature is called says little, so the title says what the learner gets in plain words and the text what that means. Never a pair of clever lines, and never a title that starts with a button's own word ("Skip").

- **One press a screen.** "Next" opens the next one, "Done" closes the last. A label of its own for each ("Sort it") reads as something to do.
- **Only what's true for their goal** (`BEATS`): a duel and mind maps are for exams and subjects, mock exams for exams, a call for languages, and a quick question has no plan behind it. Nothing says it needs a subscription, as on [any feature](limits.md): the text goes straight to what the learner gets.
- **The most useful first,** since a learner can leave at any of them, and lesson 1 may be ready at any of them.
- **The usual way stays in sight behind our card** where there's one a learner knows by sight (`StoryStage`): a video player, a word list, a folder of apps. The press lands the card.
- **In the app's own parts** (`packages/learn/src/how-it-works`, which the public pages draw with too): white cards and pills on a soft gray stage, a dark video player, the app's blue for right and pink for wrong, and the learner's own buddy. No other material and no color that means nothing here.
- **One subscription in place of many** is told near the end, by what each app does and with no price: the store or Pricing has that. A site that sells nothing leaves it out (`routes.upgrade`).
- **Its dots sit under the picture.** On the line that says how long the lesson still takes, they'd read as the lesson's own progress.
- **On the learner's own goal.** An exam's list is its own subjects by what they count, and any goal's names its own lesson 1. Until that's known the drawing shows lines, never an invented name.
- **Never in the way.** Skip stays in sight until the last screen and leads to the goal's steps, where "How it works" opens the guide again. Lesson 1 ready takes the main button from it. Nothing opens by itself, asks anything or counts as a mission.
- **Later goals aren't told it.** A first goal whose lesson 1 was ready at once finds it behind a row of the plan's first screen, until it's been read to its end.
