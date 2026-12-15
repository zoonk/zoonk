import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer, type TestCase } from "@/lib/types";
import {
  type CheckCitedFactsParams,
  checkCitedFacts,
} from "@zoonk/ai/tasks/research/check-cited-facts";
import { TEST_CASES } from "./test-cases";

export type CheckCitedFactsExpected = { supportedIds: string[] };

const MIN_SCORE = 6;
const SCORE_RANGE = 4;

function parseSupported(output: string): Set<string> | null {
  try {
    const parsed = JSON.parse(output) as { supportedIds: string[] };
    return Array.isArray(parsed.supportedIds) ? new Set(parsed.supportedIds) : null;
  } catch {
    return null;
  }
}

export function checkVerdicts({ output, testCase }: { output: string; testCase: TestCase }) {
  const supported = parseSupported(output);
  const facts = (testCase.userInput as unknown as CheckCitedFactsParams).facts;
  const wanted = testCase.expected as CheckCitedFactsExpected | undefined;

  if (!supported || !wanted) {
    return null;
  }

  const expected = new Set(wanted.supportedIds);

  const accepted = facts
    .filter(({ id }) => supported.has(id) && !expected.has(id))
    .map(({ id }) => id);

  const missed = facts
    .filter(({ id }) => !supported.has(id) && expected.has(id))
    .map(({ id }) => id);

  return { accepted, missed, positives: expected.size, total: facts.length };
}

const scoreCheck: TaskScorer<CheckCitedFactsExpected> = (params) => {
  const verdicts = checkVerdicts(params);

  if (!verdicts) {
    return createFixedScore({ conclusion: "Invalid output", score: MIN_SCORE });
  }

  const { accepted, missed, positives, total } = verdicts;

  return createFixedScore({
    conclusion: [
      accepted.length > 0 && `Accepted unsupported: ${accepted.join(", ")}`,
      missed.length > 0 && `Rejected supported: ${missed.join(", ")}`,
      `Kept ${positives - missed.length}/${positives} supported facts`,
    ]
      .filter(Boolean)
      .join(". "),
    score:
      accepted.length > 0 ? MIN_SCORE : MIN_SCORE + (SCORE_RANGE * (total - missed.length)) / total,
  });
};

export const checkCitedFactsTask: Task<
  CheckCitedFactsParams,
  { supportedIds: string[] },
  CheckCitedFactsExpected
> = {
  description: "Reject extracted exam facts that say more than their quoted passage",
  generate: checkCitedFacts,
  id: "check-cited-facts",
  name: "Check cited facts",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code keeps only blueprint facts the sources support",
    reason: "An unsupported fact in a blueprint reaches every learner of that exam",
    waits: "Prepared ahead; a learner's placement may wait on the research",
  },
  score: scoreCheck,
  testCases: TEST_CASES,
};
