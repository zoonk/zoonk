import "server-only";
import { findSubjectQuestions } from "@zoonk/ai/tasks/research/find-subject-questions";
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
    today: new Date().toISOString().slice(0, "YYYY-MM-DD".length),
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
