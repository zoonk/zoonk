import { type Task } from "@/lib/types";
import {
  type AlphabetLessonContent,
  type GenerateAlphabetLessonParams,
  generateAlphabetLesson,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { ALPHABET_LESSON_CRITERIA } from "./criteria";
import { checkAlphabetLessonOutput } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const alphabetLessonTask: Task<GenerateAlphabetLessonParams, AlphabetLessonContent> = {
  codeChecks: checkAlphabetLessonOutput,
  criteria: [...ALPHABET_LESSON_CRITERIA, PLAIN_LANGUAGE_CRITERION],
  description:
    "Write a reading lesson for a script the learner can't read: a card for each sign code picked from the chapter's words, its sound for the learner's language, real forms and a short intro (code checks)",
  generate: generateAlphabetLesson,
  id: "alphabet-lesson",
  name: "Alphabet lesson",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner reads the letters, sounds and intro",
    reason: "Written once per script and learner language and reused, so quality spreads its cost",
    waits: "A learner may wait when the lesson is opened before it's written",
  },
  requiresAnswerKeyCheck: true,
  testCases: TEST_CASES,
};
