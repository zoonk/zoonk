import { type SolutionSlug } from "@/lib/public/marketing-pages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getLocaleExampleSet } from "./locale-example-sets";

function getLocaleExampleGoals(locale: SupportedLocale): Record<SolutionSlug, string> {
  const { career, exam, goals } = getLocaleExampleSet(locale);

  return {
    "career-change": career.goal,
    "exam-prep": exam.goal,
    "grow-your-business": goals.business,
    "language-learning": goals.language,
    "learn-anything": goals.anything,
    "school-and-college": goals.school,
  };
}

export async function getExampleGoals(): Promise<Record<SolutionSlug, string>> {
  return getLocaleExampleGoals(await getAppLocale());
}
