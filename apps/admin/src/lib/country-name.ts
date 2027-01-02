import { ANY_COUNTRY, getCountryName } from "@zoonk/utils/countries";

export function countryName(code: string): string {
  return code === ANY_COUNTRY
    ? "Any country"
    : getCountryName({ country: code, userLanguage: "en" });
}
