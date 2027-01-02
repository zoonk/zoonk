import { type SchoolFacts } from "../access/school-facts";
import { type AiTool, type SchoolSettings } from "../schools/school-settings";

/**
 * Plans, tests and a question about the school's numbers hold nothing about a student, a family who can't read a message didn't get it, and
 * nobody learns to speak a language without being heard. What writes to a student or reads their work is off until the school turns it on.
 */
const ON_FROM_THE_START: ReadonlySet<AiTool> = new Set([
  "messages",
  "plansAndTests",
  "questions",
  "readAloud",
]);

/** What the school chose, whatever it has left this month. For its own settings, and for looking for danger. */
export function isAiToolChosen(
  { aiTools }: Pick<SchoolSettings, "aiTools">,
  tool: AiTool,
): boolean {
  return aiTools[tool] ?? ON_FROM_THE_START.has(tool);
}

/** Whether somebody may start something with it now. */
export function isAiToolOn(
  { aiStop, settings }: Pick<SchoolFacts, "aiStop" | "settings">,
  tool: AiTool,
): boolean {
  return aiStop === null && isAiToolChosen(settings, tool);
}
