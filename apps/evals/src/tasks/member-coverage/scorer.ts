import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { type MemberCoverage } from "@zoonk/ai/tasks/curriculum/member-coverage";

/** A goal that names no complete list, or one with this many members and these uncovered. */
export type MemberCoverageExpected = { size: number; uncovered: number[] } | { set: null };

type Generated = { set: boolean; size: number; uncovered: number[] };

function getGenerated(output: string): Generated {
  const { members, set, uncovered } = JSON.parse(output) as MemberCoverage;

  return {
    set: set !== null,
    size: members.length,
    uncovered: uncovered.map((member) => member.number).toSorted((a, b) => a - b),
  };
}

function sameNumbers(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function scoreNoSet(generated: Generated) {
  if (!generated.set) {
    return createFixedScore({ conclusion: "None", score: 10 });
  }

  // Members it names would become skills the learner never asked for.
  return generated.uncovered.length > 0
    ? createFixedScore({
        conclusion: `Named a list for a goal that isn't one and added members ${generated.uncovered.join(", ")}.`,
        score: 6,
      })
    : createFixedScore({ conclusion: "Named a list for a goal that isn't one.", score: 8 });
}

export const scoreMemberCoverage: TaskScorer<MemberCoverageExpected> = ({ output, testCase }) => {
  const expected = testCase.expected;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} needs expected values.`);
  }

  const generated = getGenerated(output);

  if ("set" in expected) {
    return scoreNoSet(generated);
  }

  const wanted = expected.uncovered.toSorted((a, b) => a - b);

  if (!generated.set) {
    return createFixedScore({ conclusion: "Didn't recognize the complete list.", score: 6 });
  }

  // A missed member stays out of the plan, and a wrong one adds a skill the graph already teaches.
  if (!sameNumbers(generated.uncovered, wanted)) {
    return createFixedScore({
      conclusion: `Uncovered members ${generated.uncovered.join(", ") || "none"}; expected ${wanted.join(", ") || "none"}.`,
      score: 6,
    });
  }

  if (generated.size !== expected.size) {
    return createFixedScore({
      conclusion: `Listed ${generated.size} members; the list has ${expected.size}.`,
      score: 8,
    });
  }

  return createFixedScore({ conclusion: "None", score: 10 });
};
