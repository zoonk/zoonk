import { useWorkWords } from "@/components/company/work-words";
import { type LawPlace } from "@/lib/laws";
import { readWords } from "@/lib/read-words";
import { getRegionName } from "@/lib/regions";
import {
  COMPANY_FACTS,
  type CompanyFact,
  type Count,
  type LawGroup,
  type RequirementCondition,
  type RequirementPlace,
} from "@zoonk/core/requirements/requirement-contract";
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

function useCompanyNames(): Record<CompanyFact, string> {
  const t = useExtracted();

  return {
    bigFuelSite: t("Places that bottle gas or keep a lot of fuel"),
    caresForUnderFives: t("Places that look after children under 5"),
    coveredByCcpa: t("Companies under California’s privacy law"),
    dealsWithInsurersOnline: t("Health care that deals with insurers by computer"),
    drinksThere: t("Places where people drink alcohol"),
    endedContracts: t("Companies with fixed-term contracts that ended"),
    followsSafetyProgram: t("Companies that follow a safety program"),
    guardsNeedLicence: t("Guards who work for other companies, and door staff"),
    handlesHealthRecords: t("Companies that handle health records for others"),
    hasCipa: t({
      description: "CIPA is Brazil's safety committee inside a company, and keeps its name.",
      message: "Companies with a CIPA",
    }),
    hasCse: t({
      description: "The CSE is the staff committee people elect in France, and keeps its name.",
      message: "Companies with a CSE",
    }),
    hasDataOfficer: t("Companies with a data protection officer"),
    hasExtinguishers: t("Places with extinguishers"),
    hasLoneWorkers: t("Where somebody works alone"),
    hasNr5Representative: t({
      description: "NR-5 is a Brazilian safety rule, and one person can represent it in a company.",
      message: "Companies with an NR-5 representative",
    }),
    hasPayGap: t("Companies where women and men aren’t paid the same"),
    hasPeopleUnder18: t("Companies with people under 18"),
    hasSafetyCommittee: t("Companies with a safety committee"),
    helpNearby: t("Places near a clinic or hospital"),
    hospitalOrHomeCare: t("Hospitals, care homes, home care and ambulances"),
    inLargeBuilding: t("Buildings over 750 m², over 12 meters tall, or for more than 250 people"),
    inNis2Scope: t({
      description: "NIS2 is a European law on cybersecurity, and keeps its name.",
      message: "Companies under NIS2",
    }),
    inSapin2Scope: t({
      description: "Sapin II is a French law against corruption, and keeps its name.",
      message: "Companies under Sapin II",
    }),
    isFirstCipa: t({
      description: "CIPA is Brazil's safety committee inside a company, and keeps its name.",
      message: "A workplace’s first CIPA",
    }),
    isGroceryStore: t("Grocery and convenience stores"),
    keepsHealthInformation: t("Companies that keep people’s health information"),
    keepsMassachusettsData: t("Companies that keep card or ID numbers of people in Massachusetts"),
    keepsMuchFuel: t("Places that sell or keep fuel or gas"),
    largeUkOrganization: t("Large companies"),
    needsFirstAiders: t("Companies that need first-aiders"),
    openToPublic: t("Places open to the public"),
    paysTippedWage: t("Businesses that pay the tipped wage"),
    registeredWithCqc: t({
      description: "The CQC checks clinics, dentists and care homes in England.",
      message: "Providers registered with the CQC",
    }),
    runsDayCare: t("Places that look after children outside school"),
    screensForInfections: t("Dentists and specialists who send on whoever may be contagious"),
    sellsAlcoholAtNight: t("Shops that sell alcohol at night"),
    sellsManyHomes: t("Real estate agencies"),
    sellsOnlyPackagedFood: t("Places with only packaged food"),
    servedBySesmt: t({
      description: "SESMT is a safety team Brazil asks of larger companies, and keeps its name.",
      message: "Places a SESMT looks after",
    }),
    takesCards: t("Companies that take cards"),
    usesHiringAi: t("Companies that hire with AI"),
    usesSharps: t("Health care that uses needles"),
    usesXrays: t("Places with X-rays"),
  };
}

/** A group of a card has its own name there, so whoever shows a line for one says it. */
export function useConditionWords(): (
  condition: RequirementCondition,
  groups?: readonly LawGroup[],
) => string {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameOf = useLawPlaceName();
  const companies = useCompanyNames();
  const work = useWorkWords();
  const later = useWorkWords({ place: "inside" });

  const fromOf = (of: Count, min: number): string => {
    const values = { count: min };

    if (of === "hotelRooms") {
      return t("From {count, number} rooms", values);
    }

    if (of === "restaurantSeats") {
      return t("From {count, number} seats", values);
    }

    return of === "screensInPlace"
      ? t("From {count, number} screens", values)
      : t("From {count, number} people", values);
  };

  return ({ count, does, groups: only, is = {}, places }, groups = []) => {
    const named = groups.filter(({ id }) => only?.includes(id));

    const known = new Set(
      named.flatMap(({ reaches }) => reaches.flatMap((reach) => reach.does ?? [])),
    );
    // "Whoever touches unpacked food" says the work already.
    const other = does?.filter((activity) => !known.has(activity));

    return [
      places?.map((place) => nameOf(place)).join(", "),
      COMPANY_FACTS.filter((fact) => is[fact])
        .map((fact) => companies[fact])
        .join(", "),
      other?.map((activity, index) => (index === 0 ? work : later)[activity]).join(", "),
      named.map(({ who }) => readWords(who, locale)).join(", "),
      count?.min && fromOf(count.of, count.min),
      count?.max && t("Up to {count, number} people", { count: count.max }),
    ]
      .filter(Boolean)
      .join(" · ");
  };
}
