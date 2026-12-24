import { settle } from "../_shared/workflow-report";
import { planSchoolAskStep, sendSchoolAskStep, takeSchoolAsksStep } from "./steps/school-ask-steps";

/**
 * Tells the people a school named that a student needs one of them. Who hears is written down before
 * anything is sent, so two runs never write to the same person twice.
 */
export async function schoolAsksWorkflow(): Promise<{ told: number }> {
  "use workflow";

  const asks = await takeSchoolAsksStep();

  const planned = await settle(
    "planSchoolAsk",
    asks.map((ask) => planSchoolAskStep(ask)),
  );

  const helpers = planned.flatMap((plan) => (plan.status === "fulfilled" ? plan.value : []));

  await settle(
    "sendSchoolAsk",
    helpers.map((helper) => sendSchoolAskStep(helper)),
  );

  return { told: helpers.length };
}
