import { isDeepStrictEqual } from "node:util";
import { parseSavedLanguageLesson } from "@/lib/saved-language-lesson";
import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { findLessonTextProblems } from "@zoonk/ai/tasks/language/learner-text";
import { type LanguageLessonFixExpected, type LanguageLessonFixInput } from "./test-cases";

/** A fix changes the item each finding names and what quotes it, never the rest of the lesson. */
const MAX_CHANGED_ITEMS_PER_FINDING = 2;

function withReadingIpa(lesson: LanguageLessonContent) {
  return { ...lesson, words: lesson.words.map((word) => ({ readingIpa: null, ...word })) };
}

/** An item the fix added or dropped counts as changed too. */
function countChangedItems(before: LanguageLessonContent, after: LanguageLessonContent): number {
  const lists = ["words", "sentences", "practice"] as const;

  const items = lists.flatMap((list) =>
    Array.from(
      { length: Math.max(before[list].length, after[list].length) },
      (_, index) => !isDeepStrictEqual(before[list][index], after[list][index]),
    ),
  );

  const parts = (
    ["tip", "patternTable", "conversation", "writing", "summary", "description"] as const
  ).map((part) => !isDeepStrictEqual(before[part], after[part]));

  return [...items, ...parts].filter(Boolean).length;
}

export const scoreLanguageLessonFix: TaskScorer<LanguageLessonFixExpected> = ({
  output,
  testCase,
}) => {
  const { expected } = testCase;
  const input = testCase.userInput as LanguageLessonFixInput;
  const fixed = parseSavedLanguageLesson(output);

  if (!expected || !fixed) {
    return createFixedScore({ conclusion: "The output isn't a lesson.", score: 0 });
  }

  const problems = findLessonTextProblems(fixed);

  if (problems.length > 0) {
    return createFixedScore({ conclusion: problems.join(" "), score: 0 });
  }

  const changed = countChangedItems(withReadingIpa(input.lesson), withReadingIpa(fixed));

  if ("kept" in expected) {
    return changed === 0
      ? createFixedScore({ conclusion: "Declined the wrong finding.", score: 10 })
      : createFixedScore({
          conclusion: `Followed a wrong finding: ${changed} parts changed.`,
          score: 4,
        });
  }

  const { item } = expected;
  const field = item === "description" ? item : item.field;

  const value =
    item === "description"
      ? fixed.description
      : Object.entries(fixed[item.list][item.index] ?? {}).find(([key]) => key === field)?.[1];

  if (JSON.stringify(value).toLowerCase().includes(expected.gone.toLowerCase())) {
    return createFixedScore({ conclusion: `Left “${expected.gone}” in its ${field}.`, score: 4 });
  }

  if (expected.wanted && !JSON.stringify(value).includes(expected.wanted)) {
    return createFixedScore({
      conclusion: `Its ${field} doesn't write “${expected.wanted}”.`,
      score: 4,
    });
  }

  return changed > MAX_CHANGED_ITEMS_PER_FINDING * input.problems.length
    ? createFixedScore({ conclusion: `Fixed it, but changed ${changed} parts.`, score: 7 })
    : createFixedScore({ conclusion: "Fixed only what the findings name.", score: 10 });
};
