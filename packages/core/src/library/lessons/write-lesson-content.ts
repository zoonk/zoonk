import "server-only";
import { type CallReuse, type ServedSpeed, type ServiceTier } from "@zoonk/ai/provider-options";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { logWarning } from "@zoonk/utils/logger";
import { holdBackLessonDraft } from "../generation/hold-back-lesson";
import {
  recordDraftChecks,
  recordPracticeLosses,
  writtenPracticeLosses,
} from "../quality/lesson-quality-decision";
import { type LessonGateProblem, runLessonQualityGate } from "../quality/lesson-quality-gate";
import { repairWrittenLesson } from "../quality/lesson-repairs";
import {
  type GateResult,
  type LessonAnalytics,
  type LessonGate,
  type WrittenVersion,
  checkFixedLesson,
  fixVersionDraft,
  getLessonDocuments,
  practiceFallback,
  readLessonSources,
  toScreensToSave,
} from "./_utils/checked-version";
import { pickDraftWriter } from "./_utils/draft-writer";
import { readLessonRepairBase } from "./_utils/lesson-repair-base";
import {
  type LessonWritingInputs,
  loadLessonWritingInputs,
  toWritingContext,
} from "./_utils/lesson-writing-inputs";
import { saveLessonContent } from "./_utils/save-lesson-content";

export type LessonCheckPlan = {
  cite: boolean;
  lesson: WrittenLesson;
  repairBase?: string | null;
  review: boolean;
  version: number;
  writerModel: string;
  writerRunId?: string;
};

type LessonContentOutcome =
  | { status: "notClaimed" }
  | { status: "missingSpec" }
  | { status: "heldBack"; problems: LessonGateProblem[] }
  | { check: LessonCheckPlan; fixed: boolean; status: "published"; stepCount: number };

export type LessonDraftState = {
  cite: boolean;
  gate: LessonGate;
  inputs: LessonWritingInputs;
  attempted: (number | null)[] | null;
  review: boolean;
  version: WrittenVersion;
  writerRunId?: string;
};

export type LessonDraftToFix = {
  lessonId: string;
  draft: LessonDraftState;
  first: GateResult;
  status: "needsFix";
};

/**
 * Internal workflow bridge: the caller must hold the lesson's content claim, report the lesson
 * ready once it's saved (`completeLessonContent`) and dispatch returned background checks.
 */
export async function writeLessonContent({
  analytics,
  lessonId,
  reuse = "bounded",
  serviceTier,
  speed,
  workflowRunId,
}: {
  analytics?: LessonAnalytics;
  lessonId: string;
  reuse?: CallReuse;
  serviceTier?: ServiceTier;
  /** Only the first draft's writer: fixes and reviews keep the standard speed. */
  speed?: ServedSpeed;
  workflowRunId: string;
}): Promise<
  | Extract<LessonContentOutcome, { status: "missingSpec" | "notClaimed" }>
  | { draft: LessonDraftState; status: "drafted" }
> {
  const state = await loadLessonWritingInputs({ lessonId, workflowRunId });

  if (state.status !== "ready") {
    return state;
  }

  const { inputs } = state;
  const context = toWritingContext(inputs);
  const taskAnalytics = { contentScope: "shared" as const, traceId: workflowRunId, ...analytics };

  const writer = pickDraftWriter({ heldBackDrafts: inputs.heldBackDrafts, reuse });

  const draft = await writeLessonDraft({
    ...context,
    analytics: taskAnalytics,
    heldBackProblems: writer.heldBackProblems,
    model: writer.model,
    serviceTier,
    speed,
  });

  await recordPracticeLosses({
    lessonId,
    losses: writtenPracticeLosses({ lesson: draft.data, spec: inputs.spec, stage: "write" }),
    runId: draft.provenance.runId,
  });

  const writerModel = draft.provenance.model;
  const sources = readLessonSources(inputs);
  const cite = getLessonDocuments(inputs).length > 0;
  const review = inputs.ownerId === null;

  return {
    draft: {
      attempted: null,
      cite,
      gate: { analytics: taskAnalytics, context, serviceTier, sources, writerModel },
      inputs,
      review,
      version: {
        lesson: repairWrittenLesson({
          country: context.country,
          language: context.language,
          lesson: draft.data,
          spec: inputs.spec,
        }),
        provenanceByScreen: draft.data.screens.map(() => ({ ...draft.provenance, sources })),
      },
      writerRunId: draft.provenance.runId,
    },
    status: "drafted",
  };
}

/** Internal workflow bridge; one fix call, with the attempted draft carried by its step result. */
export async function fixLessonContent({
  draft,
  first,
  lessonId,
}: LessonDraftToFix): Promise<LessonDraftState> {
  const version = await fixVersionDraft({
    draft: draft.version,
    first,
    gate: draft.gate,
    lessonId,
  });

  return { ...draft, attempted: first.blocking.map((problem) => problem.screen), version };
}

/** Internal workflow bridge; one review call for a playable practice, including a repaired draft. */
export async function checkLessonContent({
  draft,
  lessonId,
  workflowRunId,
}: {
  draft: LessonDraftState;
  lessonId: string;
  workflowRunId: string;
}): Promise<LessonContentOutcome | LessonDraftToFix> {
  const { cite, gate, inputs, attempted, review, version: written } = draft;

  const checked = attempted
    ? await checkFixedLesson({ fixed: written.lesson, gate, review: "practice" })
    : await runLessonQualityGate({ ...gate, lesson: written.lesson, review: "practice" });

  const writerRunId = draft.writerRunId ?? written.provenanceByScreen[0]?.runId;

  await recordDraftChecks({
    checked,
    fixed: Boolean(attempted),
    lessonId,
    writerRunId: written.fixRunId ?? writerRunId,
  });

  if (checked.blocking.length > 0) {
    const nextGate = attempted
      ? practiceFallback({ attempted, blocking: checked.blocking, gate })
      : gate;

    if (nextGate) {
      return { draft: { ...draft, gate: nextGate }, first: checked, lessonId, status: "needsFix" };
    }

    logWarning(`[lessons] Lesson ${lessonId} held back after its fix pass:`, checked.blocking);

    await holdBackLessonDraft({
      lessonId,
      model: gate.writerModel,
      problems: checked.blocking.map(({ problem, screen }) => ({ problem, screen })),
      workflowRunId,
    });

    return { problems: checked.blocking, status: "heldBack" };
  }

  const screens = toScreensToSave({
    citations: [],
    inputs,
    screens: checked.screens,
    version: written,
  });

  const version = await saveLessonContent({
    language: inputs.language,
    lessonId,
    screens,
    summary: written.lesson.summary,
    workflowRunId,
  });

  return version === null
    ? { status: "notClaimed" }
    : {
        check: {
          cite,
          lesson: written.lesson,
          repairBase: review ? await readLessonRepairBase({ lessonId, version }) : null,
          review: review && !checked.reviewerRunId,
          version,
          writerModel: gate.writerModel,
          writerRunId,
        },
        fixed: attempted !== null,
        status: "published",
        stepCount: screens.length,
      };
}
