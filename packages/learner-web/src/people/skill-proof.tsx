import { Readout } from "@zoonk/learn/_components/finish-readout";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { type SkillFacts, useSkillDetail, useSkillLevel } from "./use-skill-words";

/** A test says its day in full; lessons finished read as they do on the row. */
export function useSkillLine() {
  const t = useExtracted();
  const locale = useAppLocale();
  const getDetail = useSkillDetail();
  const getLevel = useSkillLevel();

  return (skill: SkillFacts) => {
    if (!skill.test) {
      return getDetail(skill);
    }

    const { testedOn } = skill.test;

    return [
      getLevel(skill),
      t({
        description: "Under a skill somebody passed the test of. {date} is a whole date.",
        message: "Tested on {date}",
        values: {
          date: formatIsoDate({
            isoDate: testedOn,
            locale,
            role: "sentence",
            today: testedOn,
            year: "always",
          }),
        },
      }),
    ]
      .filter(Boolean)
      .join(" · ");
  };
}

const HINTS = 0;

/** What the test was: how much it asked, and that nothing helped. */
export function TestFacts({ questions }: { questions: number }) {
  const t = useExtracted();

  return (
    <div className="flex gap-12">
      <Readout
        label={t({
          description: "Under a number: how many questions somebody's test had.",
          message: "{count, plural, one {question} other {questions}}",
          values: { count: questions },
        })}
      >
        {questions}
      </Readout>
      <Readout
        label={t({ description: "Under a zero: nobody gets hints in a test.", message: "hints" })}
      >
        {HINTS}
      </Readout>
    </div>
  );
}

export function SkillTopics({ topics }: { topics: readonly string[] }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over what the test somebody passed, or the lessons they finished, covered.",
          message: "What it covered",
        })}
      </PageSectionTitle>
      <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {topics.map((topic) => (
          <li className="text-sm leading-5" key={topic}>
            {topic}
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
