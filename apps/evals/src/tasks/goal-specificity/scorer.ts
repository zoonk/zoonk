import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import {
  type GoalSpecificitySchema,
  goalSpecificitySchema,
} from "@zoonk/ai/tasks/identity/goal-specificity";
import { isJsonObject, parseJsonOrNull } from "@zoonk/utils/json";
import { normalizeString } from "@zoonk/utils/string";

export type GoalSpecificityExpected = {
  privateCourse: boolean;
  /** Any one of them names the shared subject. */
  generalKeywords: string[];
  /** Every one must stay in the shared subject, such as each subject an exam period covers. */
  requiredKeywords?: string[];
  /** None may appear in the shared subject, such as "become" turning an interview into a career. */
  forbiddenKeywords?: string[];
  personalKeywords: string[];
  noPersonalDetails?: boolean;
};

function includesText(haystack: string | null, needle: string): boolean {
  return normalizeString(haystack ?? "").includes(normalizeString(needle));
}

function getSplitProblems({
  expected,
  split,
}: {
  expected: GoalSpecificityExpected;
  split: GoalSpecificitySchema;
}): string[] {
  const details = split.personalDetails.join(" | ");

  const missingGeneral =
    !expected.privateCourse &&
    !expected.generalKeywords.some((keyword) => includesText(split.generalGoal, keyword));

  return [
    split.personalDetails.some((item) => !item.trim()) && "Blank personal detail.",
    expected.noPersonalDetails &&
      split.personalDetails.length > 0 &&
      "Invented personal details for a general audience.",
    missingGeneral && `generalGoal "${split.generalGoal}" doesn't name the shared subject.`,
    ...(expected.requiredKeywords ?? []).map(
      (keyword) =>
        !includesText(split.generalGoal, keyword) &&
        `generalGoal "${split.generalGoal}" dropped "${keyword}".`,
    ),
    ...(expected.forbiddenKeywords ?? []).map(
      (keyword) =>
        includesText(split.generalGoal, keyword) &&
        `generalGoal "${split.generalGoal}" widened the goal with "${keyword}".`,
    ),
    expected.privateCourse && split.generalGoal !== null && "A private goal kept a generalGoal.",
    ...expected.personalKeywords.flatMap((keyword) => [
      !includesText(details, keyword) && `"${keyword}" is missing from personalDetails.`,
      includesText(split.generalGoal, keyword) && `"${keyword}" leaked into generalGoal.`,
    ]),
  ].filter((problem): problem is string => typeof problem === "string");
}

export const scoreGoalSpecificity: TaskScorer<GoalSpecificityExpected> = ({ output, testCase }) => {
  const parsed = parseJsonOrNull(output);
  const expected = testCase.expected;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} needs expected values.`);
  }

  const classification = {
    expected: String(expected.privateCourse),
    predicted:
      isJsonObject(parsed) && typeof parsed.privateCourse === "boolean"
        ? String(parsed.privateCourse)
        : null,
  };

  const split = goalSpecificitySchema.safeParse(parsed);

  const problems = split.success
    ? getSplitProblems({ expected, split: split.data })
    : [
        "Expected a boolean privateCourse, a string or null generalGoal and a list of strings for personalDetails.",
      ];

  const correct = classification.expected === classification.predicted;

  const conclusion = [!correct && `Expected privateCourse ${classification.expected}.`, ...problems]
    .filter(Boolean)
    .join(" ");

  const splitScore = problems.length === 0 ? 10 : 8;

  return {
    ...createFixedScore({
      conclusion: conclusion || "None",
      score: correct && split.success ? splitScore : 6,
    }),
    classification,
    codeCheck: { passed: Number(problems.length === 0), problems, total: 1 },
  };
};
