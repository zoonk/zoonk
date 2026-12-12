import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted, useFormatter } from "next-intl";
import { useFormatScore } from "../essay/essay-labels";
import { type WrittenSubject } from "../syllabus/subject-written-score";
import { type SyllabusSubject } from "../syllabus/syllabus-types";

const PERCENT = 100;

export function useMinimumLine() {
  const t = useExtracted();
  const formatScore = useFormatScore();
  const format = useFormatter();

  return function minimumLine({
    max,
    minimum,
  }: Pick<WrittenSubject["points"], "max" | "minimum">): string | null {
    if (!minimum) {
      return null;
    }

    if (minimum.unit === "percent") {
      return t("Minimum to pass: {share} of the points", {
        share: format.number(minimum.value / PERCENT, {
          maximumFractionDigits: 3,
          style: "percent",
        }),
      });
    }

    return max === null
      ? t("Minimum to pass: {minimum}", { minimum: formatScore(minimum.value) })
      : t("Minimum to pass: {minimum} of {max}", {
          max: formatScore(max),
          minimum: formatScore(minimum.value),
        });
  };
}

export function useSubjectScore() {
  const t = useExtracted();
  const format = useFormatter();
  const minimumLine = useMinimumLine();

  return (
    { qualifyingParts, share }: Pick<SyllabusSubject, "qualifyingParts" | "share">,
    group?: string | null,
  ): string[] => {
    if (qualifyingParts?.length) {
      return [
        ...qualifyingParts.map((part) => {
          const requirement = minimumLine(part) ?? t("Pass required");
          return part.name === group ? requirement : [part.name, requirement].join(FACT_SEPARATOR);
        }),
        t("Doesn't count toward the total"),
      ];
    }

    if (share === null || share === 0) {
      return [];
    }

    return [
      t("{share} of your final score", {
        share: format.number(share, { maximumFractionDigits: 2, style: "percent" }),
      }),
    ];
  };
}
