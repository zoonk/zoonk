import {
  checkGooglePlayRenewal,
  listDueGooglePlayRenewals,
} from "@zoonk/core/subscriptions/check-google-play-renewal";

export async function listDueGooglePlayRenewalsStep(): Promise<string[]> {
  "use step";

  return listDueGooglePlayRenewals();
}

export async function checkGooglePlayRenewalStep(subscriptionId: string): Promise<void> {
  "use step";

  await checkGooglePlayRenewal(subscriptionId);
}
