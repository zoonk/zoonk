"use client";

import { type seeWritingCost } from "@zoonk/core/teams/trainings/see-writing-cost";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type WritingCost = z.output<typeof seeWritingCost.output>;

const WHOLE_AMOUNTS_FROM = 1000;

/** An estimate of $82.80 reads as if we knew it to the cent. */
function roundEstimate(cents: number): number {
  return cents < WHOLE_AMOUNTS_FROM ? Math.round(cents) : Math.round(cents / 100) * 100;
}

/**
 * `lessons` is how many, when somebody can count them. `asTheyGo`: the first are written now and the others as people
 * get to them, so it's the most it comes to. `isTranslation`: each says one that's written in another language.
 */
export function useWritingPrice({ currency, kind, lessonCents, translationCents }: WritingCost) {
  const t = useExtracted();
  const locale = useAppLocale();

  return function toPrice(
    lessons?: number,
    { asTheyGo = false, isTranslation = false } = {},
  ): string {
    if (kind === "free") {
      return t({
        description: "Beside the button that writes a company's first course.",
        message: "Your first course is free",
      });
    }

    const cents = (isTranslation ? translationCents : lessonCents) * (lessons ?? 1);
    const price = formatPrice(roundEstimate(cents), currency, locale);

    if (asTheyGo) {
      return t({
        description:
          "Beside the button that gives a long course. Its lessons are written as people get to them. {price} is what all of them cost, such as $61.",
        message: "About {price} if somebody finishes it",
        values: { price },
      });
    }

    return lessons === undefined
      ? t({
          description: "Beside the button that writes a course. {price} is a price, such as $0.60.",
          message: "About {price} a lesson",
          values: { price },
        })
      : t({
          description:
            "[price-estimate] Beside a button that writes lessons. {price} is a price, such as $1.20.",
          message: "About {price}",
          values: { price },
        });
  };
}
