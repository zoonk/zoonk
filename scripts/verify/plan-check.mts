import { type ChangedFile, type Flag } from "./diff-audit.mts";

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

/** Quotes a path for bash and zsh only when it holds a character either shell would read, such as `[lang]` or `(app)`. */
export function shellQuote(word: string): string {
  return /^[\w@%+=:,./-]+$/u.test(word) ? word : `'${word.replaceAll("'", String.raw`'\''`)}'`;
}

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
