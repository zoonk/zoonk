import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type FindSubjectQuestionsParams,
  type SubjectQuestionsFinding,
  findSubjectQuestions,
} from "@zoonk/ai/tasks/research/find-subject-questions";
import { TEST_CASES } from "./test-cases";

export type FindSubjectQuestionsExpected = {
  /** Uses 1-based subject numbers; empty accepts unknown or a self-consistent answer. */
  counts: Record<number, number>;
  /** `unknown` when no edition the current board ran had these subjects. */
  status: "any" | "found" | "unknown";
};

function parseOutput(output: string): SubjectQuestionsFinding | null {
  try {
    return JSON.parse(output) as SubjectQuestionsFinding;
  } catch {
    return null;
  }
}

function findWrongCounts({
  expected,
  questions,
}: {
  expected: FindSubjectQuestionsExpected;
  questions: readonly (number | null)[];
}): string[] {
  return Object.entries(expected.counts).flatMap(([subject, count]) => {
    const found = questions[Number(subject) - 1];
    return found === count ? [] : [`subject ${subject}: ${found ?? "none"} instead of ${count}`];
  });
}

const scoreSubjectQuestions: TaskScorer<FindSubjectQuestionsExpected> = ({ output, testCase }) => {
  const found = parseOutput(output);
  const expected = testCase.expected;

  if (!found || !expected) {
    return createFixedScore({ conclusion: "No output", score: 6 });
  }

  if (found.status !== "found") {
    return expected.status === "found"
      ? createFixedScore({ conclusion: "Missed the published distribution", score: 8 })
      : createFixedScore({ conclusion: "None", score: 10 });
  }

  if (expected.status === "unknown") {
    return createFixedScore({
      conclusion: `Counted ${found.edition ?? "an edition"} from ${found.source.url}`,
      score: 6,
    });
  }

  const wrong = findWrongCounts({ expected, questions: found.questions });

  return wrong.length === 0
    ? createFixedScore({ conclusion: "None", score: 10 })
    : createFixedScore({ conclusion: wrong.join("; "), score: 6 });
};

export const findSubjectQuestionsTask: Task<
  FindSubjectQuestionsParams,
  SubjectQuestionsFinding,
  FindSubjectQuestionsExpected
> = {
  description:
    "Look up how many questions each of an exam's subjects got in its latest edition, with the page that gives them, or say it isn't known",
  generate: findSubjectQuestions,
  id: "find-subject-questions",
  latencyBudget: { p50: 25, p95: 40 },
  name: "Find subject questions",
  priorities: {
    distribution: "shared",
    first: "latency",
    reads: "Code records the exam's subject questions",
    reason: "A plan waits on it, at low reasoning",
    waits: "The workflow prepares question counts before the plan needs them",
  },
  score: scoreSubjectQuestions,
  testCases: TEST_CASES,
};
