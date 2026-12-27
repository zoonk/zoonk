import { type Task } from "@/lib/types";
import {
  type LanguageLessonContent,
  type LanguageLessonParams,
  generateLanguageLesson,
} from "@zoonk/ai/tasks/language/language-lesson";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { LANGUAGE_LESSON_CRITERIA } from "./criteria";
import { checkLanguageLessonOutput } from "./scorer";
import { type LanguageLessonExpected, TEST_CASES } from "./test-cases";

export const languageLessonTask: Task<
  LanguageLessonParams,
  LanguageLessonContent,
  LanguageLessonExpected
> = {
  codeChecks: checkLanguageLessonOutput,
  criteria: [...LANGUAGE_LESSON_CRITERIA, PLAIN_LANGUAGE_CRITERION],
  description:
    "Write a language lesson for one language pair: words with respellings and tips for the learner's language, sentences, a pattern tip with practice, a conversation, writing, summary and description",
  generate: generateLanguageLesson,
  id: "language-lesson",
  name: "Language lesson",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner reads and practices the lesson",
    reason:
      "Shared lessons; the chosen model scored higher at a fraction of the pricier one's cost",
    waits: "Prepared ahead, or a learner waits when it's opened live",
  },
  requiresAnswerKeyCheck: true,
  testCases: TEST_CASES,
};
