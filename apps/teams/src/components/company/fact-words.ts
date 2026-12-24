import { getRegionName } from "@/lib/regions";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";

export function getCountryName({ country, locale }: { country: string; locale: string }): string {
  return new Intl.DisplayNames(locale, { type: "region" }).of(country) ?? country;
}

/** "New York, United States": the nearest place first. */
export function getPlaceName({
  facts: { city, country, region },
  locale,
}: {
  facts: Pick<CompanyFacts, "city" | "country" | "region">;
  locale: string;
}): string {
  const names = [city, getRegionName({ country, region }), getCountryName({ country, locale })];
  return [...new Set(names.filter((name) => name !== null))].join(", ");
}
