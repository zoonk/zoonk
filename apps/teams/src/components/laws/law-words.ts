import { useWorkWords } from "@/components/company/work-words";
import { type LawPlace } from "@/lib/laws";
import { getRegionName } from "@/lib/regions";
import {
  type CompanyFact,
  type RequirementCondition,
  type RequirementPlace,
  type RequirementRole,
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

function useCompanyNames(): Record<CompanyFact, string> {
  const t = useExtracted();

  return {
    coveredByCcpa: t("Companies under California’s privacy law"),
    farFromHospital: t("Places far from a clinic or hospital"),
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
    paysTippedWage: t("Businesses that pay the tipped wage"),
    registeredWithCqc: t({
      description: "The CQC checks clinics, dentists and care homes in England.",
      message: "Providers registered with the CQC",
    }),
    takesCards: t("Companies that take cards"),
    usesHiringAi: t("Companies that hire with AI"),
  };
}

export function useConditionWords(): (condition: RequirementCondition) => string {
  const t = useExtracted();
  const nameOf = useLawPlaceName();
  const companies = useCompanyNames();
  const roles = useRoleNames();
  const work = useWorkWords();
  const later = useWorkWords({ place: "inside" });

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
