import { type Reasoning, taskServiceTier } from "@zoonk/ai/provider-options";
import {
  type PartNumbersFinding,
  findPartNumbers,
} from "@zoonk/ai/tasks/research/find-part-numbers";
import { type BlueprintContent } from "@zoonk/core/library/exams/blueprint-contract";
import { applyPartNumbers, listPartPairs } from "@zoonk/core/library/exams/part-numbers";
import { type EvalDocument, loadDocument } from "../extract-exam-blueprint/generate";

/** A subject as the exam's reading found it: its part, the other parts that test it, its count. */
type PartSubject = {
  group: string;
  name: string;
  otherGroups?: string[];
  questions: number | null;
  shortName?: string;
};

export type PartNumbersEvalInput = {
  documents: EvalDocument[];
  exam: string;
  language: string;
  /** Tests the notice scores on their own, such as a redação. */
  ownTests?: string[];
  subjects: PartSubject[];
};

type KeptNumbers = { maxPoints: number | null; questions: number | null };

/** `kept` is what production stores: each subject's numbers by part, after code checked them. */
export type PartNumbersEvalOutput = {
  findings: PartNumbersFinding[];
  kept: Record<string, Record<string, KeptNumbers>>;
};

function toContent({ ownTests = [], subjects }: PartNumbersEvalInput): BlueprintContent {
  return {
    edition: {
      check: null,
      citations: [],
      dates: [],
      noticeUrl: null,
      questionCount: null,
      sourceHash: "eval",
      timeZone: null,
      year: null,
    },
    structure: {
      formats: [],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: {
          description: "",
          method: "raw",
          parts: ownTests.map((name) => ({
            citation: { passage: name, sourceId: "document-1" },
            maxPoints: null,
            minimum: null,
            name,
            qualifying: false,
            questions: null,
          })),
        },
        sections: [],
        timeLimitMinutes: null,
        totalQuestions: null,
      },
      rules: [],
      subjects: subjects.map((subject) => ({
        citation: { passage: subject.name, sourceId: "document-1" },
        group: subject.group,
        name: subject.name,
        ...(subject.otherGroups && { otherGroups: subject.otherGroups }),
        questions: subject.questions,
        shortName: subject.shortName ?? null,
        topics: [],
        weight: null,
      })),
    },
    topicFrequency: [],
  };
}

export async function generatePartNumbers(
  input: PartNumbersEvalInput & { model: string; reasoning?: Reasoning },
) {
  const documents = await Promise.all(input.documents.map((document) => loadDocument(document)));
  const content = toContent(input);

  const result = await findPartNumbers({
    documents,
    exam: input.exam,
    model: input.model,
    pairs: listPartPairs(content),
    reasoning: input.reasoning,
    serviceTier: taskServiceTier("find-part-numbers"),
    useFallback: false,
  });

  const checked = applyPartNumbers({
    content,
    documents: documents.map((document, index) => ({
      sourceId: `document-${index + 1}`,
      text: document.text,
    })),
    findings: result.data,
  });

  const kept = Object.fromEntries(
    checked.structure.subjects.flatMap((subject) =>
      subject.partNumbers
        ? [
            [
              subject.name,
              Object.fromEntries(
                subject.partNumbers.map((item) => [
                  item.part,
                  { maxPoints: item.maxPoints, questions: item.questions },
                ]),
              ),
            ],
          ]
        : [],
    ),
  );

  const data: PartNumbersEvalOutput = { findings: result.data, kept };
  return { ...result, data };
}
