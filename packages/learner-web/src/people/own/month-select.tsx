"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

const MONTHS = Array.from({ length: 12 }, (_, index) => {
  const month = String(index + 1);
  return { isoDate: `2026-${month.padStart(2, "0")}-01`, month };
});

/** The months by name; none is picked until they pick it. */
export function MonthSelect({
  className,
  id,
  onChange,
  value,
}: {
  className?: string;
  id?: string;
  onChange: (month: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const label = t({
    description: "The empty choice in a list of the year's months.",
    message: "Month",
  });

  return (
    <NativeSelect
      aria-label={id ? undefined : label}
      className={className}
      id={id}
      onChange={(event) => onChange(event.target.value)}
      value={value}
    >
      <NativeSelectOption value="">{label}</NativeSelectOption>
      {MONTHS.map(({ isoDate, month }) => (
        <NativeSelectOption key={month} value={month}>
          {formatIsoDate({ isoDate, locale, role: "sentenceMonth", today: isoDate, year: "never" })}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
