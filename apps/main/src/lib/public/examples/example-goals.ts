import { type SolutionSlug } from "@/lib/public/marketing-pages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getLocaleExampleSet } from "./locale-example-sets";

/** What an example exam asks for, as the topics somebody faces all at once. */
export async function getExampleTopics(): Promise<string[]> {
  const { lessons } = getLocaleExampleSet(await getAppLocale()).exam;
  return [lessons.title, ...lessons.titles, lessons.next];
}

export async function getExampleGoals(): Promise<Record<SolutionSlug, string>> {
  const { career, exam, goals } = getLocaleExampleSet(await getAppLocale());

  return {
    "career-change": career.goal,
    "exam-prep": exam.goal,
    "grow-your-business": goals.business,
    "language-learning": goals.language,
    "learn-anything": goals.anything,
    "school-and-college": goals.school,
  };
}
