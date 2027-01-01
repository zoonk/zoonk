import { type Reasoning } from "@zoonk/ai/provider-options";
import { type ExamRoles, findExamRoles } from "@zoonk/ai/tasks/research/find-exam-roles";
import { preferDocumentText } from "@zoonk/ai/tasks/research/research-documents";
import { type EvalDocument, loadDocument } from "../extract-exam-blueprint/generate";

export type ExamRolesEvalInput = {
  documents: EvalDocument[];
  exam: string;
  language: string;
  /** Null when nobody said which of the exam's jobs they want. */
  role: string | null;
};

export type ExamRolesEvalOutput = ExamRoles;

export async function generateExamRoles(
  input: ExamRolesEvalInput & { model: string; reasoning?: Reasoning; useFallback?: boolean },
) {
  const documents = await Promise.all(input.documents.map((document) => loadDocument(document)));

  return findExamRoles({
    documents: preferDocumentText(documents),
    exam: input.exam,
    model: input.model,
    reasoning: input.reasoning,
    role: input.role,
    useFallback: false,
  });
}
