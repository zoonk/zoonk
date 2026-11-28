import { type ChangedFile, type Flag } from "./diff-audit.mts";

/**
 * `pnpm verify:diff --plan` turns the changed paths into the commands `.agents/guides/checks.md`
 * and the verify skill's sizing ask for. A check runs before each commit or before the PR is marked
 * ready; what a path can't tell becomes a question.
 */
export type Stage = "commit" | "ready";

export type PlannedCheck = {
  /** A shell command, or a step done by hand in the running app (`kind: "step"`). */
  command: string;
  evidence: string;
  id: string;
  kind: "command" | "step";
  needs: string[];
  stage: Stage;
  why: string;
};

export type PlanQuestion = { id: string; ifYes: string; paths: string[]; question: string };

export type Plan = { checks: PlannedCheck[]; questions: PlanQuestion[] };

export type Workspace = { dir: string; name: string; scripts: string[] };

export type PlanInput = {
  base: string;
  deleted: string[];
  files: ChangedFile[];
  flags: Flag[];
  tracked: string[];
  workspaces: Workspace[];
};

export const CODE = /\.[cm]?[jt]sx?$/u;

export function check(
  id: string,
  command: string,
  why: string,
  details: Partial<Pick<PlannedCheck, "evidence" | "needs" | "stage">> = {},
): PlannedCheck {
  return {
    command,
    evidence: "exit 0",
    id,
    kind: "command",
    needs: [],
    stage: "commit",
    why,
    ...details,
  };
}
