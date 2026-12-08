import { type ContentAudience } from "@zoonk/db/enums";
import { getLanguageCountry, isCountryCode } from "@zoonk/utils/countries";

export function getContentCountryScope({
  country,
  language,
}: {
  country?: string | null;
  language: string;
}): string | null {
  return !country || !isCountryCode(country) || country === getLanguageCountry(language)
    ? null
    : country;
}

export function contentIdentityKey({
  audience,
  country,
  key,
}: {
  audience?: ContentAudience | null;
  country: string | null;
  key: string;
}): string {
  const countryKey = country ? `${country}:${key}` : key;
  return audience ? `${audience}:${countryKey}` : countryKey;
}

export function getLessonAudience({
  course,
  skill,
}: {
  course?: { audience: ContentAudience | null } | null;
  skill?: { audience: ContentAudience | null } | null;
}): ContentAudience | null {
  return course ? course.audience : (skill?.audience ?? null);
}

export function getLessonCountry({
  course,
  skill,
}: {
  course?: { country: string | null } | null;
  skill?: { country: string | null } | null;
}): string | null {
  return course ? course.country : (skill?.country ?? null);
}
