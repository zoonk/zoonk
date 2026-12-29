"use client";

import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { readFromBrowser } from "../api/read-from-browser";

/** The week that holds `weekStart`; null when it couldn't be read. */
export function readWeeklyRecap({ goalId, weekStart }: { goalId: string; weekStart: string }) {
  const query = new URLSearchParams({ goalId, timeZone: getLocalTimeZone(), weekStart });

  return readFromBrowser(`/v1/me/weekly-recap?${query}`, () =>
    import("@zoonk/core/milestones/contract").then(({ weekSummarySchema }) => weekSummarySchema),
  );
}
