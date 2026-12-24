"use client";

import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { useExtracted, useFormatter } from "next-intl";

const PERCENT = 100;

type Compared = { before: number | null; share: number | null };

/** A group beside itself a term ago, in points: "+3". Empty when nothing can be said. */
export function useChangeText() {
  const format = useFormatter();

  return ({ before, share }: Compared) =>
    before === null || share === null
      ? ""
      : format.number(Math.round(share * PERCENT) - Math.round(before * PERCENT), {
          signDisplay: "exceptZero",
        });
}

/** The same in words, for who hears the page. */
export function useShareWords() {
  const t = useExtracted();
  const toShare = useFormatShare();
  const toChange = useChangeText();

  return ({ before, share }: Compared) => {
    if (share === null) {
      return t("Too few students to say");
    }

    return before === null
      ? toShare(share)
      : t({
          description: "A grade's result in a subject, and what it was the term before. Shares.",
          message: "{share}, and {before} last term",
          values: {
            before: toShare(before),
            share: `${toShare(share)} ${toChange({ before, share })}`,
          },
        });
  };
}
