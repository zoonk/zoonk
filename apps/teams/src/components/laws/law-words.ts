import { type LawPlace } from "@/lib/laws";
import { readWords } from "@/lib/read-words";
import { getRegionName } from "@/lib/regions";
import {
  type LawCard,
  type LawCondition,
  type RequirementPlace,
} from "@zoonk/core/requirements/requirement-contract";
import { type Place, holdsIn } from "@zoonk/core/requirements/where";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";

export function usePlaceNames(): Record<LawPlace, string> {
  const t = useExtracted();

  return {
    BR: t("Brazil"),
    DE: t("Germany"),
    ES: t("Spain"),
    EU: t("European Union"),
    FR: t("France"),
    GB: t("United Kingdom"),
    PT: t("Portugal"),
    US: t("United States"),
  };
}

function useRegionNames(): Record<string, string> {
  const t = useExtracted();

  return {
    CA: t("California"),
    CT: "Connecticut",
    "Chicago IL": "Chicago",
    DC: "Washington, D.C.",
    DE: "Delaware",
    ENG: t("England"),
    FL: "Florida",
    IL: "Illinois",
    MA: "Massachusetts",
    MD: "Maryland",
    ME: "Maine",
    MN: "Minnesota",
    NIR: t("Northern Ireland"),
    NY: t("New York"),
    "New York NY": t("New York City"),
    OR: "Oregon",
    SCT: t("Scotland"),
    SP: t("State of São Paulo"),
    "São Paulo SP": t("City of São Paulo"),
    VA: "Virginia",
    WA: t({
      description: "The state, not the city of Washington, D.C.",
      message: "Washington State",
    }),
    WLS: t("Wales"),
  };
}

export function useLawPlaceName(): (place: RequirementPlace) => string {
  const regions = useRegionNames();
  const locale = useAppLocale();
  const countries = new Intl.DisplayNames([getFormattingLocale(locale)], { type: "region" });

  return ({ city, country, region }) => {
    const code = [city, region].filter(Boolean).join(" ");

    return (
      (regions[code] ??
        [city, getRegionName({ country, region: region ?? null })].filter(Boolean).join(", ")) ||
      (countries.of(country) ?? country)
    );
  };
}

type Clause = { for?: LawCondition; when?: LawCard["name"] };

/**
 * Whom a line of a law is for: where, which of its schedules, who there, and any condition only the reader knows. Of
 * `here`, the place it's read for, no line says its name again.
 */
export function useConditionWords(
  here?: Place,
): (clause: Clause, card: Pick<LawCard, "groups" | "schedules">) => string {
  const locale = useAppLocale();
  const nameOf = useLawPlaceName();

  return ({ for: { groups: only = [], places = [], schedules: ways = [] } = {}, when }, card) =>
    [
      here && holdsIn(places, here) === "yes"
        ? ""
        : places.map((place) => nameOf(place)).join(", "),
      (card.schedules ?? [])
        .filter(({ id }) => ways.includes(id))
        .map(({ words }) => readWords(words, locale))
        .join(", "),
      card.groups
        .filter(({ id, isEveryone }) => only.includes(id) && !isEveryone)
        .map(({ who }) => readWords(who, locale))
        .join(", "),
      when && readWords(when, locale),
    ]
      .filter(Boolean)
      .join(" · ");
}
