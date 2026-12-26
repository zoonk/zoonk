import { useFormatIsoDate, useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";

/** The day a list says somebody starts, or that they've been there since, as we read it. */
export function useStartWords(): (firstDay: string | null) => string | null {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const today = useIsoToday();

  return function toWords(firstDay) {
    if (!firstDay) {
      return null;
    }

    return firstDay < today
      ? t({
          description:
            "In a person's row: {day} is their first one at the company, which they've been at for years, such as January 1, 2005.",
          message: "there since {day}",
          values: { day: formatDate(firstDay) },
        })
      : t({
          description: "At the end of a person's row: {day} is their first one at the company.",
          message: "starts {day}",
          values: { day: formatDate(firstDay) },
        });
  };
}
