import { getAppLocale } from "@/i18n/locale";
import { type SolutionSlug } from "@/lib/public/marketing-pages";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ExampleSet } from "./example-set";
import { type ExampleExamDate, getExampleExamDate, getExampleSet } from "./get-example-set";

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

/** One example goal for each Solutions page, in this page's language and for its country. */
export async function getExampleGoals(): Promise<Record<SolutionSlug, string>> {
  const [locale, set, examDate] = await Promise.all([
    getAppLocale(),
    getExampleSet(),
    getExampleExamDate(),
  ]);

  const { career, exam, goals } = set;

  return {
    "career-change": career.goal,
    "exam-prep": formatExamGoal({ exam, examDate, locale }),
    "grow-your-business": goals.business,
    "language-learning": goals.language,
    "learn-anything": goals.anything,
    "school-and-college": goals.school,
  };
}
