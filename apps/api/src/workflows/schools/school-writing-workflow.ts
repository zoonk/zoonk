import { settle } from "../_shared/workflow-report";
import {
  readSchoolWritingStep,
  takeSchoolWritingStep,
  watchSchoolWordsStep,
} from "./steps/school-writing-steps";

/**
 * Reads what students handed in before their teachers do, each text on its own, so one that fails holds
 * nobody else's, and looks in what students wrote for one who needs a person. What isn't done by the end is
 * taken again later, and a teacher never waits for it.
 */
export async function schoolWritingWorkflow(): Promise<{ taken: number }> {
  "use workflow";

  const { toRead, toWatch } = await takeSchoolWritingStep();

  await Promise.all([
    settle(
      "readSchoolWriting",
      toRead.map((one) => readSchoolWritingStep(one)),
    ),
    settle(
      "watchSchoolWords",
      toWatch.map((one) => watchSchoolWordsStep(one)),
    ),
  ]);

  return { taken: toRead.length + toWatch.length };
}
