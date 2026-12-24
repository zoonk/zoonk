"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatTimeOfDay } from "@zoonk/utils/date-format";

/** No hour is written wider than this one. */
const WIDEST = "10:00";

/** The hour of something for today, in a column as wide as every other row's, whatever the language. */
export function Hour({ at }: { at: string | null }) {
  const locale = useAppLocale();

  return (
    <span className="text-muted-foreground grid shrink-0 self-center font-mono text-xs whitespace-nowrap tabular-nums *:[grid-area:1/1]">
      <span aria-hidden="true" className="invisible">
        {formatTimeOfDay({ locale, time: WIDEST })}
      </span>
      {at && <time dateTime={at}>{formatTimeOfDay({ locale, time: at })}</time>}
    </span>
  );
}
