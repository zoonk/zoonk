import { type Task } from "@/lib/types";
import { type LanguageLessonTip } from "@zoonk/ai/tasks/language/language-lesson";
import { generateLanguageLessonTip } from "@zoonk/ai/tasks/language/language-lesson-tip";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import {
  LANGUAGE_LESSON_TIP_CRITERIA,
  checkLanguageLessonTip,
  scoreLanguageLessonTip,
} from "./scorer";
import { type LanguageLessonTipInput, TEST_CASES } from "./test-cases";

export const languageLessonTipTask: Task<LanguageLessonTipInput, LanguageLessonTip> = {
  codeChecks: checkLanguageLessonTip,
  criteria: [...LANGUAGE_LESSON_TIP_CRITERIA, PLAIN_LANGUAGE_CRITERION],
  description:
    "Write a published language lesson's paragraph tip again as numbered steps, keeping its pattern and facts",
  generate: generateLanguageLessonTip,
  id: "language-lesson-tip",
  name: "Language lesson tip as steps",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A checker and a staff approver read the screen, then every learner of the pair does",
    reason:
      "The screen replaces the tip in a shared lesson, written once for a few hundred lessons",
    waits: "A staff person drafting a batch of fixes",
  },
  score: scoreLanguageLessonTip,
  testCases: TEST_CASES,
};
