import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";

/** The day a list says somebody starts, as we read it. */
export function useStartWords(): (firstDay: string | null) => string | null {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return (firstDay) =>
    firstDay &&
    t({
      description: "At the end of a person's row: {day} is their first one at the company.",
      message: "starts {day}",
      values: { day: formatDate(firstDay) },
    });
}
