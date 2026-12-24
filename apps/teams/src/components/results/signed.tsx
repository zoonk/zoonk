"use client";

import { ListRowDescription } from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";

/** The day somebody signed, and which words: the ones the company put there on that day. */
export function Signed({ on, version }: { on: Date; version: Date }) {
  const t = useExtracted();
  const toDay = useFormatMomentDate();

  return (
    <ListRowDescription>
      {t({
        description:
          "Under a person's name: the day they signed a company's document, and the day of the version they signed.",
        message: "Signed {day}, version of {version}",
        values: { day: toDay(on), version: toDay(version) },
      })}
    </ListRowDescription>
  );
}
