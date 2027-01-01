"use client";

import { type WritingLength } from "@zoonk/core/exams/essays/writing-length";
import { useExtracted } from "next-intl";
import { useFormatRange } from "../_utils/range";

/** The length an exam asks for as a count reads it: "30", "20–30", or "250+" with no maximum. */
export function useWritingLimits() {
  const formatRange = useFormatRange();

  return ({ max, min }: WritingLength): string => {
    if (max === null) {
      return `${min}+`;
    }

    return min === null ? String(max) : formatRange(String(min), String(max));
  };
}

/** The same length as a fact of its own: "Up to 30 lines", "20–30 lines", "At least 250 words". */
export function useWritingLengthFact() {
  const t = useExtracted();
  const formatLimits = useWritingLimits();

  return (length: WritingLength): string => {
    const { max, min, unit } = length;

    if (min !== null && max !== null) {
      const limits = formatLimits(length);

      return unit === "lines"
        ? t("{lines} lines", { lines: limits })
        : t("{words} words", { words: limits });
    }

    if (max !== null) {
      return unit === "lines"
        ? t("{lines, plural, one {Up to # line} other {Up to # lines}}", { lines: max })
        : t("{words, plural, one {Up to # word} other {Up to # words}}", { words: max });
    }

    return unit === "lines"
      ? t("At least {count, plural, one {# line} other {# lines}}", { count: min ?? 0 })
      : t("At least {count, plural, one {# word} other {# words}}", { count: min ?? 0 });
  };
}

/**
 * How long an answer is against that length: "about 23 of 20–30 lines", "120 of 250+ words". An
 * answer past a minimum with no maximum has nothing left to reach, so it's only its own count.
 */
export function useWritingCount() {
  const t = useExtracted();
  const formatLimits = useWritingLimits();

  return ({
    length,
    unit,
    used,
  }: {
    length: WritingLength | null;
    unit: WritingLength["unit"];
    used: number;
  }): string => {
    const isMet = length?.max === null && used >= (length.min ?? 0);

    if (!length || isMet) {
      return unit === "lines"
        ? t("{count, plural, one {about # line} other {about # lines}}", { count: used })
        : t("{count, plural, one {# word} other {# words}}", { count: used });
    }

    const limits = formatLimits(length);

    if (unit === "words") {
      return t("{used} of {words} words", { used: String(used), words: limits });
    }

    return used === 0
      ? t("0 of {lines} lines", { lines: limits })
      : t("about {used} of {lines} lines", { lines: limits, used: String(used) });
  };
}
