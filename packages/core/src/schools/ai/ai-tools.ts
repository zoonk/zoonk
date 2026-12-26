import { type AiTool, type SchoolSettings } from "../schools/school-settings";

/**
 * Plans, tests and a question about the school's numbers hold nothing about a student, and a family who can't read a message didn't get it. What
 * reads what a student did is off until the school turns it on.
 */
const ON_FROM_THE_START: ReadonlySet<AiTool> = new Set(["messages", "plansAndTests", "questions"]);

export function isAiToolOn({ aiTools }: Pick<SchoolSettings, "aiTools">, tool: AiTool): boolean {
  return aiTools[tool] ?? ON_FROM_THE_START.has(tool);
}
