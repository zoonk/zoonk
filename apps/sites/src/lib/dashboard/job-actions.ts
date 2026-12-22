"use server";

import { saveJobsPage } from "@zoonk/core/brands/openings/jobs-page";
import { refresh } from "next/cache";

/** The company comes from the page's own address, never from the browser. */
export async function saveJobsPageAction(url: string | null) {
  const { status } = await saveJobsPage({ url });

  if (status === "saved") {
    refresh();
  }

  return { status };
}
