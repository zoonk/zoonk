import "server-only";
import { type CompanyPause, getCompanyPause } from "@zoonk/core/brands/billing/get-company-pause";
import { cookies } from "next/headers";

export const PAUSE_COOKIE = "company-pause";

/** Each month's limit is said once, so what they've read is the month it names. */
export function toPauseKey({ backAt }: CompanyPause): string {
  return backAt.toISOString();
}

/** The company's reached limit, until the person has read it. */
export async function getUnreadPause(): Promise<CompanyPause | null> {
  const [jar, pause] = await Promise.all([cookies(), getCompanyPause()]);
  return pause && jar.get(PAUSE_COOKIE)?.value !== toPauseKey(pause) ? pause : null;
}
