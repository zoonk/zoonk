import { type Reasoning } from "@zoonk/ai/provider-options";
import {
  type DomainShareFinding,
  type DomainShareSubject,
  findDomainShares,
} from "@zoonk/ai/tasks/research/find-domain-shares";
import { preferDocumentText } from "@zoonk/ai/tasks/research/research-documents";
import {
  type BlueprintContent,
  type ExamStructure,
} from "@zoonk/core/library/exams/blueprint-contract";
import { applyDomainShares, listShareSubjects } from "@zoonk/core/library/exams/domain-shares";
import { normalizeString } from "@zoonk/utils/string";
import { type EvalDocument, loadDocument } from "../extract-exam-blueprint/generate";

/** A subject and its headings as the exam's reading found them. */
export type ShareSubject = { headings: string[]; name: string; questions: number | null };

/**
 * `reading` is a stored reading, so the read asks about whatever level it put the domains at;
 * `subjects` builds one whose subjects hold the headings.
 */
export type DomainSharesEvalInput = {
  documents: EvalDocument[];
  exam: string;
  language: string;
} & ({ reading: ExamStructure } | { subjects: ShareSubject[] });

/**
 * `shares` is what production keeps: each subject's or scored part's headings with the share code
 * accepted, or null. `unkept` is why code dropped shares the read named for a whole subject or part.
 */
export type DomainSharesEvalOutput = {
  findings: DomainShareFinding[];
  shares: Record<string, Record<string, number | null>>;
  unkept: string[];
};

function toStructure(subjects: readonly ShareSubject[]): ExamStructure {
  return {
    formats: [],
    mock: null,
    rules: [],
    subjects: subjects.map((subject) => ({
      citation: { passage: subject.name, sourceId: "document-1" },
      name: subject.name,
      questions: subject.questions,
      topicGroups: subject.headings.map((name) => ({ name, topics: [] })),
      topics: [],
      weight: null,
    })),
  };
}

function toContent(input: DomainSharesEvalInput): BlueprintContent {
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
    structure: "reading" in input ? input.reading : toStructure(input.subjects),
    topicFrequency: [],
  };
}

/** A heading's kept share: on the subject's heading, or on the subject a part seats. */
function findKeptShare({
  content,
  heading,
  unit,
}: {
  content: BlueprintContent;
  heading: string;
  unit: DomainShareSubject;
}): number | null {
  const { subjects } = content.structure;
  const subject = subjects.find((item) => item.name === unit.name && item.topicGroups);
  const group = subject?.topicGroups?.find((item) => item.name === heading);

  if (group) {
    return group.share ?? null;
  }

  const member = subjects.find((item) => normalizeString(item.name) === normalizeString(heading));
  return member?.partShares?.find((entry) => entry.part === unit.name)?.share ?? null;
}

export async function generateDomainShares(
  input: DomainSharesEvalInput & { model: string; reasoning?: Reasoning },
) {
  const documents = preferDocumentText(
    await Promise.all(input.documents.map((document) => loadDocument(document))),
  );

  const content = toContent(input);
  const subjects = listShareSubjects(content);

  const result = await findDomainShares({
    documents,
    exam: input.exam,
    model: input.model,
    reasoning: input.reasoning,
    subjects,
    useFallback: false,
  });

  const kept = applyDomainShares({
    content,
    documents: documents.map((document, index) => ({
      sourceId: `document-${index + 1}`,
      text: document.text,
    })),
    findings: result.data,
  });

  const shares = Object.fromEntries(
    subjects.map((unit) => [
      unit.name,
      Object.fromEntries(
        unit.headings.map((heading) => [
          heading,
          findKeptShare({ content: kept.content, heading, unit }),
        ]),
      ),
    ]),
  );

  const data: DomainSharesEvalOutput = { findings: result.data, shares, unkept: kept.unkept };
  return { ...result, data };
}
