# Exams in the learner's language

Zoonk shows learners only its app languages, always the learner's own (`goal.language`). An exam's official documents are a source for what to cover, never text a learner reads.

- An exam has one record, read from its official documents in their language (`ExamBlueprint`). Research, identity, freshness and staff fixes work on it as written.
- Learners, and every prompt that writes for them, see the exam only through core's learner-exam reader (`packages/core/src/library/exams/words/learner-exam.ts`, or `readLearnerExamBlueprint` on a GET path), in the goal's language. The names it gives are the keys plans, picks and areas store, so both sides of a match go through it.
- Official-language text on a learner's screen is a missing word to add to `ExamBlueprintWords`, never a reason to read the exam again in another language, show the official wording, or add a second set of keys.
- The API's `ensureExamWords` writes the words in a workflow before a goal is linked to the exam, a stored exam is shown or a graph is built. No GET translates.
- A read falls back to the official text and logs the exam's id. A path that saves a name or exam text reads with `wording: "store"`, which throws instead, so a fallback is never stored.
- Words are added once and kept. A staff content fix on `ExamBlueprintWords` rewords one, and renames what plans, picks, the shared graph and results stored under the old wording in the same transaction (`renameExamNames`). An exam's shared skill graph is kept per language, and only once that language's words are whole.
- Only a language goal's tested content (listening scripts, passages, speaking prompts) stays in the tested language.
