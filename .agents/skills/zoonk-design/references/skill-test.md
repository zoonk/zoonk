# A skill's test

The test that puts a check on a skill of someone's own page (`packages/learn/src/skill-test/`, rules in `packages/core/src/skill-tests/`). It says one thing: this person did this alone.

- **Alone.** No verdict, hint, transcript, buddy or way back to a question. The server hands questions out one at a time, so no device holds one its learner hasn't reached, and a question once given never comes back to them.
- **Its clock starts only with the learner's press.** While its questions are written, Start waits where it is and then comes back; the first question never opens by itself. The clock doesn't pause: leaving asks first, and any device goes on from where it was, a half-written text included.
- **Nothing is graded while the clock runs.** The text and the call are graded together at the end, the test's one wait.
- **What fails on our side never fails the learner.** A call it let in is heard out, and an answer on its way as the time ends still counts. When a call can't start or a save breaks, the clock stops where it is (`pauseClock`): what they did and the time left stay, and it starts again with "Go on", the same day or another. A call costs only the time they talked.
- **A pass is public, so nothing in it is the app's word.** The clock stops only for a failure our own server saw, never for one the app reports or can cause. The talk is graded from what our server heard on its own line to the call (`hearTestCall`), so tests call only a provider that lets it listen.
- **A fail is what's left to learn,** each topic a way into its lessons, and the day of the next try. A course's test draws its right answers on the start screen's own meter, with no words for them, and only its learner sees there was a try. Coming back before that day opens the same screen.
- **Its level is always beside it,** in every row and in news of it: a Beginner pass never looks like an Advanced one. An overview has no test.
- **A pass changes no plan** and shows on the page only once they press "Show on my page". Visitors read the date, how many questions, that there were no hints and what it covered, never the minutes: more time says someone has a condition.
- **It's offered in two places:** one's own skill, and the certificate's screen when a level ends. Never on a job, on Learn or in a banner.
- **It comes with a subscription,** in a course or a language. A free learner sees the same offer and the same start screen, and Start shows the gate there, before it asks for a microphone. A test already started goes on after a subscription ends, and a check once earned stays.
