import { settle } from "../_shared/workflow-report";
import { readSchoolWritingStep, takeSchoolWritingStep } from "./steps/school-writing-steps";

/**
 * Reads what students handed in before their teachers do, each text on its own, so one that fails holds
 * nobody else's. What isn't read by the end is taken again later, and a teacher never waits for it.
 */
export async function schoolWritingWorkflow(): Promise<{ taken: number }> {
  "use workflow";

  const owed = await takeSchoolWritingStep();

  await settle(
    "readSchoolWriting",
    owed.map((one) => readSchoolWritingStep(one)),
  );

  return { taken: owed.length };
}
