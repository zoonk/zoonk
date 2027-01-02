import { settle } from "../_shared/workflow-report";
import {
  listCardSchoolsStep,
  listEndingTrialsStep,
  tellTrialEndingStep,
  tendSchoolBillStep,
} from "./steps/school-bill-steps";

/** Once a day, for each school that pays by card. One that fails leaves the others to go on. */
export async function tendSchoolBills(): Promise<void> {
  const schoolIds = await listCardSchoolsStep();

  await settle(
    "schoolBills",
    schoolIds.map((schoolId) => tendSchoolBillStep(schoolId)),
  );
}

/** Once a day, for each trial with a week left or less. */
export async function tellTrialsEnding(): Promise<void> {
  const trials = await listEndingTrialsStep();

  await settle(
    "schoolTrials",
    trials.map((trial) => tellTrialEndingStep(trial)),
  );
}
