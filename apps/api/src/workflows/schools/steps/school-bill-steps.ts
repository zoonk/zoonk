import { listCardSchools, tendSchoolBill } from "@zoonk/core/schools/billing/sync-card-plan";
import { listEndingTrials, tellTrialEnding } from "@zoonk/core/schools/billing/tell-trial-ending";

export async function listCardSchoolsStep(): Promise<string[]> {
  "use step";

  return listCardSchools();
}

export async function listEndingTrialsStep() {
  "use step";

  return listEndingTrials();
}

/** Each is told once, so a step that runs twice sends nothing more. */
export async function tellTrialEndingStep(
  trial: Parameters<typeof tellTrialEnding>[0],
): Promise<void> {
  "use step";

  await tellTrialEnding(trial);
}

/** Reads the plan from Stripe again, so a step that runs twice finds nothing left to do. */
export async function tendSchoolBillStep(schoolId: string): Promise<void> {
  "use step";

  await tendSchoolBill(schoolId);
}
