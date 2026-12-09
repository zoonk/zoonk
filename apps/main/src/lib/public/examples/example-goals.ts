import { getAppLocale } from "@/i18n/locale";
import { type SolutionSlug } from "@/lib/public/marketing-pages";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ExampleSet } from "./example-set";
import { type ExampleExamDate, getLocaleExampleExamDate } from "./get-example-set";
import { getLocaleExampleSet } from "./locale-example-sets";

function formatExamGoal({
  exam,
  examDate,
  locale,
}: {
  exam: ExampleSet["exam"];
  examDate: ExampleExamDate | null;
  locale: SupportedLocale;
}): string {
  if (!("sittings" in exam)) {
    return exam.goal;
  }

  const isoDate = examDate?.isoDate ?? exam.sittings[0];

  return exam.goal(
    formatIsoDate({ isoDate, locale, role: "sentenceMonth", today: isoDate, year: "never" }),
  );
}

/** Takes the locale, so the home share card, which can't read root params, uses it too. */
export async function getLocaleExampleGoals(
  locale: SupportedLocale,
): Promise<Record<SolutionSlug, string>> {
  const examDate = await getLocaleExampleExamDate(locale);
  const { career, exam, goals } = getLocaleExampleSet(locale);

  return {
    "career-change": career.goal,
    "exam-prep": formatExamGoal({ exam, examDate, locale }),
    "grow-your-business": goals.business,
    "language-learning": goals.language,
    "learn-anything": goals.anything,
    "school-and-college": goals.school,
  };
}

export async function getExampleGoals(): Promise<Record<SolutionSlug, string>> {
  return getLocaleExampleGoals(await getAppLocale());
}
