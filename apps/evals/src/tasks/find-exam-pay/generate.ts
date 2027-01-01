import { type Reasoning } from "@zoonk/ai/provider-options";
import { findExamPay } from "@zoonk/ai/tasks/research/find-exam-pay";
import { preferDocumentText } from "@zoonk/ai/tasks/research/research-documents";
import { checkExamPay } from "@zoonk/core/library/exams/exam-pay-check";
import { type EvalDocument, loadDocument } from "../extract-exam-blueprint/generate";

export type ExamPayEvalInput = {
  documents: EvalDocument[];
  exam: string;
  jobs: string[];
  language: string;
};

/** What the model found for each job, and what's kept of it once its quote is checked. */
export type ExamPayEvalOutput = {
  job: string;
  found: string | null;
  kept: ReturnType<typeof checkExamPay>;
}[];

export async function generateExamPay(
  input: ExamPayEvalInput & { model: string; reasoning?: Reasoning; useFallback?: boolean },
) {
  const { exam, jobs, language, model, reasoning } = input;

  const documents = preferDocumentText(
    await Promise.all(input.documents.map((document) => loadDocument(document))),
  );

  const result = await findExamPay({ documents, exam, jobs, model, reasoning, useFallback: false });

  const texts = documents.map(({ text }, index) => ({ sourceId: `document-${index + 1}`, text }));

  const data: ExamPayEvalOutput = jobs.map((job, index) => {
    const finding = result.data.find((item) => item.job === index + 1);

    return {
      found: finding
        ? `${finding.amount} ${finding.currency} per ${finding.per}: ${finding.passage}`
        : null,
      job,
      kept: finding ? checkExamPay({ finding, language, texts }) : null,
    };
  });

  return { ...result, data };
}
