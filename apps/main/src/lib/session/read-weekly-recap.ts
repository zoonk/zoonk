"use client";

import { getFromBrowser } from "@/lib/api/browser-api";
import { type WeekSummary } from "@zoonk/core/milestones/contract";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";

/** The week that holds `weekStart`; null when it couldn't be read. */
export async function readWeeklyRecap({
  goalId,
  weekStart,
}: {
  goalId: string;
  weekStart: string;
}): Promise<WeekSummary | null> {
  const contract = safeAsync(() => import("@zoonk/core/milestones/contract"));
  const query = new URLSearchParams({ goalId, timeZone: getLocalTimeZone(), weekStart });
  const response = await getFromBrowser(`/v1/me/weekly-recap?${query}`);

  if (!response?.ok) {
    return null;
  }

  const { data: body } = await safeAsync<unknown>(() => response.json());
  const { data: schemas } = await contract;
  return schemas?.weekSummarySchema.safeParse(body).data ?? null;
}
