"use client";

import { formatLocalizedNumber } from "@zoonk/utils/localized-number";
import { useState } from "react";
import { type NumericEntry, parseEntryAnswer } from "./_utils/numeric-entry";

export function useNumericText({
  entry,
  grouping,
  locale,
  locked,
  maximumFractionDigits,
  value,
}: {
  entry: NumericEntry | null;
  grouping?: boolean;
  locale: string;
  locked: boolean;
  maximumFractionDigits?: number;
  value?: number | null;
}) {
  const written =
    value === undefined || value === null
      ? ""
      : formatLocalizedNumber({ grouping, locale, maximumFractionDigits, value });

  const [text, setText] = useState(written);
  const [previousValue, setPreviousValue] = useState(value);

  if (value !== previousValue) {
    setPreviousValue(value);

    if (value !== undefined && parseEntryAnswer({ entry, locale, text }) !== value) {
      setText(written);
    }
  }

  return [locked && value !== undefined ? written : text, setText] as const;
}
