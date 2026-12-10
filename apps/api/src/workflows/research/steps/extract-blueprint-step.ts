import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkCitedFacts } from "@zoonk/ai/tasks/research/check-cited-facts";
import { checkExamReading } from "@zoonk/ai/tasks/research/check-exam-reading";
import {
  type BlueprintExtraction,
  extractExamBlueprint,
} from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import {
  type WrittenTaskGrading,
  applyWrittenGrading,
} from "@zoonk/ai/tasks/research/read-written-grading";
import {
  applySubjectTopics,
  isTopicsCorrection,
  listTopicSubjects,
} from "@zoonk/ai/tasks/research/subject-topics";
import {
  isUsableBlueprint,
  toBlueprintContent,
  toReusePolicy,
} from "@zoonk/core/library/exams/blueprint-content";
import {
  type BlueprintContent,
  type ReadingProblem,
} from "@zoonk/core/library/exams/blueprint-contract";
import {
  listBlueprintFacts,
  toCheckBatches,
  toCitedFacts,
} from "@zoonk/core/library/exams/blueprint-facts";
import { toMaterialContent } from "@zoonk/core/library/exams/material-topics";
import {
  findReadingProblems,
  findWholeExamSubjects,
  toReadingCorrections,
} from "@zoonk/core/library/exams/reading-check";
import { loadSourceDocuments } from "@zoonk/core/library/sources/load-source-documents";
import { type ReusePolicy } from "@zoonk/core/library/sources/source-contract";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { FatalError } from "workflow";
import { reportFromWorkflow } from "../../_shared/workflow-report";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { readBlueprintFormatsStep } from "./blueprint-formats-step";
import { readSubjectTopicsStep } from "./subject-topics-step";
import { readWrittenGradingStep } from "./written-grading-step";
import { readWrittenTaskSubjectsStep } from "./written-task-subjects-step";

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
  Awaited<ReturnType<typeof loadSourceDocuments>>[number],
  "contentHash" | "id" | "text" | "url"
>;

function toReadSubjects(extraction: BlueprintExtraction) {
  return extraction.subjects.map((subject) => ({
    headings: (subject.topicHeadings ?? []).map((heading) => heading.name),
    name: subject.name,
    questions: subject.questions,
  }));
}

async function checkReading({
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
  "use step";

  const { data, error } = await safeAsync(async () => {
    const documents = await loadSourceDocuments(sourceIds, { preferText: true });

    return checkExamReading({
      analytics,
      documents,
      exam,
      serviceTier,
      subjects: toReadSubjects(extraction),
      total: extraction.mock?.totalQuestions ?? extraction.edition.questionCount,
    });
  });

  if (error) {
    reportFailure("Checking an exam reading failed", { details: { exam }, error });
  }

  return data?.data ?? null;
}

type ExtractInput = {
  analytics: ResearchAnalytics;
  background: boolean;
  corrections?: ReadingProblem[];
  exam: string;
  shared: boolean;
  sourceIds: string[];
};

async function extractBlueprintDraftStep({
  analytics,
  background,
  corrections = [],
  exam,
  sourceIds,
}: ExtractInput) {
  "use step";
  const documents = await loadSourceDocuments(sourceIds);
  const [notice] = documents;

  if (!notice) {
    throw new FatalError("None of the research sources exist anymore.");
  }

  // A reading generates for minutes, so flex's queue can push it past the step's 800 seconds, and
  // each retry is killed the same way.
  const serviceTier = chooseServiceTier({ wait: background ? "soon" : "learner" });

  const extractionDocuments = documents.map((document) => ({
    sourceId: document.id,
    text: document.text,
  }));

  const readingCorrections = corrections.flatMap((problem) =>
    toReadingCorrections({ documents: extractionDocuments, problem }),
  );

  const extraction = await extractExamBlueprint({
    analytics,
    corrections: readingCorrections,
    documents,
    exam,
    readFollowUps: false,
    serviceTier,
  });

  return {
    documents: documents.map(({ contentHash, id, text, url }) => ({ contentHash, id, text, url })),
    extraction,
    serviceTier,
    unconfirmedTopics: readingCorrections.flatMap((correction) =>
      isTopicsCorrection(correction) && correction.subject ? [correction.subject] : [],
    ),
  };
}

async function prepareBlueprintChecksStep({
  documents,
  gradings,
  reading,
  shared,
}: {
  documents: BlueprintTextDocument[];
  gradings: WrittenTaskGrading[];
  reading: BlueprintExtraction;
  shared: boolean;
}) {
  "use step";

  const extraction = applyWrittenGrading({ extraction: reading, found: gradings });

  const facts = listBlueprintFacts({
    documents: documents.map((document) => ({ sourceId: document.id, text: document.text })),
    extraction,
    material: !shared,
  });

  return { batches: toCheckBatches(toCitedFacts(facts)), extraction, facts };
}

async function checkCitedFactsStep(input: Parameters<typeof checkCitedFacts>[0]) {
  "use step";
  return checkCitedFacts(input);
}

/** The first document is the notice whose hash the blueprint records. */
export async function extractBlueprint({
  analytics,
  background,
  corrections = [],
  exam,
  shared,
  sourceIds,
}: ExtractInput): Promise<BlueprintReading> {
  const {
    documents,
    extraction: draft,
    serviceTier,
    unconfirmedTopics,
  } = await extractBlueprintDraftStep({
    analytics,
    background,
    corrections,
    exam,
    shared,
    sourceIds,
  });

  const reads = { analytics, exam, serviceTier, sourceIds };
  const subjects = listTopicSubjects(draft.data);

  const [topics, formatted] = await Promise.all([
    Promise.all(
      subjects.map(({ name }, subject) =>
        readSubjectTopicsStep({
          ...reads,
          earlierUnconfirmed: unconfirmedTopics.includes(name),
          subject,
          subjects,
        }),
      ),
    ),
    readBlueprintFormatsStep({ ...reads, extraction: draft.data }).catch(async (error: unknown) => {
      await reportFromWorkflow("Reading an exam's question formats failed", { error });
      return draft.data;
    }),
  ]);

  const withFormats = applySubjectTopics({ extraction: formatted, found: topics });

  const [withSubjects, gradings] = await Promise.all([
    readWrittenTaskSubjectsStep({ ...reads, extraction: withFormats }).catch(
      async (error: unknown) => {
        await reportFromWorkflow("Reading an exam's written task subjects failed", { error });
        return withFormats;
      },
    ),
    readWrittenGradingStep({ ...reads, extraction: withFormats }).catch(async (error: unknown) => {
      await reportFromWorkflow("Reading an exam's written grading failed", { error });
      return [];
    }),
  ]);

  const { batches, extraction, facts } = await prepareBlueprintChecksStep({
    documents,
    gradings,
    reading: withSubjects,
    shared,
  });

  const [checks, findings] = await Promise.all([
    Promise.all(
      batches.map((batch) => checkCitedFactsStep({ analytics, facts: batch, serviceTier })),
    ),
    shared ? checkReading({ analytics, exam, extraction, serviceTier, sourceIds }) : null,
  ]);

  return assembleBlueprintStep({
    checks,
    documents,
    extraction,
    facts,
    findings,
    provenance: draft.provenance,
    shared,
  });
}

async function assembleBlueprintStep({
  checks,
  documents,
  extraction,
  facts,
  findings,
  provenance,
  shared,
}: {
  checks: Awaited<ReturnType<typeof checkCitedFacts>>[];
  documents: BlueprintTextDocument[];
  extraction: BlueprintExtraction;
  facts: ReturnType<typeof listBlueprintFacts>;
  findings: Awaited<ReturnType<typeof checkReading>>;
  provenance: Awaited<ReturnType<typeof extractExamBlueprint>>["provenance"];
  shared: boolean;
}): Promise<BlueprintReading> {
  "use step";
  const { generatedAt, model, promptVersion, runId } = provenance;
  const [notice] = documents;

  if (!notice) {
    throw new FatalError("None of the research sources exist anymore.");
  }

  const extractionDocuments = documents.map((document) => ({
    sourceId: document.id,
    text: document.text,
  }));

  const supportedIds = checks.flatMap((check) => check.data.supportedIds);

  const checked = toBlueprintContent({
    documents: extractionDocuments,
    extraction,
    facts,
    noticeUrl: notice.url,
    sourceHash: notice.contentHash,
    supportedIds,
  });

  const content = shared
    ? checked
    : toMaterialContent({ content: checked, documents: extractionDocuments });

  return {
    content,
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
