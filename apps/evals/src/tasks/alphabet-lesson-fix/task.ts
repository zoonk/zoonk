import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task } from "@/lib/types";
import {
  type PublishedAlphabetLesson,
  fixAlphabetLesson,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { ALPHABET_LESSON_FIX_CRITERIA } from "./criteria";
import { checkAlphabetLessonFixOutput, scoreAlphabetLessonFix } from "./scorer";
import { type AlphabetLessonFixInput, TEST_CASES } from "./test-cases";

export const alphabetLessonFixTask: Task<AlphabetLessonFixInput, PublishedAlphabetLesson> = {
  codeChecks: checkAlphabetLessonFixOutput,
  criteria: [...ALPHABET_LESSON_FIX_CRITERIA, PLAIN_LANGUAGE_CRITERION],
  description:
    "Fix only the parts of an alphabet lesson a reviewer flagged (letter cards, intro screens or the lesson's words), right for the learner's language, and keep everything else as it was",
  generate: fixAlphabetLesson,
  id: "alphabet-lesson-fix",
  name: "Alphabet lesson fix",
  priorities: {
    comparison: {
      criteria: { fixed: "counts", language: "counts", plainLanguage: "counts" },
      preference: "canBlock",
      trade: COMPARISON_TRADES.core,
    },
    distribution: "shared",
    first: "quality",
    reads: "Code applies the fix to a published alphabet lesson that learners read",
    reason: "Fixes reach every learner of the script, and nobody waits on them",
    waits: "Nobody: background work",
  },
  requiresAnswerKeyCheck: true,
  score: scoreAlphabetLessonFix,
  testCases: TEST_CASES,
};
