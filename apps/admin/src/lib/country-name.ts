import { ANY_COUNTRY } from "@zoonk/utils/countries";

const regionNames = new Intl.DisplayNames("en", { type: "region" });

export function countryName(code: string): string {
  return code === ANY_COUNTRY ? "Any country" : (regionNames.of(code) ?? code);
}
