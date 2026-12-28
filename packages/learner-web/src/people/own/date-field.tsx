"use client";

import { type ProfileDate } from "@zoonk/core/people/public/contract";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { MonthSelect } from "./month-select";

/** A month and a year as they're typed, so half a year stays on the screen. */
export type TypedDate = { month: string; year: string };

const FIRST_YEAR = 1900;
const LAST_YEAR = 2100;
const YEAR_LENGTH = 4;

export function toTypedDate(date: ProfileDate | null): TypedDate {
  return { month: date?.month ? String(date.month) : "", year: date ? String(date.year) : "" };
}

/** Null without a year, and `invalid` for one nobody could mean. */
export function readTypedDate({ month, year }: TypedDate): ProfileDate | "invalid" | null {
  if (!year) {
    return null;
  }

  const number = Number(year);

  return Number.isInteger(number) && number >= FIRST_YEAR && number <= LAST_YEAR
    ? { month: month ? Number(month) : null, year: number }
    : "invalid";
}

/** When something started or ended: the year, and the month for whoever remembers it. */
export function DateField({
  disabledValue,
  label,
  onChange,
  value,
}: {
  /** Drawn in the fields' place while there's no date to give, such as "Now". */
  disabledValue?: string;
  label: string;
  onChange: (value: TypedDate) => void;
  value: TypedDate;
}) {
  const t = useExtracted();

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="float-left text-sm leading-snug font-medium">{label}</legend>
      {disabledValue === undefined ? (
        <div className="grid grid-cols-2 gap-3">
          <MonthSelect
            className="w-full"
            onChange={(month) => onChange({ ...value, month })}
            value={value.month}
          />
          <Input
            aria-invalid={value.year.length === YEAR_LENGTH && readTypedDate(value) === "invalid"}
            aria-label={t("Year")}
            autoComplete="off"
            className="tabular-nums"
            inputMode="numeric"
            maxLength={YEAR_LENGTH}
            onChange={(event) =>
              onChange({ ...value, year: event.target.value.replaceAll(/\D/gu, "") })
            }
            placeholder={t("Year")}
            value={value.year}
          />
        </div>
      ) : (
        <Input aria-label={label} disabled value={disabledValue} />
      )}
    </fieldset>
  );
}
