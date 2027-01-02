import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type ListColumnsSchema,
  type MatchListColumnsParams,
  matchListColumns,
} from "@zoonk/ai/tasks/schools/match-list-columns";
import { TEST_CASES } from "./test-cases";

/** One for each heading, such as "mother.name.1", and null for one to leave out. */
export type MatchListColumnsExpected = { meanings: (string | null)[] };

const RIGHT = 10;
const LEFT_OUT = 6;
const WRONG = 1;

/** A column left out only loses something. One put in the wrong place fails the case. */
const score: TaskScorer<MatchListColumnsExpected> = ({ output, testCase }) => {
  const { columns } = JSON.parse(output) as ListColumnsSchema;

  const results = (testCase.expected?.meanings ?? []).map((meaning, index) => {
    const column = columns.find(({ heading }) => heading === index);
    const said = column?.what ? `${column.of}.${column.what}.${column.nth}` : null;
    return { index, isMissed: said === null && meaning !== null, isRight: said === meaning, said };
  });

  const wrong = results.filter(({ isMissed, isRight }) => !isMissed && !isRight);
  const missed = results.filter(({ isMissed }) => isMissed);

  const conclusion =
    [
      ...wrong.map(({ index, said }) => `Heading ${index} was called ${said}.`),
      ...missed.map(({ index }) => `Heading ${index} was left out.`),
    ].join(" ") || "Every heading is where it belongs.";

  if (wrong.length > 0) {
    return createFixedScore({ conclusion, score: WRONG });
  }

  return createFixedScore({ conclusion, score: missed.length > 0 ? LEFT_OUT : RIGHT });
};

export const matchListColumnsTask: Task<
  MatchListColumnsParams,
  ListColumnsSchema,
  MatchListColumnsExpected
> = {
  description: "Say what the odd columns of a school's list hold, from their headings alone",
  generate: matchListColumns,
  id: "match-list-columns",
  name: "Match list columns",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Code, which brings the column's values into the school's records",
    reason:
      "A column put in the wrong place writes a stranger into a child's family; one left out can be typed later",
    waits: "A principal who just dropped the list waits for it",
  },
  score,
  testCases: TEST_CASES,
};
