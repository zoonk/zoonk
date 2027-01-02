"use client";

import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type YearCalendar } from "./year-view";

type Count = YearCalendar["counts"][number];

function useCountWords() {
  const t = useExtracted();
  const format = useFormatNumber();

  return ({ have, unit }: Pick<Count, "have" | "unit">): string => {
    const values = { count: have, shown: format(have) };

    return {
      days: t("{count, plural, one {{shown} day} other {{shown} days}}", values),
      hours: t("{count, plural, one {{shown} hour} other {{shown} hours}}", values),
      minutes: t("{count, plural, one {{shown} minute} other {{shown} minutes}}", values),
      sessions: t({
        description: "Half days of school, where a place takes attendance twice a day.",
        message: "{count, plural, one {{shown} session} other {{shown} sessions}}",
        values,
      }),
    }[unit];
  };
}

function LegalCount({ canMakeUp, count }: { canMakeUp: boolean; count: Count }) {
  const t = useExtracted();
  const format = useFormatNumber();
  const toWords = useCountWords();

  return (
    <div className="flex flex-col gap-1">
      <BigQuantity>{toWords(count)}</BigQuantity>
      {canMakeUp && count.daysToMakeUp > 0 ? (
        <span className="flex items-center gap-1.5 text-sm font-medium">
          <CircleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
          {t("{days, plural, one {# day to make up} other {# days to make up}}", {
            days: count.daysToMakeUp,
          })}
        </span>
      ) : (
        <span className="text-muted-foreground text-sm">
          {count.isLaw
            ? t({
                description: "Under how much of a school year there is, such as “1,056 hours”.",
                message: "the law asks for {need}",
                values: { need: format(count.need) },
              })
            : t({
                description: "Under how much of a school year there is, such as “1,056 hours”.",
                message: "your school asks for {need}",
                values: { need: format(count.need) },
              })}
        </span>
      )}
    </div>
  );
}

/** What the law counts and what this year gives, or its days with class where nothing is asked. */
export function YearCounts({
  calendar: { classDays, counts },
  canMakeUp,
}: {
  calendar: YearCalendar;
  /** A closed year is what it was. */
  canMakeUp: boolean;
}) {
  const t = useExtracted();
  const toWords = useCountWords();

  return (
    <div className="flex flex-wrap items-start gap-x-14 gap-y-6">
      {counts.map((count) => (
        <LegalCount canMakeUp={canMakeUp} count={count} key={count.unit} />
      ))}
      {counts.length === 0 && (
        <div className="flex flex-col gap-1">
          <BigQuantity>{toWords({ have: classDays, unit: "days" })}</BigQuantity>
          <span className="text-muted-foreground text-sm">{t("with class")}</span>
        </div>
      )}
    </div>
  );
}
