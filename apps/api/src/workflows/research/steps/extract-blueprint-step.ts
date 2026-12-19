import {
  type BlueprintReading,
  type BlueprintRequest,
  assembleBlueprint,
  checkBlueprintReading,
  extractBlueprintDraft,
  prepareBlueprintChecks,
} from "@zoonk/core/library/exams/extract-blueprint";
import { readBlueprintSections } from "@zoonk/core/library/exams/read-blueprint-sections";
import { checkSourceFacts } from "@zoonk/core/library/sources/check-source-facts";
import { FatalError } from "workflow";
import { reportFromWorkflow } from "../../_shared/workflow-report";
import { readBlueprintFormatsStep } from "./blueprint-formats-step";
import { readSubjectTopicsStep, warmSubjectTopicsStep } from "./subject-topics-step";
import { readWrittenGradingStep } from "./written-grading-step";
import { readWrittenTaskSubjectsStep } from "./written-task-subjects-step";

function requireSources<T>(value: T | null): T {
  if (value === null) {
    throw new FatalError("None of the research sources exist anymore.");
  }

  return value;
}

async function checkReading(input: Parameters<typeof checkBlueprintReading>[0]) {
  "use step";
  return checkBlueprintReading(input);
}

async function extractBlueprintDraftStep(input: BlueprintRequest & { fallbackModel?: string }) {
  "use step";
  return requireSources(await extractBlueprintDraft(input));
}

async function readDraft(input: BlueprintRequest) {
  const first = await extractBlueprintDraftStep(input);

  if (!first.filtered) {
    return first;
  }

  await reportFromWorkflow("Exam reading stopped by a content filter", { details: first.filtered });

  if (first.fallbackModel) {
    const next = await extractBlueprintDraftStep({ ...input, fallbackModel: first.fallbackModel });

    if (!next.filtered) {
      return next;
    }

    await reportFromWorkflow("Exam reading stopped by a content filter", {
      details: next.filtered,
    });
  }

  throw new FatalError("The provider filtered the exam reading.");
}

async function prepareBlueprintChecksStep(input: Parameters<typeof prepareBlueprintChecks>[0]) {
  "use step";
  return prepareBlueprintChecks(input);
}

async function checkCitedFactsStep(input: Parameters<typeof checkSourceFacts>[0]) {
  "use step";
  return checkSourceFacts(input);
}

/** The first document is the notice whose hash the blueprint records. */
export async function extractBlueprint({
  analytics,
  background,
  corrections = [],
  exam,
  namedSubjects,
  shared,
  sourceIds,
}: BlueprintRequest): Promise<BlueprintReading> {
  const {
    documents,
    extraction: draft,
    serviceTier,
    unconfirmedTopics,
  } = await readDraft({
    analytics,
    background,
    corrections,
    exam,
    namedSubjects,
    shared,
    sourceIds,
  });

  const reads = { analytics, exam, serviceTier, sourceIds };

  const withFormats = await readBlueprintSections({
    extraction: draft.data,
    readFormats: (extraction) => readBlueprintFormatsStep({ ...reads, extraction }),
    readTopics: (input) => readSubjectTopicsStep({ ...reads, ...input }),
    unconfirmedTopics,
    warmTopics: () => warmSubjectTopicsStep(reads),
  });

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
    exam,
    gradings,
    reading: withSubjects,
    shared,
  });

  const [checks, findings] = await Promise.all([
    Promise.all(
      batches.map((batch) => checkCitedFactsStep({ analytics, facts: batch, serviceTier })),
    ),
    shared
      ? checkReading({ analytics, exam, extraction, serviceTier, sourceIds }).catch(
          async (error: unknown) => {
            await reportFromWorkflow("Checking an exam reading failed", {
              details: { sourceIds },
              error,
            });

            return null;
          },
        )
      : null,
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

async function assembleBlueprintStep(input: Parameters<typeof assembleBlueprint>[0]) {
  "use step";
  return requireSources(assembleBlueprint(input));
}
