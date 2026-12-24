import { type AiTool, type SchoolSettings } from "../schools/school-settings";

/** Plans and tests hold nothing about a student. What reads about one is off until the school turns it on. */
const ON_FROM_THE_START: ReadonlySet<AiTool> = new Set(["plansAndTests"]);

export function isAiToolOn({ aiTools }: Pick<SchoolSettings, "aiTools">, tool: AiTool): boolean {
  return aiTools[tool] ?? ON_FROM_THE_START.has(tool);
}
