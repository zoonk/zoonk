"use client";

import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { useExtracted } from "next-intl";
import { yearLabel } from "./timeline-scale";

const NO_BREAK_SPACE = "\u00A0";

export function useFormatYear(start: number) {
  const t = useExtracted();
  const format = useFormatNumber();

  function written(year: number): string {
    const label = yearLabel(year, { start });
    const value = format(label.year, { grouping: false });

    if (label.era === "bce") {
      return t("{year} BCE", { year: value });
    }

    return label.era === "ce" ? t("{year} CE", { year: value }) : value;
  }

  // A year and its era wrap as one word.
  return (year: number) => written(year).replaceAll(" ", NO_BREAK_SPACE);
}
