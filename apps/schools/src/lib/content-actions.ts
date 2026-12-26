"use server";

import { getAccount } from "@/lib/signed-in-person";
import { type ContentReport, reportContent } from "@zoonk/core/schools/content/report-content";
import { type Unchecked } from "@zoonk/utils/unchecked";

/** Where our team answers whoever reports something. */
export async function getMyEmailAction(): Promise<string | null> {
  const account = await getAccount();
  return account?.email ?? null;
}

export async function reportContentAction(sent: Unchecked<ContentReport>): Promise<boolean> {
  return reportContent(sent, "web");
}
