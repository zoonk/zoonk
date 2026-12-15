import { MS_PER_HOUR } from "@zoonk/utils/date";
import { getHourFormatter } from "@zoonk/utils/date-format";

const TIME_PERIOD_HOURS = [
  { end: 6, start: 0 },
  { end: 12, start: 6 },
  { end: 18, start: 12 },
  { end: 24, start: 18 },
] as const;

const NO_BREAK_SPACE = "\u00A0";

/**
 * A 24-hour clock reads "06–12". A 12-hour one names each end as the language writes an hour
 * ("6 AM–12 PM", "오전 6시–오후 12시"), each kept whole so a narrow column wraps the range after its
 * dash. Epoch-relative UTC hours keep the output independent from the server's time zone.
 */
export function getScoreTimePeriodRange({
  locale,
  period,
}: {
  locale: string;
  period: number;
}): string {
  const range = TIME_PERIOD_HOURS.at(period) ?? TIME_PERIOD_HOURS[0];
  const formatter = getHourFormatter(locale);
  const hourCycle = formatter.resolvedOptions().hourCycle;

  if (hourCycle === "h23" || hourCycle === "h24") {
    return [range.start, range.end].map((hour) => String(hour).padStart(2, "0")).join("–");
  }

  return [range.start, range.end]
    .map((hour) =>
      formatter.format(new Date(hour * MS_PER_HOUR)).replaceAll(/\s/gu, NO_BREAK_SPACE),
    )
    .join("–");
}
