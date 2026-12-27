"use client";

import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { useExtracted, useFormatter } from "next-intl";

const PERCENT = 100;

type Compared = { before: number | null; share: number | null };

/** What a group moved since a term ago, in points. Null when nothing can be said. */
export function getChange({ before, share }: Compared): number | null {
  return before === null || share === null
    ? null
    : Math.round(share * PERCENT) - Math.round(before * PERCENT);
}

/** Points as "+3". Empty when nothing can be said. */
export function useChangeText() {
  const format = useFormatter();

  return (change: number | null) =>
    change === null ? "" : format.number(change, { signDisplay: "exceptZero" });
}

/** The same in words, for who hears the page. Null for a grade that has only how it writes. */
export function useShareWords() {
  const t = useExtracted();
  const toShare = useFormatShare();
  const toChange = useChangeText();

  return (compared: Compared | null) => {
    if (!compared) {
      return t({
        description: "Over how the students of a grade write, in a school's results.",
        message: "Writing",
      });
    }

    const { before, share } = compared;

    if (share === null) {
      return t("Too few students to say");
    }

    return before === null
      ? toShare(share)
      : t({
          description: "A grade's result in a subject, and what it was the term before. Shares.",
          message: "{share}, after {before}",
          values: {
            before: toShare(before),
            share: `${toShare(share)} ${toChange(getChange({ before, share }))}`,
          },
        });
  };
}
