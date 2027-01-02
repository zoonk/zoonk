"use client";

import { type SeenFamiliesWaiting } from "@zoonk/core/schools/today/see-families-waiting";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

/** Who has to answer a family and since when, and never what it wrote. */
export function useWhoAnswers() {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({
    today,
    waiting: { isMine, since, to },
  }: {
    today: string;
    waiting: SeenFamiliesWaiting["waiting"][number];
  }) => {
    const day = formatIsoDate({ isoDate: since, locale, role: "sentence", today });

    return isMine
      ? t({
          description:
            "On a child's family that wrote to the person reading this. {day} is a date, such as “December 25”.",
          message: "Waiting for your answer since {day}",
          values: { day },
        })
      : t({
          description:
            "On a child's family that wrote to somebody at school, who didn't open it. {name} is that person and {day} a date, such as “December 25”.",
          message: "Waiting for {name} to answer since {day}",
          values: { day, name: to },
        });
  };
}
