import { settle } from "../_shared/workflow-report";
import { takeResultsToTallyStep, tallyResultsStep } from "./steps/school-result-steps";

/** A hundred at a time until none is due. One school that fails leaves the others to go on. */
async function tallySchools(): Promise<void> {
  const owed = await takeResultsToTallyStep();

  if (owed.length > 0) {
    await settle(
      "tallyResults",
      owed.map((school) => tallyResultsStep(school)),
    );

    await tallySchools();
  }
}

/** Counts again what each school's answers changed. */
export async function schoolResultsWorkflow(): Promise<void> {
  "use workflow";

  await tallySchools();
}
