import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type ActivityStepContent } from "../activity-templates";
import { type ActivityIssue } from "../define-activity-template";
import { issue } from "../templates/_utils/template-helpers";
import { type SandboxLanguage } from "./program-languages";
import { MAX_TRACE_STEPS, PROGRAM_TIME_LIMIT_MS, type ProgramKind } from "./program-limits";
import { type ProgramRun } from "./program-runs";
import { type ProgramJob } from "./run-programs";
import { compileSeconds, runSeconds } from "./sandbox-languages";

/** `fill` writes what the runs showed into the activity, for one that has none of it from its writer. */
export type ProgramCheck = {
  fill?: (runs: readonly ProgramRun[]) => ActivityStepContent;
  jobs: ProgramJob[];
  judge: (runs: readonly ProgramRun[]) => ActivityIssue[];
};

function failure(run: ProgramRun, kind: ProgramKind | SandboxLanguage): string | null {
  switch (run.status) {
    case "crashed":
      return "stopped the checker, likely by using too much memory";
    case "error": {
      const line = run.error?.line ? ` on line ${run.error.line}` : "";
      return `fails${line}: ${run.error?.message ?? "unknown error"}`;
    }
    case "timeout": {
      if (kind === "javascript" || kind === "python" || kind === "sql") {
        return `doesn't finish within ${PROGRAM_TIME_LIMIT_MS[kind] / MS_PER_SECOND} seconds`;
      }

      const compileLimit = compileSeconds(kind);
      const runLimit = runSeconds(kind);

      return compileLimit
        ? `exceeds the time limit (${compileLimit} seconds to compile, ${runLimit} seconds to run)`
        : `doesn't finish within ${runLimit} seconds`;
    }
    case "tooManySteps":
      return `runs more than ${MAX_TRACE_STEPS} lines; trace a shorter program`;
    case "tooMuchOutput":
      return "prints far more than a lesson shows";
    case "done":
      return null;
    default:
      return null;
  }
}

export function runIssues({
  kind,
  path,
  run,
  what,
}: {
  kind: ProgramKind | SandboxLanguage;
  path: string;
  run: ProgramRun | undefined;
  what: string;
}): ActivityIssue[] {
  const problem = run ? failure(run, kind) : null;
  return problem ? [issue("programFails", path, `${what} ${problem}`)] : [];
}
