"use client";

import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";

/** How much students do, in the words every page about it has. */
export function useUsageWords() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return {
    /** How many pieces of work a student finished, one with another. */
    sayEach: (each: number | null) =>
      each === null
        ? ""
        : t({
            description:
              "Under a share of students who did some work: how many pieces each did on average, such as “11 per student”.",
            message: "{count, number} per student",
            values: { count: each },
          }),
    /** A month by its first day, with its year when that isn't this one. */
    sayMonth: (month: string) => formatDate(month, "sentenceMonth"),
  };
}
