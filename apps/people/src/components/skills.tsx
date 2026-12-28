import { getSkillName } from "@/lib/skill-name";
import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { PERSON_ROW_CLASS, PersonRows } from "@zoonk/ui/patterns/person-page/rows";
import { SkillWords, SkillWork } from "@zoonk/ui/patterns/person-page/skill-row";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

type Skill = PublicPerson["skills"][number];

function useSkillDetail(locale: string) {
  const t = useExtracted();

  const levels = {
    advanced: t("Advanced"),
    beginner: t("Beginner"),
    intermediate: t("Intermediate"),
    overview: t("Overview"),
  };

  return ({ courseLevel, lessons, level, test }: Skill): string => {
    const day = test?.testedOn ?? lessons?.finishedOn;

    return [
      level ?? (courseLevel && levels[courseLevel]),
      // copied-on-purpose: this app takes nothing from the learner's packages, so its pages stay small.
      test &&
        t({
          description: "On somebody's skill: they passed its test on Zoonk.",
          message: "Tested",
        }),
      !test &&
        lessons &&
        t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons.count }),
      day && formatIsoDate({ isoDate: day, locale, role: "rowMonth", today: day, year: "always" }),
    ]
      .filter(Boolean)
      .join(" · ");
  };
}

export function Skills({ person: { language, skills } }: { person: PublicPerson }) {
  const getDetail = useSkillDetail(language);
  const hasMarks = skills.some(({ test }) => test);

  return (
    <PersonRows className="max-w-form">
      {skills.map((skill) => (
        <li className={PERSON_ROW_CLASS} key={skill.id}>
          <SkillWords
            detail={getDetail(skill)}
            hasMarks={hasMarks}
            isTested={skill.test !== null}
            name={getSkillName({ language, skill })}
          />
          <SkillWork brands={skill.brands} pictures={skill.pictures} />
        </li>
      ))}
    </PersonRows>
  );
}
