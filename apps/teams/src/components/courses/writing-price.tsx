"use client";

import { type seeWritingCost } from "@zoonk/core/teams/trainings/see-writing-cost";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type WritingCost = z.output<typeof seeWritingCost.output>;

/** About what a press that writes puts on the bill. `lessons` is how many, when somebody can count them. */
export function useWritingPrice({ currency, kind, lessonCents }: WritingCost) {
  const t = useExtracted();
  const locale = useAppLocale();

  return function toPrice(lessons?: number): string {
    if (kind === "free") {
      return t({
        description: "Beside the button that writes a company's first course.",
        message: "Your first course is free",
      });
    }

    const price = formatPrice(lessonCents * (lessons ?? 1), currency, locale);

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
