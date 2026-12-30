import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useLevelName } from "@zoonk/learn/course/use-level-name";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";

export type SkillFacts = Pick<
  PublicPerson["skills"][number],
  "courseLevel" | "lessons" | "level" | "name" | "targetLanguage" | "test"
>;

/** A language is named in the reader's own. */
export function useSkillName() {
  const locale = useAppLocale();

  return ({ name, targetLanguage }: Pick<SkillFacts, "name" | "targetLanguage">): string =>
    name ?? (targetLanguage ? getLanguageName({ targetLanguage, userLanguage: locale }) : "");
}

/** A language's level, or the one of the course it was learned in. Null for a skill they typed. */
export function useSkillLevel() {
  const getLevelName = useLevelName();

  return ({ courseLevel, level }: Pick<SkillFacts, "courseLevel" | "level">): string | null =>
    level ?? (courseLevel && getLevelName(courseLevel, null));
}

/** What stands behind a skill: its level, then the test passed here, or the lessons finished, with when. */
export function useSkillFacts() {
  const t = useExtracted();
  const locale = useAppLocale();
  const getLevel = useSkillLevel();

  return ({ lessons, test, ...skill }: SkillFacts): string[] => {
    const day = test?.testedOn ?? lessons?.finishedOn;

    return [
      getLevel(skill),
      test &&
        t({
          description: "On somebody's skill: they passed its test on Zoonk.",
          message: "Tested",
        }),
      !test &&
        lessons &&
        t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons.count }),
      day && formatIsoDate({ isoDate: day, locale, role: "rowMonth", today: day, year: "always" }),
    ].filter((fact) => typeof fact === "string");
  };
}

export function useSkillDetail() {
  const getFacts = useSkillFacts();
  return (skill: SkillFacts): string => getFacts(skill).join(" · ");
}
