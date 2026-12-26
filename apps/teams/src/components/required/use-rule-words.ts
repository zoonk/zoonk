import { type Clock } from "@zoonk/core/requirements/clocks";
import { useExtracted } from "next-intl";

const YEAR = 12;

export function useEvery(): (everyMonths: number | null) => string {
  const t = useExtracted();

  return (everyMonths) => {
    if (everyMonths === null) {
      return t({
        description: "How often people take a training, at the end of a line: a single time.",
        message: "once",
      });
    }

    return everyMonths % YEAR === 0
      ? t({
          description: "How often people take a training, at the end of a line.",
          message: "{count, plural, one {every year} other {every # years}}",
          values: { count: everyMonths / YEAR },
        })
      : t({
          description: "How often people take a training, at the end of a line.",
          message: "{count, plural, one {every month} other {every # months}}",
          values: { count: everyMonths },
        });
  };
}

type Often = Pick<Clock, "everyMonths" | "monthsAtFirst" | "often">;

/** Nothing where a law's text doesn't say how often. Never "once", which would be ours, nor that where we didn't read it. */
export function useLawOften(): (often: Often) => string | null {
  const t = useExtracted();
  const every = useEvery();

  const toWords = ({ everyMonths, monthsAtFirst, often }: Often): string | null => {
    if (often === "companysChoice") {
      return t({
        description:
          "How often a training comes around, at the end of a line, where a law leaves it to the company.",
        message: "as often as you decide",
      });
    }

    if (everyMonths !== null) {
      return monthsAtFirst === null
        ? every(everyMonths)
        : t({
            description:
              "At the end of a line about a training, when the second time comes sooner than the ones after it. {often} is such as “every 3 years”.",
            message: "again after {count, plural, one {# month} other {# months}}, then {often}",
            values: { count: monthsAtFirst, often: every(everyMonths) },
          });
    }

    return often === "notRead"
      ? t({
          description:
            "At the end of a line about a training a law asks for, when we haven't read how often it wants it again.",
          message: "we haven’t read how often",
        })
      : null;
  };

  return toWords;
}
