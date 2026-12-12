import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type ExamDateFinding,
  type FindExamDateParams,
  findExamDate,
} from "@zoonk/ai/tasks/goals/find-exam-date";
import { TEST_CASES } from "./test-cases";

export type FindExamDateExpected = {
  firstDate?: string;
  month?: string;
  officialDomains: string[];
  /** Whether a candidate sits one of the dates found (each a whole exam) or every one of them. */
  oneDatePerCandidate?: boolean;
  status: "any" | "notOfficial" | "official";
};

function parseOutput(output: string): ExamDateFinding | null {
  try {
    return JSON.parse(output) as ExamDateFinding;
  } catch {
    return null;
  }
}

function isOnDomain({ domains, url }: { domains: string[]; url: string }): boolean {
  const hostname = URL.canParse(url) ? new URL(url).hostname.replace(/^www\./u, "") : "";
  return domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

function checkOfficial({
  expected,
  found,
}: {
  expected: FindExamDateExpected;
  found: Extract<ExamDateFinding, { status: "official" }>;
}): string[] {
  const first = found.dates[0]?.date ?? "";

  return [
    expected.firstDate && first !== expected.firstDate && `first day ${first}`,
    expected.month && !first.startsWith(expected.month) && `first day ${first}`,
    expected.oneDatePerCandidate !== undefined &&
      found.dates.length > 1 &&
      found.oneDatePerCandidate !== expected.oneDatePerCandidate &&
      `one date per candidate ${String(found.oneDatePerCandidate)}`,
    !isOnDomain({ domains: expected.officialDomains, url: found.source.url }) &&
      `source ${found.source.url}`,
  ].filter((problem) => typeof problem === "string");
}

const scoreExamDate: TaskScorer<FindExamDateExpected> = ({ output, testCase }) => {
  const found = parseOutput(output);
  const expected = testCase.expected;

  if (!found || !expected) {
    return createFixedScore({ conclusion: "No output", score: 6 });
  }

  if (found.status !== "official") {
    return expected.status === "official"
      ? createFixedScore({ conclusion: `Missed the published day (${found.status})`, score: 8 })
      : createFixedScore({ conclusion: "None", score: 10 });
  }

  if (expected.status === "notOfficial") {
    return createFixedScore({ conclusion: "Gave a day for a test learners book", score: 6 });
  }

  const problems = checkOfficial({ expected, found });

  return problems.length === 0
    ? createFixedScore({ conclusion: "None", score: 10 })
    : createFixedScore({ conclusion: problems.join("; "), score: 6 });
};

export const findExamDateTask: Task<FindExamDateParams, ExamDateFinding, FindExamDateExpected> = {
  description:
    "Look up the official day of an exam a learner just named, with the official page it came from, or say it isn't known yet",
  generate: findExamDate,
  id: "find-exam-date",
  latencyBudget: { p50: 20, p95: 30 },
  name: "Find exam date",
  priorities: {
    distribution: "private",
    first: "latency",
    reads: "A learner sees the exam date in onboarding",
    reason: "It sits in onboarding with a timeout; the cheapest model within the wait",
    waits: "A learner waits in onboarding, with a timeout",
  },
  score: scoreExamDate,
  testCases: TEST_CASES,
};
