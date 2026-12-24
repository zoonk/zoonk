import "server-only";
import { type ExamBlueprint, type Goal, isGivenId, param, preparedRead, prisma } from "@zoonk/db";
import { getLanguageCountry, isCountryCode } from "@zoonk/utils/countries";
import { isJsonObject } from "@zoonk/utils/json";
import { getRegionChoices } from "@zoonk/utils/language-regions";
import { MAX_SUGGESTED_COUNTRIES, type SuggestedCountry } from "../country-contract";
import { toCountryChoice } from "./content-country-view";

const MAX_RECENT_COUNTRIES = 3;

export type RecentCountries = readonly (Pick<
  Goal,
  "contentCountry" | "details" | "id" | "kind" | "language"
> & { examBlueprint: Pick<ExamBlueprint, "country"> | null })[];

const readGoalCountries = preparedRead(
  { organizationId: param.uuidOrNull, userId: param.uuid },
  (values) =>
    prisma.orm.public.Goal.where({ userId: values.userId })
      .where((goal, tools) => isGivenId(tools, goal.organizationId, values.organizationId))
      .orderBy((row) => row.updatedAt.desc())
      .select("contentCountry", "details", "id", "kind", "language")
      .include("examBlueprint", (examBlueprint) => examBlueprint.select("country"))
      .prepared.all(),
);

export async function loadRecentCountries(
  userId: string,
  organizationId?: string,
): Promise<RecentCountries> {
  return readGoalCountries({ organizationId: organizationId ?? null, userId });
}

function recentCountry(goal: RecentCountries[number]): string | null {
  if (goal.examBlueprint?.country || goal.contentCountry) {
    return goal.examBlueprint?.country ?? goal.contentCountry;
  }

  const details = isJsonObject(goal.details) ? goal.details : {};
  const answered = Array.isArray(details.answered) && details.answered.includes("contentCountry");

  return goal.kind === "learn" &&
    details.countryDependent === true &&
    (answered || details.contentCountrySource === "picked")
    ? getLanguageCountry(goal.language)
    : null;
}

/** An exam's own countries come first: its name says more about whose it is than the app's language. */
export function getCountrySuggestions({
  examCountries = [],
  goalId,
  homeCountry,
  language,
  recent,
}: {
  examCountries?: readonly string[];
  goalId?: string;
  homeCountry: string | null;
  language: string;
  recent: RecentCountries;
}): SuggestedCountry[] {
  const earlier = [
    ...new Set(
      recent
        .filter((goal) => goal.id !== goalId)
        .map((goal) => recentCountry(goal))
        .filter((code): code is string => code !== null && isCountryCode(code)),
    ),
  ].slice(0, MAX_RECENT_COUNTRIES);

  const own = getLanguageCountry(language);
  const regions = getRegionChoices({ language, userLanguage: language });

  const codes = [
    ...new Set([
      ...examCountries,
      ...earlier,
      ...(homeCountry ? [homeCountry] : []),
      ...(own ? [own] : []),
      ...regions.map((choice) => choice.code),
    ]),
  ].slice(0, MAX_SUGGESTED_COUNTRIES);

  return codes.flatMap((code) => {
    const choice = toCountryChoice({ code, language });

    return choice
      ? [{ ...choice, tag: choice.code === homeCountry ? ("home" as const) : null }]
      : [];
  });
}
