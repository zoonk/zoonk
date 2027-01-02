"use client";

import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted, useFormatter } from "next-intl";

type Days = { firstDay: Date; lastDay: Date };

export function useDays() {
  const t = useExtracted();
  const day = useFormatIsoDate();
  const format = useFormatter();

  const toDays = ({ firstDay, lastDay }: Days) =>
    firstDay.getTime() === lastDay.getTime()
      ? day(toIsoDay(firstDay))
      : t({
          description: "The first and last day of a company's month, on a list of its bills.",
          message: "{from} – {to}",
          values: { from: day(toIsoDay(firstDay)), to: day(toIsoDay(lastDay)) },
        });

  return {
    toDays,
    /** Null when nothing was closed. */
    toList: (closed: readonly Days[]) =>
      closed.length > 0 ? format.list(closed.map((days) => toDays(days))) : null,
  };
}
