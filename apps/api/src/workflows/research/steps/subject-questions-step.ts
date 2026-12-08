import { findSubjectQuestions } from "@zoonk/ai/tasks/research/find-subject-questions";
import {
  findSubjectQuestionsLookup,
  recordSubjectQuestions,
} from "@zoonk/core/library/exams/record-subject-questions";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { publishWithExamWords } from "../publish-exam-words";

async function findSubjectQuestionsStep({
  analytics,
  examBlueprintId,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
}) {
  "use step";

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

async function saveSubjectQuestionsStep(input: Parameters<typeof recordSubjectQuestions>[0]) {
  "use step";
  return checkedExamPublication(() => recordSubjectQuestions(input));
}

export async function lookUpSubjectQuestionsStep(
  request: Parameters<typeof findSubjectQuestionsStep>[0],
) {
  const finding = await findSubjectQuestionsStep(request);

  if (finding) {
    await publishWithExamWords(
      (deferred) => saveSubjectQuestionsStep({ ...finding, deferred }),
      request.analytics,
      "later",
    );
  }
}
