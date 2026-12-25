import { type ScoreStep } from "./types";

const SCORE_STEP_KINDS = ["majorErrors", "minorErrors", "potentialImprovements"] as const;

export function createFixedScore({ conclusion, score }: { conclusion: string; score: number }) {
  const steps: ScoreStep[] = SCORE_STEP_KINDS.map((kind) => ({ conclusion, kind, score }));

  return { score, steps };
}

export function summarizeChecks(checks: readonly { passed: boolean; problem: string }[]) {
  const problems = checks.filter((check) => !check.passed).map((check) => check.problem);
  return { passed: checks.length - problems.length, problems, total: checks.length };
}

export function scoreFlaws(flaws: readonly string[]) {
  return createFixedScore({
    conclusion: flaws.join(". ") || "None",
    score: flaws.length > 0 ? 1 : 10,
  });
}
