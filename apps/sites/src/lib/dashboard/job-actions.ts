"use server";

import { saveJobsPage } from "@zoonk/core/brands/openings/jobs-page";
import { stopPayingForApplicants } from "@zoonk/core/brands/openings/pay-for-applicants";
import { type Unchecked } from "@zoonk/utils/unchecked";

/** The company comes from the page's own address, never from the browser. */
export async function saveJobsPageAction(url: Unchecked<string | null>) {
  if (url !== null && typeof url !== "string") {
    return { status: "invalid" as const };
  }

  const { status } = await saveJobsPage({ url });

  return { status };
}

/** Starting to pay takes an owner's passkey (`payForApplicants`). */
export async function stopPayingAction() {
  const { status } = await stopPayingForApplicants();

  return { status };
}
