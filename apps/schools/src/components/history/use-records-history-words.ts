"use client";

import { useExtracted } from "next-intl";

/** The plan a school pays, and its records taken out, kept or deleted. */
export function useRecordsHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    changePlan: t("Plan changed"),
    endHold: t("Records can be deleted again"),
    forgetChildRecords: t("A student’s records deleted"),
    holdRecords: t("Records kept from being deleted"),
    takeChildRecords: t("A student’s records downloaded"),
    takeSchoolRecords: t("Everything downloaded, private records too"),
  };
}
