"use client";

import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { isMarked, showMark, toNumber } from "@zoonk/core/schools/places/scale-values";
import { useAppLocale } from "@zoonk/learn/_utils/locale";

const NOTHING = "–";

/** A mark as its place writes it: "7,5", "86", or a level's own words. */
export function useMarkText(): (scale: Scale | null, value: number | string | null) => string {
  const locale = useAppLocale();

  return (scale, value) => {
    if (!isMarked(scale) || value === null) {
      return "";
    }

    const { label, number } = showMark({
      language: locale,
      scale,
      value: toNumber({ scale, value }),
    });

    return number ?? label ?? "";
  };
}

/** A result, with the letter that stands for its number where the place has them. */
export function ResultText({ scale, value }: { scale: Scale | null; value: number | null }) {
  const locale = useAppLocale();

  if (!isMarked(scale) || value === null) {
    return <span className="text-muted-foreground">{NOTHING}</span>;
  }

  const { label, number } = showMark({ language: locale, scale, value });

  if (number === null || label === null) {
    return <span className="font-semibold">{number ?? label}</span>;
  }

  return (
    <span className="inline-flex items-baseline gap-2.5">
      <span className="text-muted-foreground font-mono">{number}</span>
      <span className="w-6 text-start font-semibold">{label}</span>
    </span>
  );
}
