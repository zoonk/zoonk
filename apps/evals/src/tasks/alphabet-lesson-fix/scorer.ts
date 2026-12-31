import { isDeepStrictEqual } from "node:util";
import { type TaskCodeChecks } from "@/lib/types";
import {
  type PublishedAlphabetLesson,
  listAlphabetScreens,
  pickWholeLesson,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import {
  type ReadingCheck,
  checkReadingFix,
} from "@zoonk/core/library/language/reading/reading-lesson-validator";
import { alphabetAnswerKeys } from "../alphabet-lesson/answer-keys";
import { type AlphabetLessonFixInput } from "./test-cases";

/** Every problem a case gives is real, so a part it names has to change. */
function checkChanged({
  fixed,
  lesson,
  screen,
}: Pick<AlphabetLessonFixInput, "lesson"> & {
  fixed: PublishedAlphabetLesson;
  screen: number | null;
}): ReadingCheck {
  const read = (content: PublishedAlphabetLesson) =>
    screen === null ? pickWholeLesson(content) : listAlphabetScreens(content)[screen];

  return {
    passed: !isDeepStrictEqual(read(lesson), read(fixed)),
    problem:
      screen === null ? "The whole lesson wasn't changed." : `Screen ${screen + 1} wasn't changed.`,
  };
}

export const checkAlphabetLessonFixOutput: TaskCodeChecks = ({ output, testCase }) => {
  const { lesson, problems: given, targetLanguage } = testCase.userInput as AlphabetLessonFixInput;
  const fixed = JSON.parse(output) as PublishedAlphabetLesson;

  const checks = [
    ...given.map(({ screen }) => checkChanged({ fixed, lesson, screen })),
    ...checkReadingFix({ fixed, lesson, targetLanguage }),
  ];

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
