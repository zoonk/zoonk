import { calculateScore, hasValidScore } from "./score-calculation";
import { type FailureReason, type TaskEvalResults } from "./types";

const FAILURE_REASONS = ["schema", "provider", "other", "unknown"] as const;
type ReportedFailureReason = FailureReason | "unknown";

export type EvalSummary = {
  attempted: number;
  generated: number;
  scored: number;
  labelOnly: number;
  averageScore: number | null;
  codeChecks: { passed: number; total: number } | null;
  failures: Record<ReportedFailureReason, number>;
};

export function aggregateEvalResults({
  outputs,
  results,
  failedRuns = [],
}: Pick<TaskEvalResults, "outputs" | "results" | "failedRuns">): EvalSummary {
  const scored = results.filter((result) => hasValidScore(result));
  const codeChecked = results.flatMap((result) => (result.codeCheck ? [result.codeCheck] : []));

  const totalScore = scored.reduce((total, result) => total + calculateScore(result), 0);

  function countFailures(reason: ReportedFailureReason): number {
    return failedRuns.filter((run) => (run.reason ?? "unknown") === reason).length;
  }

  return {
    attempted: outputs.length + failedRuns.length,
    averageScore: scored.length === 0 ? null : totalScore / scored.length,
    codeChecks:
      codeChecked.length === 0
        ? null
        : {
            passed: codeChecked.reduce((total, check) => total + check.passed, 0),
            total: codeChecked.reduce((total, check) => total + check.total, 0),
          },
    failures: {
      other: countFailures("other"),
      provider: countFailures("provider"),
      schema: countFailures("schema"),
      unknown: countFailures("unknown"),
    },
    generated: outputs.length,
    labelOnly: results.filter((result) => result.classification?.labelOnly).length,
    scored: scored.length,
  };
}

export function formatAverageScore({ averageScore, labelOnly }: EvalSummary): string {
  if (labelOnly > 0 && averageScore === null) {
    return "classification only";
  }

  return averageScore?.toFixed(2) ?? "—";
}

export function formatCodeChecks({ codeChecks }: EvalSummary): string {
  return codeChecks ? `${codeChecks.passed}/${codeChecks.total} parts passed` : "—";
}

export function formatFailureCounts(summary: EvalSummary): string {
  return FAILURE_REASONS.map((reason) => `${reason}: ${summary.failures[reason]}`).join(", ");
}

export const HISTORICAL_ATTEMPTS_NOTE =
  "Recorded attempts are a lower bound for historical runs: older failures may not have been saved.";
