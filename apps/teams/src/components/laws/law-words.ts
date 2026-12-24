import { type LawPlace } from "@/lib/laws";
import {
  type CompanyFact,
  type KindOfWork,
  type RequirementCondition,
  type RequirementPlace,
  type RequirementRole,
} from "@zoonk/core/requirements/requirement-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";

/** Where a group of laws applies, over a list of them. */
export function usePlaceNames(): Record<LawPlace, string> {
  const t = useExtracted();

  return {
    BR: t("Brazil"),
    DE: t("Germany"),
    ES: t("Spain"),
    EU: t("European Union"),
    GB: t("United Kingdom"),
    US: t("United States"),
  };
}

/** The regions and cities our law cards name. */
function useRegionNames(): Record<string, string> {
  const t = useExtracted();

  return {
    CA: t("California"),
    CT: "Connecticut",
    "Chicago IL": "Chicago",
    DE: "Delaware",
    ENG: t("England"),
    IL: "Illinois",
    MA: "Massachusetts",
    ME: "Maine",
    NIR: t("Northern Ireland"),
    NY: t("New York"),
    "New York NY": t("New York City"),
    SCT: t("Scotland"),
    WLS: t("Wales"),
  };
}

export function useLawPlaceName(): (place: RequirementPlace) => string {
  const regions = useRegionNames();
  const locale = useAppLocale();
  const countries = new Intl.DisplayNames([getFormattingLocale(locale)], { type: "region" });

  return ({ city, country, region }) => {
    const code = [city, region].filter(Boolean).join(" ");
    return regions[code] ?? (code || (countries.of(country) ?? country));
  };
}

/** Who a law is for, beside a line that's only for them. */
function useRoleNames(): Record<RequirementRole, string> {
  const t = useExtracted();

  return {
    aiOverseer: t("Whoever oversees the AI"),
    callCenterManager: t("Whoever manages the calls"),
    callCenterOperator: t("Whoever answers calls"),
    checkoutOperator: t("Whoever works at the checkout"),
    cipaMember: t({
      description: "CIPA is Brazil's safety committee inside a company, and keeps its name.",
      message: "CIPA members",
    }),
    constructionWorker: t("Whoever works on a building site"),
    director: t("Directors"),
    equipmentWearer: t("Whoever wears protective equipment"),
    firstAider: t("First-aiders"),
    foodHandler: t("Whoever handles food"),
    foodLead: t("Whoever is in charge of the food"),
    forkliftDriver: t("Whoever drives a forklift"),
    heightWorker: t("Whoever works up high"),
    kitchenCleaner: t("Whoever cleans the kitchen"),
    machineMaintainer: t("Whoever repairs or cleans machines"),
    machineOperator: t("Whoever runs a machine"),
    manager: t("Whoever leads people"),
    nr5Representative: t({
      description:
        "NR-5 is a Brazilian safety rule. In a small company one person, its representative, does the safety committee's job.",
      message: "The NR-5 representative",
    }),
    privacyRequestHandler: t("Whoever answers people about their data"),
    recruiter: t("Whoever takes part in hiring"),
    screenUser: t("Whoever works on a screen"),
  };
}

/** What a company does, as it says it about itself and as a law's line names it, on its own or after others. */
function useWorkNames(place: "alone" | "inside" = "alone"): Record<KindOfWork, string> {
  const t = useExtracted();

  return {
    callCenter: t("{place, select, inside {a call center} other {A call center}}", { place }),
    construction: t("{place, select, inside {construction} other {Construction}}", { place }),
    consumerFinance: t(
      "{place, select, inside {loans, taxes or other finance for people} other {Loans, taxes or other finance for people}}",
      { place },
    ),
    foodService: t(
      "{place, select, inside {making or serving food} other {Making or serving food}}",
      { place },
    ),
    forklifts: t("{place, select, inside {forklifts} other {Forklifts}}", { place }),
    healthCare: t("{place, select, inside {health care} other {Health care}}", { place }),
    heights: t(
      "{place, select, inside {work more than 2 meters up} other {Work more than 2 meters up}}",
      { place },
    ),
    machines: t("{place, select, inside {machines} other {Machines}}", { place }),
    office: t("{place, select, inside {an office} other {An office}}", { place }),
    protectiveEquipment: t(
      "{place, select, inside {protective equipment} other {Protective equipment}}",
      { place },
    ),
    restaurantOrBar: t(
      "{place, select, inside {a restaurant or bar} other {A restaurant or bar}}",
      { place },
    ),
    retail: t("{place, select, inside {shops} other {Shops}}", { place }),
    selfServiceStore: t(
      "{place, select, inside {a self-service store with checkouts} other {A self-service store with checkouts}}",
      { place },
    ),
  };
}

function useCompanyNames(): Record<CompanyFact, string> {
  const t = useExtracted();

  return {
    coveredByCcpa: t("Companies under California’s privacy law"),
    handlesHealthRecords: t("Companies that handle health records for others"),
    hasCipa: t({
      description: "CIPA is Brazil's safety committee inside a company, and keeps its name.",
      message: "Companies with a CIPA",
    }),
    hasDataOfficer: t("Companies with a data protection officer"),
    hasNr5Representative: t({
      description: "NR-5 is a Brazilian safety rule, and one person can represent it in a company.",
      message: "Companies with an NR-5 representative",
    }),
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
    largeUkOrganization: t("Large companies"),
    needsFirstAiders: t("Companies that need first-aiders"),
    openToPublic: t("Places open to the public"),
    takesCards: t("Companies that take cards"),
    usesHiringAi: t("Companies that hire with AI"),
  };
}

/** Which companies and people a line is only for, in a few words. */
export function useConditionWords(): (condition: RequirementCondition) => string {
  const t = useExtracted();
  const nameOf = useLawPlaceName();
  const companies = useCompanyNames();
  const roles = useRoleNames();
  const work = useWorkNames();
  const later = useWorkNames("inside");

  return ({ company, people, places, roles: only, work: kinds }) =>
    [
      places?.map((place) => nameOf(place)).join(", "),
      company && companies[company],
      kinds?.map((kind, index) => (index === 0 ? work : later)[kind]).join(", "),
      only?.map((role) => roles[role]).join(", "),
      people?.min && t("From {count, number} people", { count: people.min }),
      people?.max && t("Up to {count, number} people", { count: people.max }),
    ]
      .filter(Boolean)
      .join(" · ");
}
