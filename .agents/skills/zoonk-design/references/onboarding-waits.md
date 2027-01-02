# Onboarding's waits

What a learner sees while lesson 1, a test's questions or the plan is written. The flow around them: [onboarding](onboarding.md).

- **The goal's steps say what's coming** (`GuideSteps`, the overview's): the goal's name as the title, the buddy's line, and the step being written as a ring that fills with about how long is left ("Writing lesson 1", then "Building your plan"); put-off questions read "Questions for later". The wait's top bar is ✕ and ⋯: it's where the questions led, so it leaves rather than goes back. Its time ends on the run's deadline, however often it reconnects. When reads keep failing it says "Connection lost" with "Reconnect", which only reads again.
- **"Play a lesson now"** is the way out of a wait that tells no story, an outlined bar button: it opens the ready lessons, the goal's own course left out (`goalId`). Back returns to the wait. Lesson 1 in the player, Learn preparing and Up next have it too. The list stays open as the wait ends.
- **A test's wait** (its questions still being written) has Skip as the quiet action beside "Play a lesson now", and no line under them to pull the eye from it.
- **Nothing moves on by itself.** When lesson 1 is ready its title and a play ring take the strip's place (never a check, which means done) and "Start lesson 1" is the bar's one action. A press made before it showed never lands on it (`usePressGuard`).
- A stopped run turns the strip into "Try again", and a cap on lesson 1 turns the wait into [its gate](limits.md#a-cap).

## How a plan works

A first goal's wait for lesson 1 opens on a short story of its plan (`HowItWorks`): three or four moments of studying, each a screen with one drawing and two lines. The first line is how it usually goes; one press brings in our card, and the second line answers.

- **In the app's own parts** (`StoryStage`, its drawings in `packages/learn/src/how-it-works`): white cards and pills on a soft gray stage, a dark video player, the app's blue for right and pink for wrong, and the learner's own buddy. No other material and no color that means nothing here.
- **The press shows what changed.** What was there stays in sight behind our card, or turns into it: each subject of the heap goes to its row of the sorted list, and the buddy who slept through a week away stands awake on the learner's place.
- **Its dots sit under the picture.** On the line that says how long the lesson still takes, they'd read as the lesson's own progress.
- **On the learner's own goal.** An exam's story sorts its own subjects by what they count, and any goal's names its own lesson 1. Until that's known the drawing shows lines, never an invented name.
- **Never in the way.** Skip stays in sight until the last moment and leads to the goal's steps, where "How it works" opens the story again. Lesson 1 ready takes the main button from it. Nothing turns by itself, asks anything or counts as a mission.
- **Every press says "Next"**, on the line that asks and on the one that answers, and "Done" after the last. A label of its own for each drawing ("Sort it", "I’m back") reads as something to do, and the learner can't tell what it does.
- **Later goals aren't told it.** A first goal whose lesson 1 was ready at once finds it behind a row of the plan's first screen, until it's been read to its end.
