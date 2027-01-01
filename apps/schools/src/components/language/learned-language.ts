import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { type LanguageOptions } from "./language-options";

export type Duolingo = NonNullable<SeenImport["duolingo"]>;
export type ReadClass = Duolingo["classes"][number];

/** A class that comes without one: the report may name a language we don't teach. */
export const NO_LANGUAGE = "none";

/** What somebody said of a class over its report: what it learns, and what its students read at home. */
export type Said = { reads?: string; to?: string };

type Learned = { reads?: SupportedLocale; to: LanguageOptions[number]["code"] };

/** What a class learns. Null is no language, and `missing` is what only its teacher can say. */
export function readLearned({
  duolingo: { hasLanguages, teaches },
  languages,
  one: { isLearning, language, mayLearn },
  said,
}: {
  duolingo: Duolingo;
  languages: LanguageOptions;
  one: ReadClass;
  said: Said | undefined;
}): { learned: Learned | null; missing: "reads" | "to" | null } {
  const chosen = said?.to ?? language;

  if (!hasLanguages || !mayLearn || isLearning || chosen === NO_LANGUAGE) {
    return { learned: null, missing: null };
  }

  const to = languages.find(({ code }) => code === chosen)?.code;

  if (!to) {
    return { learned: null, missing: "to" };
  }

  if (to !== teaches) {
    return { learned: { to }, missing: null };
  }

  const reads = said?.reads ?? "";

  return isValidLocale(reads) && reads !== to
    ? { learned: { reads, to }, missing: null }
    : { learned: null, missing: "reads" };
}
