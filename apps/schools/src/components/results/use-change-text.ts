"use client";

import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { isMarked, showMark } from "@zoonk/core/schools/places/scale-values";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { useExtracted, useFormatter } from "next-intl";

type Compared = {
  average?: number | null;
  averageBefore?: number | null;
  before?: number | null;
  share: number | null;
};

type Said = { average?: number | null; scale?: Scale | null; share: number | null };

/** Points as "+3". Empty when nothing can be said. */
export function useChangeText() {
  const format = useFormatter();

  return (change: number | null) =>
    change === null ? "" : format.number(change, { signDisplay: "exceptZero" });
}

/** An average as the school writes its marks, and a share of the questions as a percent. */
export function useResultText() {
  const language = useAppLocale();
  const toShare = useFormatShare();

  function toText({ average = null, scale = null, share }: Said): string {
    const mark =
      average !== null && isMarked(scale)
        ? showMark({ language, scale, value: average }).number
        : null;

    return mark ?? (share === null ? "" : toShare(share));
  }

  return toText;
}

/** What a group has now and what it had the term before, both written the same way. */
export function useComparedText() {
  const toText = useResultText();

  return (
    { average, averageBefore, before = null, share }: Compared,
    scale: Scale | null = null,
  ) => ({
    now: toText({ average, scale, share }),
    was: toText({ average: averageBefore, scale, share: before }),
  });
}

/** The same in words, for who hears the page. Null for a grade that has only how it writes. */
export function useShareWords() {
  const t = useExtracted();

  return (compared: { now: string; was: string } | null) => {
    if (!compared) {
      return t({
        description: "Over how the students of a grade write, in a school's results.",
        message: "Writing",
      });
    }

    const { now, was } = compared;

    if (!now) {
      return t("Too few students to say");
    }

    return was
      ? t({
          description: "A grade's result in a subject, and what it was the term before.",
          message: "{share}, after {before}",
          values: { before: was, share: now },
        })
      : now;
  };
}
