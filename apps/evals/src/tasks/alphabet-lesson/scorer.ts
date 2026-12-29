import { type TaskCodeChecks } from "@/lib/types";
import {
  type AlphabetLessonContent,
  type GenerateAlphabetLessonParams,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import { buildAlphabetLessonSteps } from "@zoonk/core/library/language/alphabet/alphabet-lesson-steps";
import { checkAlphabetLesson } from "@zoonk/core/library/language/alphabet/alphabet-lesson-validator";
import { buildReadingWordChecks } from "@zoonk/core/library/language/alphabet/reading-word-checks";
import { alphabetAnswerKeys } from "./answer-keys";

export const checkAlphabetLessonOutput: TaskCodeChecks = ({ output, testCase }) => {
  const { reads, signs, targetLanguage, words } =
    testCase.userInput as GenerateAlphabetLessonParams;

  const lesson = JSON.parse(output) as AlphabetLessonContent;
  const taught = new Set(lesson.letters.map(({ symbol }) => symbol.trim().normalize("NFC")));
  const missing = signs.filter((sign) => !taught.has(sign.normalize("NFC")));
  const checks = checkAlphabetLesson({ lesson, targetLanguage });

  const steps = buildAlphabetLessonSteps({
    audioUrls: new Map(),
    content: lesson,
    reading: buildReadingWordChecks({ reads, words }),
  });

  return {
    blockingProblems: missing.map((sign) => `The lesson has no card for “${sign}”.`),
    criteria: ["accuracy"],
    ...alphabetAnswerKeys({ lesson, steps }),
    passed: checks.filter((check) => check.passed).length,
    problems: checks.flatMap((check) => (check.passed ? [] : [check.problem])),
    total: checks.length,
  };
};
