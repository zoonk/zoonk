import { type Reasoning } from "@zoonk/ai/provider-options";
import {
  type ExamReadingFindings,
  type ReadSubject,
  checkExamReading,
} from "@zoonk/ai/tasks/research/check-exam-reading";
import {
  type BlueprintContent,
  type ReadingProblem,
} from "@zoonk/core/library/exams/blueprint-contract";
import { EMPTY_BLUEPRINT_CONTENT } from "@zoonk/core/library/exams/empty-blueprint-content";
import { findReadingProblems } from "@zoonk/core/library/exams/reading-check";
import { type EvalDocument, loadDocument } from "../extract-exam-blueprint/generate";

export type CheckReadingEvalInput = {
  documents: EvalDocument[];
  exam: string;
  subjects: ReadSubject[];
  total: number | null;
};

export type CheckReadingEvalOutput = ExamReadingFindings & { problems: ReadingProblem[] };

function toContent({ subjects, total }: CheckReadingEvalInput): BlueprintContent {
  return {
    ...EMPTY_BLUEPRINT_CONTENT,
    edition: { ...EMPTY_BLUEPRINT_CONTENT.edition, questionCount: total },
    structure: {
      formats: [],
      mock: null,
      rules: [],
      subjects: subjects.map((subject) => ({
        citation: { passage: subject.name, sourceId: "document-1" },
        group: null,
        name: subject.name,
        questions: subject.questions,
        shortName: null,
        ...(subject.headings?.length && {
          topicGroups: subject.headings.map((name) => ({ name, topics: [] })),
        }),
        topics: [],
        weight: null,
      })),
    },
  };
}

export async function generateReadingCheck(
  input: CheckReadingEvalInput & { model: string; reasoning?: Reasoning; useFallback?: boolean },
) {
  const documents = await Promise.all(input.documents.map((document) => loadDocument(document)));

  const result = await checkExamReading({
    documents,
    exam: input.exam,
    model: input.model,
    reasoning: input.reasoning,
    subjects: input.subjects,
    total: input.total,
    useFallback: false,
  });

  const problems = findReadingProblems({
    checked: input.subjects,
    content: toContent(input),
    documents: documents.map((document, index) => ({
      sourceId: `document-${index + 1}`,
      text: document.text,
    })),
    findings: result.data,
  });

  return { ...result, data: { ...result.data, problems } };
}
