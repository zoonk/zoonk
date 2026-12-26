import { getRegionName } from "@/lib/regions";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { getCountryName } from "@zoonk/utils/countries";

export function getPlaceName({
  facts: { city, country, region },
  locale,
}: {
  facts: Pick<CompanyFacts, "city" | "country" | "region">;
  locale: string;
}): string {
  const names = [
    city,
    getRegionName({ country, region }),
    getCountryName({ country, userLanguage: locale }),
  ];

  return [...new Set(names.filter((name) => name !== null))].join(", ");
}
