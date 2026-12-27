"use client";

import { useFormatter } from "next-intl";
import { useFormatRange } from "../../_utils/range";

const BAND_DIGITS = 1;

export function useBandRange() {
  const format = useFormatter();
  const formatRange = useFormatRange();

  const band = (value: number) =>
    format.number(value, {
      maximumFractionDigits: BAND_DIGITS,
      minimumFractionDigits: BAND_DIGITS,
    });

  return ({ bandHigh, bandLow }: { bandHigh: number; bandLow: number }) =>
    formatRange(band(bandLow), band(bandHigh));
}
