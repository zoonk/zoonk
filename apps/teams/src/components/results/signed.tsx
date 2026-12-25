"use client";

import { ListRowDescription } from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";

export function Signed({ on, version }: { on: Date; version: Date }) {
  const t = useExtracted();
  const day = useFormatIsoDate();

  return (
    <ListRowDescription>
      {t({
        description:
          "Under a person's name: the day they signed a company's document, and the day of the version they signed.",
        message: "Signed {day}, version of {version}",
        values: { day: day(toIsoDay(on)), version: day(toIsoDay(version)) },
      })}
    </ListRowDescription>
  );
}
