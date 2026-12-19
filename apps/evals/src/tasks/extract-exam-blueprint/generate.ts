import { meterAsExtra } from "@zoonk/ai/provenance/billed-calls";
import { type Reasoning, taskServiceTier } from "@zoonk/ai/provider-options";
import { checkCitedFacts } from "@zoonk/ai/tasks/research/check-cited-facts";
import { checkExamReading } from "@zoonk/ai/tasks/research/check-exam-reading";
import {
  type BlueprintExtraction,
  extractExamBlueprint,
} from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type ResearchDocument } from "@zoonk/ai/tasks/research/research-documents";
import { toBlueprintContent } from "@zoonk/core/library/exams/blueprint-content";
import {
  type BlueprintContent,
  type ReadingProblem,
} from "@zoonk/core/library/exams/blueprint-contract";
import {
  listBlueprintFacts,
  toCheckBatches,
  toCitedFacts,
} from "@zoonk/core/library/exams/blueprint-facts";
import { listExtractionPassages } from "@zoonk/core/library/exams/blueprint-passages";
import { toMaterialContent } from "@zoonk/core/library/exams/material-topics";
import { isPassageInDocument } from "@zoonk/core/library/exams/passage-check";
import {
  findReadingProblems,
  findWholeExamSubjects,
  isContradiction,
  toReadingCorrections,
} from "@zoonk/core/library/exams/reading-check";
import { fetchDocument } from "@zoonk/core/library/sources/fetch-document";
import { parseDocument } from "@zoonk/core/library/sources/parse-document";
import { type DocumentPin, fetchPinnedDocument } from "./pinned-document";
import { withScannedPages } from "./scanned-pages";

export type EvalDocument =
  | { pin?: DocumentPin; title: string; url: string }
  | { text: string; title: string };

export type ExtractionEvalInput = {
  exam: string;
  documents: EvalDocument[];
  leftOut?: ReadingProblem[];
  /** The learner's own material, read privately, rather than an exam's notice. */
  material?: boolean;
  namedSubjects?: string[];
};

export type ExtractionEvalOutput = BlueprintExtraction & {
  reading: { problems: ReadingProblem[] };
  passageCheck: { found: number; total: number };
  kept: BlueprintContent;
  check: { claims: number; inputTokens: number; kept: number; outputTokens: number };
};

export async function loadDocument(document: EvalDocument): Promise<ResearchDocument> {
  if ("text" in document) {
    return { file: null, images: [], text: document.text, title: document.title, url: null };
  }

  const { pin, title, url } = document;
  const fetched = pin ? await fetchPinnedDocument({ pin, url }) : await fetchDocument(url);

  const parsed = await parseDocument({
    bytes: fetched.bytes,
    charset: fetched.charset,
    contentType: fetched.contentType,
  });

  const isPdf = fetched.contentType === "application/pdf";

  const { visualPages } = parsed;

  // The app reads scanned pages when it saves the file, so they aren't the reading's cost.
  const text = visualPages
    ? await meterAsExtra(() =>
        withScannedPages({ bytes: fetched.bytes, indices: visualPages, text: parsed.text }),
      )
    : parsed.text;

  return {
    file: isPdf ? { data: fetched.bytes, mediaType: fetched.contentType } : null,
    images: parsed.images,
    text,
    title,
    url: fetched.url,
  };
}

function checkPassages({
  documents,
  extraction,
}: {
  documents: ResearchDocument[];
  extraction: BlueprintExtraction;
}) {
  const passages = listExtractionPassages(extraction);

  const found = passages.filter((item) => {
    const text = documents[item.document - 1]?.text;
    return text ? isPassageInDocument({ passage: item.passage, text }) : false;
  });

  return { found: found.length, total: passages.length };
}

type EvalDocumentSource = { official: boolean; sourceId: string; text: string | null };

function toSources(documents: ResearchDocument[]): EvalDocumentSource[] {
  return documents.map((document, index) => ({
    official: document.url !== null,
    sourceId: `document-${index + 1}`,
    text: document.text,
  }));
}

async function keepCheckedFacts({
  documents,
  exam,
  extraction,
  material,
}: {
  documents: ResearchDocument[];
  exam: string;
  extraction: BlueprintExtraction;
  material: boolean;
}): Promise<Pick<ExtractionEvalOutput, "check" | "kept">> {
  const extractionDocuments = toSources(documents);
  const facts = listBlueprintFacts({ documents: extractionDocuments, exam, extraction, material });
  const cited = toCitedFacts(facts);

  const checks = await Promise.all(
    toCheckBatches(cited).map((batch) =>
      checkCitedFacts({ facts: batch, serviceTier: taskServiceTier("check-cited-facts") }),
    ),
  );

  const supportedIds = checks.flatMap((check) => check.data.supportedIds);

  const kept = toBlueprintContent({
    documents: extractionDocuments,
    extraction,
    facts,
    noticeUrl: null,
    sourceHash: "eval",
    supportedIds,
  });

  return {
    check: {
      claims: cited.length,
      inputTokens: checks.reduce((total, check) => total + (check.usage.inputTokens ?? 0), 0),
      kept: supportedIds.length,
      outputTokens: checks.reduce((total, check) => total + (check.usage.outputTokens ?? 0), 0),
    },
    kept: material ? toMaterialContent({ content: kept, documents: extractionDocuments }) : kept,
  };
}

async function readChecked({
  corrections,
  documents,
  input,
}: {
  corrections: ReadingProblem[];
  documents: ResearchDocument[];
  input: ExtractionEvalInput & { model: string; reasoning?: Reasoning };
}) {
  const result = await extractExamBlueprint({
    corrections: corrections.flatMap((problem) =>
      toReadingCorrections({ documents: toSources(documents), problem }),
    ),
    documents,
    exam: input.exam,
    model: input.model,
    namedSubjects: input.namedSubjects,
    reasoning: input.reasoning,
    serviceTier: taskServiceTier("extract-exam-blueprint"),
    useFallback: false,
  });

  const checked = result.data;
  const material = input.material ?? false;

  // The app runs these checks in a later step, so they're spent here but aren't the reading's cost.
  const [kept, findings] = await meterAsExtra(() =>
    Promise.all([
      keepCheckedFacts({ documents, exam: input.exam, extraction: checked, material }),
      material
        ? null
        : checkExamReading({
            documents,
            exam: input.exam,
            serviceTier: taskServiceTier("check-exam-reading"),
            subjects: checked.subjects.map((subject) => ({
              headings: (subject.topicHeadings ?? []).map((heading) => heading.name),
              name: subject.name,
              questions: subject.questions,
            })),
            total: checked.mock?.totalQuestions ?? checked.edition.questionCount,
          }),
    ]),
  );

  const problems = findings
    ? findReadingProblems({
        checked: checked.subjects,
        content: kept.kept,
        documents: toSources(documents),
        findings: findings.data,
        read: checked,
      })
    : [];

  return { ...kept, problems, result };
}

export async function generateExtraction(
  input: ExtractionEvalInput & { model: string; reasoning?: Reasoning; useFallback?: boolean },
) {
  const documents = await Promise.all(input.documents.map((document) => loadDocument(document)));
  const corrections = input.leftOut ?? [];
  const first = await readChecked({ corrections, documents, input });

  const contradiction =
    findWholeExamSubjects(first.kept) ?? first.problems.find((problem) => isContradiction(problem));

  const isCorrected = corrections.some((problem) => isContradiction(problem));

  // As the app does: counts that contradict the exam's get one more reading told about them.
  const { check, kept, problems, result } =
    contradiction && !isCorrected
      ? await readChecked({
          corrections: first.problems.length > 0 ? first.problems : [contradiction],
          documents,
          input,
        })
      : first;

  return {
    ...result,
    data: {
      ...result.data,
      check,
      kept,
      passageCheck: checkPassages({ documents, extraction: result.data }),
      reading: { problems },
    },
  };
}
