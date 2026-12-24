import { settle } from "../_shared/workflow-report";
import { countSchoolTryStep, takeSchoolTriesStep } from "./steps/school-try-steps";

/** Works a closed term out again for whoever got more time in one of its tests, once that time is over. */
export async function schoolTriesWorkflow(): Promise<{ counted: number }> {
  "use workflow";

  const tries = await takeSchoolTriesStep();

  await settle(
    "countSchoolTry",
    tries.map((owed) => countSchoolTryStep(owed)),
  );

  return { counted: tries.length };
}
