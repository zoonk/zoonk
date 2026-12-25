import "server-only";
import { findSubjectQuestions } from "@zoonk/ai/tasks/research/find-subject-questions";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { findSubjectQuestionsLookup } from "./record-subject-questions";

export async function researchSubjectQuestions({
  analytics,
  examBlueprintId,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
}) {
  const lookup = await findSubjectQuestionsLookup({ examBlueprintId });

  if (!lookup) {
    return;
  }

  const { data } = await findSubjectQuestions({
    ...lookup,
    analytics,
    today: toIsoDay(new Date()),
  });

  return {
    board: data.board,
    edition: data.edition,
    examBlueprintId,
    questions: data.questions,
    source: data.source,
    subjects: lookup.subjects,
  };
}
