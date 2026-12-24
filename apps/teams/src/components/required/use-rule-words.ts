import { useLawPlaceName } from "@/components/laws/law-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { useExtracted } from "next-intl";

const YEAR = 12;

/** How often somebody does it, as the end of a line: "every year". */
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

type Often = { everyMonths: number | null; isCompanysChoice: boolean };

/** How often a law wants it, or nothing when its text doesn't say. Never "once", which would be ours. */
export function useLawOften(): (often: Often) => string | null {
  const t = useExtracted();
  const every = useEvery();

  const toWords = ({ everyMonths, isCompanysChoice }: Often): string | null => {
    if (isCompanysChoice) {
      return t({
        description:
          "How often a training comes around, at the end of a line, where a law leaves it to the company.",
        message: "as often as you decide",
      });
    }

    return everyMonths === null ? null : every(everyMonths);
  };

  return toWords;
}

/** A card with more places than this names none of them. */
const FEW_PLACES = 3;

/** Where a law is from, as it's named beside its training: New York, Brazil. */
export function useLawFrom(): (card: LawCard) => string | null {
  const nameOf = useLawPlaceName();

  const toNames = (card: LawCard) =>
    card.places.length > FEW_PLACES ? null : card.places.map((place) => nameOf(place)).join(", ");

  return toNames;
}
