import { type ScoreStep } from "./types";

const SCORE_STEP_KINDS = ["majorErrors", "minorErrors", "potentialImprovements"] as const;

export function createFixedScore({ conclusion, score }: { conclusion: string; score: number }) {
  const steps: ScoreStep[] = SCORE_STEP_KINDS.map((kind) => ({ conclusion, kind, score }));

  return { score, steps };
}

export function scoreCheckShare(checks: readonly { label: string; passed: boolean }[]) {
  const failed = checks.filter((check) => !check.passed).map((check) => check.label);

  return createFixedScore({
    conclusion: failed.length === 0 ? "None" : `Wrong: ${failed.join("; ")}`,
    score: 6 + (4 * (checks.length - failed.length)) / checks.length,
  });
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

type DropVerdict = {
  name: string;
  /** Why the checker dropped it, or null when it kept it. */
  reason: string | null;
  shouldDrop: boolean;
};

/**
 * A missed flaw reaches every learner who gets the shared content, so a checker that misses one
 * fails; past that bar, the score rises with the share of good ones kept.
 */
export function scoreDrops({
  flawed,
  good,
  verdicts,
}: {
  flawed: string;
  good: string;
  verdicts: readonly DropVerdict[];
}) {
  const wrong = verdicts.filter((verdict) => verdict.shouldDrop);
  const right = verdicts.filter((verdict) => !verdict.shouldDrop);
  const missed = wrong.filter(({ reason }) => reason === null);
  const falseDrops = right.filter(({ reason }) => reason !== null);
  const kept = right.length - falseDrops.length;

  const conclusion = [
    `Caught ${wrong.length - missed.length} of ${wrong.length} ${flawed}; kept ${kept} of ${right.length} ${good}.`,
    ...missed.map(({ name }) => `Missed ${name}.`),
    ...falseDrops.map(({ name, reason }) => `Dropped ${name}: ${reason}`),
  ].join(" ");

  const passingScore = 8 + 2 * (right.length === 0 ? 1 : kept / right.length);

  return createFixedScore({ conclusion, score: missed.length > 0 ? 6 : passingScore });
}
