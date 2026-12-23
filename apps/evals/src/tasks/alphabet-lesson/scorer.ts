import { type CodeCheckResult, type TaskCodeChecks } from "@/lib/types";
import {
  type AlphabetLessonContent,
  type GenerateAlphabetLessonParams,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import { buildAlphabetLessonSteps } from "@zoonk/core/library/language/alphabet/alphabet-lesson-steps";
import { checkAlphabetLesson } from "@zoonk/core/library/language/alphabet/alphabet-lesson-validator";
import { alphabetAnswerKeys } from "./answer-keys";

function checkLesson({
  output,
  targetLanguage,
}: {
  output: string;
  targetLanguage: string;
}): CodeCheckResult {
  const lesson = JSON.parse(output) as AlphabetLessonContent;
  const checks = checkAlphabetLesson({ lesson, targetLanguage });
  const steps = buildAlphabetLessonSteps({ audioUrls: new Map(), content: lesson });

  return {
    blockingProblems: steps.some((step) => step.kind === "alphabet")
      ? []
      : ["The lesson did not contain any usable alphabet symbols."],
    criteria: ["accuracy"],
    ...alphabetAnswerKeys({ lesson, steps }),
    passed: checks.filter((check) => check.passed).length,
    problems: checks.flatMap((check) => (check.passed ? [] : [check.problem])),
    total: checks.length,
  };
}

export const checkAlphabetLessonOutput: TaskCodeChecks = ({ output, testCase }) => {
  const { targetLanguage } = testCase.userInput as GenerateAlphabetLessonParams;

  return checkLesson({ output, targetLanguage });
};
