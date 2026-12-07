# Exams in the learner's language

Zoonk shows learners only its app languages, always the learner's own (`goal.language`). An exam's official documents are a source for what to cover, never text a learner reads.

- An exam has one record, read from its official documents in their language (`ExamBlueprint`). Research, identity, freshness and staff fixes work on it as written.
- Learners, and every prompt that writes for them, see the exam only through core's learner-exam reader (`packages/core/src/library/exams/words/learner-exam.ts`, or `readLearnerExamBlueprint` on a GET path), in the goal's language. The names it gives are the keys plans, picks and areas store, so both sides of a match go through it.
- Official-language text on a learner's screen is a missing word to add to `ExamBlueprintWords`, never a reason to read the exam again in another language, show the official wording, or add a second set of keys.
- Research registers the app language before translation. A new reading or lookup can publish once every registered language has its words. A workflow step, a learner submission on an older goal, and the system backfill all join the same wording operation. No GET translates.
- A read falls back to the official text and logs the exam's id. A path that saves a name or exam text reads with `wording: "store"`, which throws instead, so a fallback is never stored.
- First wording and staff corrections rename stored plan names, picks, weights, results, writing sheets and shared graphs in the same transaction. Existing plan groups settle onto the exam's sections. The daily sweep words existing goals. After deployment, staff can start the same sweep with `pnpm zoonk staff word-exams`. An exam's shared skill graph is kept per language, and only once that language's words are whole.
- Only a language goal's tested content (listening scripts, passages, speaking prompts) stays in the tested language.
