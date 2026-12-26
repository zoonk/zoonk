"use client";

import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";

const YEAR = 12;
const EVERY_MONTHS: readonly number[] = [3, 6, YEAR, 24, 36];

export function GiveAgain({
  everyMonths,
  onChange,
}: {
  everyMonths: number | null;
  onChange: (everyMonths: number | null) => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col">
      <SwitchSettingRow
        checked={everyMonths !== null}
        label={t({
          description: "A switch: people take a course again every so many months.",
          message: "Do it again",
        })}
        onCheckedChange={(checked) => onChange(checked ? YEAR : null)}
      />
      {everyMonths !== null && (
        <NativeSelect
          aria-label={t({
            description: "How often people take a course again.",
            message: "How often",
          })}
          onChange={(event) => onChange(Number(event.target.value))}
          value={String(everyMonths)}
        >
          {[...new Set([...EVERY_MONTHS, everyMonths])]
            .toSorted((a, b) => a - b)
            .map((months) => (
              <NativeSelectOption key={months} value={String(months)}>
                {months % YEAR === 0
                  ? t("{count, plural, one {Every year} other {Every # years}}", {
                      count: months / YEAR,
                    })
                  : t("{count, plural, one {Every month} other {Every # months}}", {
                      count: months,
                    })}
              </NativeSelectOption>
            ))}
        </NativeSelect>
      )}
    </div>
  );
}
