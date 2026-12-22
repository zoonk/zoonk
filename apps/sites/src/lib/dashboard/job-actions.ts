"use server";

import { saveJobsPage } from "@zoonk/core/brands/openings/jobs-page";
import { stopPayingForApplicants } from "@zoonk/core/brands/openings/pay-for-applicants";
import { refresh } from "next/cache";

/** The company comes from the page's own address, never from the browser. */
export async function saveJobsPageAction(url: string | null) {
  const { status } = await saveJobsPage({ url });

  if (status === "saved") {
    refresh();
  }

  return { status };
}

/** Starting to pay takes an owner's passkey (`payForApplicants`). */
export async function stopPayingAction() {
  const { status } = await stopPayingForApplicants();

  if (status === "saved") {
    refresh();
  }

  return { status };
}
