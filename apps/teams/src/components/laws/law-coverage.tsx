import { getLawCoverage, getOldestReading } from "@zoonk/core/requirements/coverage";
import { type LawCard, type RequirementPlace } from "@zoonk/core/requirements/requirement-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

const HAS_STATES = new Set(["BR", "US"]);

export function useReadMonth(): (cards: readonly LawCard[]) => string {
  const locale = useAppLocale();

  return (cards) => {
    const isoDate = getOldestReading(cards) ?? "";

    return formatIsoDate({
      isoDate,
      locale,
      role: "sentenceMonth",
      today: isoDate,
      year: "always",
    });
  };
}

function useCoverage(): (list: {
  cards: readonly LawCard[];
  name: string;
  place: RequirementPlace;
}) => string {
  const t = useExtracted();
  const monthOf = useReadMonth();

  return ({ cards, name, place }) => {
    const coverage = getLawCoverage(place);

    if (coverage === "none") {
      return t({
        description:
          "In place of a list of the trainings laws ask for, in a country whose laws we haven't read. {place} is a country, such as Mexico.",
        message: "{place}: we haven’t read its laws yet, so we can’t say what they ask of you.",
        values: { place: name },
      });
    }

    const month = monthOf(cards);

    if (coverage === "unionOnly") {
      return t({
        description:
          "Over a list of trainings laws ask for, about how far it goes. {month} is when we read them, such as December 2026, and {place} a country of the European Union, such as Sweden.",
        message: "Read in {month}. This is what the European Union asks. {place} may ask for more.",
        values: { month, place: name },
      });
    }

    return HAS_STATES.has(place.country)
      ? t({
          description:
            "Over a list of trainings laws ask for, about how far it goes. {month} is when we read them, such as December 2026, and {place} the company's state, such as Texas.",
          message:
            "Read in {month}, for {place}. Other states where your people work, your city or your trade may ask for more.",
          values: { month, place: name },
        })
      : t({
          description:
            "Over a list of trainings laws ask for, about how far it goes. {month} is when we read them, such as December 2026.",
          message: "Read in {month}. Your region or trade may ask for more.",
          values: { month },
        });
  };
}

/** So nobody takes the list for all the law there is. */
export function LawCoverage(list: Parameters<ReturnType<typeof useCoverage>>[0]) {
  const coverageOf = useCoverage();
  return <p className="text-muted-foreground max-w-prose text-sm">{coverageOf(list)}</p>;
}
