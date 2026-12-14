import { type Reasoning, taskServiceTier } from "@zoonk/ai/provider-options";
import { readSubjectTopics } from "@zoonk/ai/tasks/research/read-subject-topics";
import { preferDocumentText } from "@zoonk/ai/tasks/research/research-documents";
import { type SubjectTopics, type TopicSubject } from "@zoonk/ai/tasks/research/subject-topics";
import { findNamesInDocument } from "@zoonk/core/library/exams/passage-check";
import { type EvalDocument, loadDocument } from "../extract-exam-blueprint/generate";

/** `subjects` as a blueprint reading lists them; `subject` is the index of the one to read. */
export type SubjectTopicsEvalInput = {
  documents: EvalDocument[];
  exam: string;
  subject: number;
  subjects: TopicSubject[];
};

export type SubjectTopicsEvalOutput = SubjectTopics & {
  topicCheck: { found: number; total: number };
};

export async function generateSubjectTopics(
  input: SubjectTopicsEvalInput & { model: string; reasoning?: Reasoning },
) {
  const documents = preferDocumentText(
    await Promise.all(input.documents.map((document) => loadDocument(document))),
  );

  const result = await readSubjectTopics({
    documents,
    exam: input.exam,
    model: input.model,
    reasoning: input.reasoning,
    serviceTier: taskServiceTier("read-subject-topics"),
    subject: input.subject,
    subjects: input.subjects,
    useFallback: false,
  });

  const stated = new Set(
    documents.flatMap((document) =>
      document.text
        ? [...findNamesInDocument({ names: result.data.topics, text: document.text })]
        : [],
    ),
  );

  const data: SubjectTopicsEvalOutput = {
    ...result.data,
    topicCheck: { found: stated.size, total: new Set(result.data.topics).size },
  };

  return { ...result, data };
}
