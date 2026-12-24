import { type Rule } from "./notice-rules";

/** `Concern.why` when somebody of the team wants to talk about a student. */
export const TALK = "teamTalk";

/** In the order a meeting reads them: the law's line, then who isn't here, then their work. */
export const RULES = [
  "nearMinimum",
  "awayOften",
  "awayWeekday",
  "notHandedIn",
  "marksFell",
] as const satisfies readonly Rule[];

/** The rules about missing school, which are all a letter about absences may tell of. */
export const ABSENCE_RULES: string[] = ["nearMinimum", "awayOften", "awayWeekday"] satisfies Rule[];

/** Every concern the weekly talk holds. Who asked for somebody, or got locked out, has a page of their own. */
export const TALKS: string[] = [...RULES, TALK];

export function toRule(why: string): Rule | null {
  return RULES.find((rule) => rule === why) ?? null;
}
