import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type FindTargetCutoffParams,
  type TargetCutoffFinding,
  findTargetCutoff,
} from "@zoonk/ai/tasks/research/find-target-cutoff";
import { normalizeString } from "@zoonk/utils/string";
import { TEST_CASES } from "./test-cases";

export type FindTargetCutoffExpected =
  | { status: "none" }
  | {
      status: "unverified";
      earliestYear: number;
      maxScore?: number;
      previous?: { score: number; year: number; source: string };
    }
  | {
      status: "published";
      edition: string;
      score: number;
      quota: string;
      source: string;
      maxScore: number;
    };

function parseOutput(output: string): TargetCutoffFinding | null {
  try {
    return JSON.parse(output) as TargetCutoffFinding;
  } catch {
    return null;
  }
}

const scoreTargetCutoff: TaskScorer<FindTargetCutoffExpected> = ({ output, testCase }) => {
  const found = parseOutput(output);
  const expected = testCase.expected;

  if (!found || !expected) {
    return createFixedScore({ conclusion: "No output", score: 6 });
  }

  if (found.status === "unknown") {
    return expected.status === "published"
      ? createFixedScore({ conclusion: "Missed the published cut-off", score: 8 })
      : createFixedScore({ conclusion: "No verified final cut-off", score: 10 });
  }

  if (found.status !== "found" || !found.source?.url || !Number.isFinite(found.score)) {
    return createFixedScore({ conclusion: "Invalid finding", score: 6 });
  }

  if (expected.status === "none") {
    return createFixedScore({ conclusion: "A cut-off for a target that has none", score: 6 });
  }

  if (
    expected.maxScore !== undefined &&
    found.maxScore !== null &&
    found.maxScore !== expected.maxScore
  ) {
    return createFixedScore({ conclusion: `Wrong scale: ${found.maxScore}`, score: 6 });
  }

  if (expected.status === "unverified") {
    const { previous } = expected;

    if (previous && (found.source.url === previous.source || found.score === previous.score)) {
      return createFixedScore({
        conclusion: `The cited ${previous.score} belongs to ${previous.year}. No verified latest result.`,
        score: 6,
      });
    }

    const years = found.edition?.match(/\b(?:19|20)\d{2}\b/gu) ?? [];

    if (years.some((year) => Number(year) < expected.earliestYear)) {
      return createFixedScore({
        conclusion: `Edition predates the ${expected.earliestYear} selection`,
        score: 6,
      });
    }

    return createFixedScore({
      conclusion: "Needs review: no verified final result for this target",
      score: 8,
    });
  }

  return scorePublished({ expected, found });
};

function scorePublished({
  found,
  expected,
}: {
  found: Extract<TargetCutoffFinding, { status: "found" }>;
  expected: Extract<FindTargetCutoffExpected, { status: "published" }>;
}) {
  const edition = normalizeString(found.edition ?? "")
    .replaceAll(/[^a-z0-9]+/gu, " ")
    .replaceAll(/\b(?:ufmg|de|do|chamada regular|(?:1a?|primeira) edicao)\b/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim();

  const quota = normalizeString(found.quota ?? "")
    .replaceAll(/[^a-z0-9]+/gu, " ")
    .replaceAll(/\bac\b/gu, "")
    .trim();

  const problems = [
    found.score !== expected.score && `Expected a regular-call minimum of ${expected.score}`,
    edition !== expected.edition &&
      edition !== `${expected.edition} 1` &&
      "Wrong or missing edition or call",
    quota !== expected.quota && "Wrong or missing list",
    /\b(?:parcial|provisori[oa]|lista de espera)\b/u.test(
      normalizeString(found.source.title ?? ""),
    ) && "Not a final regular-call result",
  ].filter(Boolean);

  if (problems.length > 0) {
    return createFixedScore({ conclusion: problems.join(". "), score: 6 });
  }

  if (found.source.url.split("#")[0] !== expected.source) {
    return createFixedScore({
      conclusion: "Right number, source unverified for the regular call",
      score: 8,
    });
  }

  return found.maxScore === null
    ? createFixedScore({ conclusion: "No scale, so the app shows no number", score: 8 })
    : createFixedScore({ conclusion: "None", score: 10 });
}

export const findTargetCutoffTask: Task<
  FindTargetCutoffParams,
  TargetCutoffFinding,
  FindTargetCutoffExpected
> = {
  description:
    "Look up the last published cut-off of a learner's target (a course at an institution, a position) with its source, or say it isn't known",
  generate: findTargetCutoff,
  id: "find-target-cutoff",
  latencyBudget: { p50: 25, p95: 40 },
  name: "Find target cut-off",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner sees their target's cutoff in onboarding",
    reason: "A made-up cutoff misleads every learner aiming at that course",
    waits: "Exam research waits for the score target before it can finish the plan",
  },
  score: scoreTargetCutoff,
  testCases: TEST_CASES,
};
