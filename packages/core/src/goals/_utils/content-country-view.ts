import { getCountryName, isCountryCode } from "@zoonk/utils/countries";
import { type GoalContentCountry } from "../country-contract";

export function toCountryChoice({ code, language }: { code: string | null; language: string }) {
  if (!code || !isCountryCode(code)) {
    return null;
  }

  return { code, name: getCountryName({ country: code, userLanguage: language }) };
}

export function toContentCountryView({
  code,
  editable,
  kind,
  language,
  source,
}: {
  code: string | null;
  editable: boolean;
  kind: GoalContentCountry["kind"];
  language: string;
  source: GoalContentCountry["source"];
}): GoalContentCountry | null {
  const country = toCountryChoice({ code, language });

  if (!country) {
    return null;
  }

  return { ...country, editable, kind, source };
}
