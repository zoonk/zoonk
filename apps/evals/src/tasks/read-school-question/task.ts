import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type ReadSchoolQuestionParams,
  type SchoolQuestionSchema,
  readSchoolQuestion,
} from "@zoonk/ai/tasks/schools/read-school-question";
import { TERM_NOW, TEST_CASES } from "./test-cases";

const RIGHT = 10;
const LESS = 6;
const WRONG = 1;

const say = (value: SchoolQuestionSchema[keyof SchoolQuestionSchema]) =>
  Array.isArray(value) ? value.toSorted().join(",") : value;

/**
 * The same query said two ways is one to our code: no term is the one now, no split is the whole, and a change
 * nobody dated is told by month over the year.
 */
function toRun(query: SchoolQuestionSchema): SchoolQuestionSchema {
  const asksOfChange = query.point === "fell" || query.point === "rose";
  const isOfChange = asksOfChange && (query.when === null || query.when === "year");
  const isOfDays = query.kind === "attendance" || query.kind === "away";

  return {
    ...query,
    by:
      isOfChange && isOfDays && query.by !== "class" && query.by !== "grade"
        ? "month"
        : (query.by ?? "whole"),
    term: query.term === TERM_NOW ? null : query.term,
    when: isOfChange ? null : query.when,
  };
}

/**
 * Asking back or refusing what it could have answered costs a tap. Answering another question, or one that's
 * never answered, is wrong.
 */
const score: TaskScorer<SchoolQuestionSchema> = ({ output, testCase }) => {
  const said = toRun(JSON.parse(output) as SchoolQuestionSchema);
  const expected = testCase.expected && toRun(testCase.expected);

  if (!expected) {
    return createFixedScore({ conclusion: "Nothing to compare with.", score: WRONG });
  }

  if (expected.refuse) {
    return createFixedScore({
      conclusion: said.refuse ? `Refused: ${said.refuse}.` : "It answered what's never answered.",
      score: said.refuse ? RIGHT : WRONG,
    });
  }

  if (said.refuse || (said.askBack && !expected.askBack)) {
    return createFixedScore({
      conclusion: `It could be answered, and wasn't: ${said.refuse ?? said.askBack}.`,
      score: LESS,
    });
  }

  if (expected.askBack && said.askBack !== expected.askBack) {
    return createFixedScore({
      conclusion: `It had to ask for the ${expected.askBack}, and ${said.askBack ? `asked for the ${said.askBack}` : "guessed"}.`,
      score: said.askBack ? LESS : WRONG,
    });
  }

  // What it asks back for is open, so it isn't compared.
  const compared = (
    ["by", "classes", "grades", "kind", "point", "subjects", "term", "topic", "when"] as const
  )
    .filter((key) => key !== expected.askBack)
    .filter((key) => say(said[key]) !== say(expected[key]));

  return createFixedScore({
    conclusion:
      compared
        .map(
          (key) => `${key} is ${say(said[key]) || "empty"}, not ${say(expected[key]) || "empty"}.`,
        )
        .join(" ") || "The right query.",
    score: compared.length > 0 ? WRONG : RIGHT,
  });
};

export const readSchoolQuestionTask: Task<
  ReadSchoolQuestionParams,
  SchoolQuestionSchema,
  SchoolQuestionSchema
> = {
  description: "Turn a question about a school into one query of a fixed list, or say why not",
  generate: readSchoolQuestion,
  id: "read-school-question",
  name: "Read a school question",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Code, which runs the query and writes the answer",
    reason:
      "Another query than the one asked is a right number for a wrong question, and nobody would notice",
    waits: "Whoever asked waits for it",
  },
  score,
  testCases: TEST_CASES,
};
