"use client";

import { formatLocalizedNumber } from "@zoonk/utils/localized-number";
import { useState } from "react";
import { type NumericEntry, parseEntryAnswer } from "./_utils/numeric-entry";

export function useNumericText({
  defaultText,
  entry,
  grouping,
  locale,
  locked,
  maximumFractionDigits,
  value,
}: {
  defaultText: string;
  entry: NumericEntry | null;
  grouping?: boolean;
  locale: string;
  locked: boolean;
  maximumFractionDigits?: number;
  value?: number | null;
}) {
  function formattedValue() {
    if (value === undefined) {
      return defaultText;
    }

    return value === null
      ? ""
      : formatLocalizedNumber({ grouping, locale, maximumFractionDigits, value });
  }

  const written = formattedValue();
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
