import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkExamReading } from "@zoonk/ai/tasks/research/check-exam-reading";
import {
  type BlueprintExtraction,
  ContentFilteredError,
  extractExamBlueprint,
} from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import {
  type WrittenTaskGrading,
  applyWrittenGrading,
} from "@zoonk/ai/tasks/research/read-written-grading";
import { isTopicsCorrection } from "@zoonk/ai/tasks/research/subject-topics";
import { safeAsync } from "@zoonk/utils/error";
import { type checkSourceFacts } from "../sources/check-source-facts";
import { type SourceDocument, loadSourceDocuments } from "../sources/load-source-documents";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { type ReusePolicy } from "../sources/source-contract";
import { type ConfirmedReading, listConfirmedIds, settleConfirmed } from "./blueprint-confirmed";
import { isUsableBlueprint, toBlueprintContent } from "./blueprint-content";
import { type BlueprintContent, type ReadingProblem } from "./blueprint-contract";
import { listBlueprintFacts, toCheckBatches, toCitedFacts } from "./blueprint-facts";
import { toReusePolicy } from "./blueprint-reuse-policy";
import { separateProvisionalDays } from "./exam-days-check";
import { toMaterialContent } from "./material-topics";
import { findReadingProblems, findWholeExamSubjects, toReadingCorrections } from "./reading-check";

export type BlueprintReading = {
  content: BlueprintContent;
  problems: ReadingProblem[] | null;
  provenance: { generatedAt: string; model: string; promptVersion: string; runId: string };
  reusePolicy: { policy: ReusePolicy; sourceId: string } | null;
  usable: boolean;
  /** Subjects that each hold the whole exam: a reading no planner may use. */
  wholeExamSubjects: ReadingProblem | null;
};

type BlueprintTextDocument = Pick<
  SourceDocument,
  "contentHash" | "id" | "official" | "text" | "url"
>;

function toExtractionDocument({ id, official, text }: BlueprintTextDocument) {
  return { official, sourceId: id, text };
}

function toReadSubjects(extraction: BlueprintExtraction) {
  return extraction.subjects.map((subject) => ({
    headings: (subject.topicHeadings ?? []).map((heading) => heading.name),
    name: subject.name,
    questions: subject.questions,
  }));
}

export async function checkBlueprintReading({
  analytics,
  sourceIds,
  exam,
  extraction,
  serviceTier,
}: {
  analytics: ResearchAnalytics;
  sourceIds: string[];
  exam: string;
  extraction: BlueprintExtraction;
  serviceTier: ReturnType<typeof chooseServiceTier>;
}) {
  const documents = await loadSourceDocuments(sourceIds, { preferText: true });

  const { data } = await checkExamReading({
    analytics,
    documents,
    exam,
    serviceTier,
    subjects: toReadSubjects(extraction),
    total: extraction.mock?.totalQuestions ?? extraction.edition.questionCount,
  });

  return data;
}

export type BlueprintRequest = {
  analytics: ResearchAnalytics;
  background: boolean;
  /** What the stored reading of this same notice holds, which a re-read doesn't check again. */
  confirmed?: ConfirmedReading | null;
  corrections?: ReadingProblem[];
  exam: string;
  namedSubjects?: string[];
  shared: boolean;
  sourceIds: string[];
};

export async function extractBlueprintDraft({
  analytics,
  background,
  corrections = [],
  exam,
  namedSubjects,
  sourceIds,
  fallbackModel,
}: BlueprintRequest & { fallbackModel?: string }) {
  const documents = await loadSourceDocuments(sourceIds);
  const [notice] = documents;

  if (!notice) {
    return null;
  }

  // A reading generates for minutes, so flex's queue can push it past the step's 800 seconds, and
  // each retry is killed the same way.
  const serviceTier = chooseServiceTier({ wait: background ? "soon" : "learner" });

  const extractionDocuments = documents.map((doc) => toExtractionDocument(doc));

  const readingCorrections = corrections.flatMap((problem) =>
    toReadingCorrections({ documents: extractionDocuments, problem }),
  );

  const { data: extraction, error } = await safeAsync(() =>
    extractExamBlueprint({
      ...(fallbackModel && { model: fallbackModel, useFallback: false }),
      analytics,
      corrections: readingCorrections,
      documents,
      exam,
      namedSubjects,
      readFollowUps: false,
      serviceTier,
    }),
  );

  if (error instanceof ContentFilteredError) {
    const { model, rawFinishReason, runId } = error;

    return {
      fallbackModel: error.fallbackModel,
      filtered: { model, rawFinishReason, runId, sourceId: notice.id },
    };
  }

  if (error) {
    throw error;
  }

  return {
    documents: documents.map(({ contentHash, id, official, text, url }) => ({
      contentHash,
      id,
      official,
      text,
      url,
    })),
    extraction,
    serviceTier,
    unconfirmedTopics: readingCorrections.flatMap((correction) =>
      isTopicsCorrection(correction) && correction.subject ? [correction.subject] : [],
    ),
  };
}

export function prepareBlueprintChecks({
  confirmed = null,
  documents,
  exam,
  gradings,
  reading,
  shared,
}: {
  confirmed?: ConfirmedReading | null;
  documents: BlueprintTextDocument[];
  exam: string;
  gradings: WrittenTaskGrading[];
  reading: BlueprintExtraction;
  shared: boolean;
}) {
  const extraction = applyWrittenGrading({ extraction: reading, found: gradings });

  const extractionDocuments = documents.map((doc) => ({
    ...toExtractionDocument(doc),
    contentHash: doc.contentHash,
  }));

  const facts = settleConfirmed({
    confirmed: listConfirmedIds({ confirmed, documents: extractionDocuments, extraction }),
    facts: listBlueprintFacts({
      documents: extractionDocuments,
      exam,
      extraction,
      material: !shared,
    }),
  });

  return { batches: toCheckBatches(toCitedFacts(facts)), extraction, facts };
}

export function assembleBlueprint({
  checks,
  documents,
  extraction,
  facts,
  findings,
  provenance,
  shared,
}: {
  checks: Awaited<ReturnType<typeof checkSourceFacts>>[];
  documents: BlueprintTextDocument[];
  extraction: BlueprintExtraction;
  facts: ReturnType<typeof listBlueprintFacts>;
  findings: Awaited<ReturnType<typeof checkBlueprintReading>> | null;
  provenance: Awaited<ReturnType<typeof extractExamBlueprint>>["provenance"];
  shared: boolean;
}): BlueprintReading | null {
  const { generatedAt, model, promptVersion, runId } = provenance;
  const [notice] = documents;

  if (!notice) {
    return null;
  }

  const extractionDocuments = documents.map((doc) => toExtractionDocument(doc));

  const supportedIds = checks.flatMap((check) => check.data.supportedIds);

  const read = toBlueprintContent({
    documents: extractionDocuments,
    extraction,
    facts,
    noticeUrl: notice.url,
    sourceHash: notice.contentHash,
    supportedIds,
  });

  const annexHashes = Object.fromEntries(
    documents.slice(1).map((doc) => [doc.id, doc.contentHash]),
  );

  const checked = { ...read, edition: { ...read.edition, annexHashes } };

  const content = shared
    ? checked
    : toMaterialContent({ content: checked, documents: extractionDocuments });

  return {
    content: shared
      ? {
          ...content,
          edition: separateProvisionalDays({
            documents: extractionDocuments,
            edition: content.edition,
          }),
        }
      : content,
    problems: findings
      ? findReadingProblems({
          checked: toReadSubjects(extraction),
          content,
          documents: extractionDocuments,
          findings,
          read: extraction,
        })
      : null,
    provenance: { generatedAt, model, promptVersion, runId },
    reusePolicy: toReusePolicy({ extraction, facts, supportedIds }),
    usable: isUsableBlueprint({ content, shared }),
    wholeExamSubjects: findWholeExamSubjects(content),
  };
}
