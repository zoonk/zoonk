import { recordSubjectQuestions } from "@zoonk/core/library/exams/record-subject-questions";
import { researchSubjectQuestions } from "@zoonk/core/library/exams/research-subject-questions";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { publishWithExamWords } from "../publish-exam-words";

async function findSubjectQuestionsStep(input: Parameters<typeof researchSubjectQuestions>[0]) {
  "use step";
  return researchSubjectQuestions(input);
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
