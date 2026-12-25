import { type TaskCodeChecks } from "@/lib/types";
import { type PublishedAlphabetLesson } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { checkAlphabetFix } from "@zoonk/core/library/language/alphabet/alphabet-lesson-validator";
import { alphabetAnswerKeys } from "../alphabet-lesson/answer-keys";
import { type AlphabetLessonFixInput } from "./test-cases";

export const checkAlphabetLessonFixOutput: TaskCodeChecks = ({ output, testCase }) => {
  const { lesson, problems: given, targetLanguage } = testCase.userInput as AlphabetLessonFixInput;
  const fixed = JSON.parse(output) as PublishedAlphabetLesson;

  const checks = checkAlphabetFix({ fixed, lesson, problems: given, targetLanguage });

  const problems = checks.flatMap((check) => (check.passed ? [] : [check.problem]));

  return {
    blockingProblems: problems,
    criteria: ["fixed"],
    ...alphabetAnswerKeys({ lesson: fixed }),
    passed: checks.filter((check) => check.passed).length,
    problems,
    total: checks.length,
  };
};
