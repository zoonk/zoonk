import { listCardSchools, tendSchoolBill } from "@zoonk/core/schools/billing/sync-card-plan";

export async function listCardSchoolsStep(): Promise<string[]> {
  "use step";

  return listCardSchools();
}

/** Reads the plan from Stripe again, so a step that runs twice finds nothing left to do. */
export async function tendSchoolBillStep(schoolId: string): Promise<void> {
  "use step";

  await tendSchoolBill(schoolId);
}
