import { type Reasoning } from "@zoonk/ai/provider-options";
import {
  type NoticeDocuments,
  findNoticeDocuments,
} from "@zoonk/ai/tasks/research/find-notice-documents";
import { type EvalDocument, loadDocument } from "../extract-exam-blueprint/generate";

export type NoticeDocumentsEvalInput = {
  documents: EvalDocument[];
  exam: string;
  language: string;
  /** Null when nobody said which of the exam's jobs they want. */
  role: string | null;
};

export type NoticeDocumentsEvalOutput = NoticeDocuments;

export async function generateNoticeDocuments({
  documents,
  exam,
  model,
  reasoning,
  role,
}: NoticeDocumentsEvalInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  return findNoticeDocuments({
    documents: await Promise.all(documents.map((document) => loadDocument(document))),
    exam,
    model,
    reasoning,
    role,
    useFallback: false,
  });
}
