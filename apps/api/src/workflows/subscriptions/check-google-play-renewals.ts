import { settle } from "../_shared/workflow-report";
import {
  checkGooglePlayRenewalStep,
  listDueGooglePlayRenewalsStep,
} from "./steps/google-play-renewal-steps";

/** One Google doesn't answer for stays due, so the next day asks again. */
export async function checkGooglePlayRenewals(): Promise<number> {
  const ids = await listDueGooglePlayRenewalsStep();

  await settle(
    "googlePlayRenewals",
    ids.map((id) => checkGooglePlayRenewalStep(id)),
  );

  return ids.length;
}
