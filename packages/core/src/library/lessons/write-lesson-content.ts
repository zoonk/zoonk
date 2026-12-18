import "server-only";
import { type CallReuse, type ServedSpeed, type ServiceTier } from "@zoonk/ai/provider-options";
import { getInstrumentScreens } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { logWarning } from "@zoonk/utils/logger";
import { holdBackLessonDraft } from "../generation/hold-back-lesson";
import { recordLessonQualityDecision } from "../quality/lesson-quality-decision";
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
  readLessonSources,
  toScreensToSave,
} from "./_utils/checked-version";
import { pickDraftWriter } from "./_utils/draft-writer";
import { readLessonRepairBase } from "./_utils/lesson-repair-base";
import {
  type LessonWritingInputs,
  loadLessonWritingInputs,
  toReadingContext,
} from "./_utils/lesson-writing-inputs";
import { saveLessonContent } from "./_utils/save-lesson-content";

export type LessonCheckPlan = {
  cite: boolean;
  /** The plan has screens a template runs, written once the reading lesson is out. */
  instruments: boolean;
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
  previous: { first: GateResult; lesson: WrittenLesson } | null;
  remainingFixes: number;
  review: boolean;
  version: WrittenVersion;
  writerRunId?: string;
};

export type LessonDraftToFix = { draft: LessonDraftState; first: GateResult; status: "needsFix" };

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
  const context = toReadingContext(inputs);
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

  const writerModel = draft.provenance.model;
  const sources = readLessonSources(inputs);
  const cite = getLessonDocuments(inputs).length > 0;
  const reusable = inputs.ownerId === null;

  const review = reusable;

  return {
    draft: {
      cite,
      gate: { analytics: taskAnalytics, context, serviceTier, sources, writerModel },
      inputs,
      previous: null,
      remainingFixes: 1,
      review,
      version: {
        lesson: repairWrittenLesson({
          language: inputs.language,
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

/** Internal workflow bridge; one fix call, with the previous draft carried by its step result. */
export async function fixLessonContent({
  draft,
  first,
}: LessonDraftToFix): Promise<LessonDraftState> {
  const version = await fixVersionDraft({ draft: draft.version, first, gate: draft.gate });

  return {
    ...draft,
    previous: { first, lesson: draft.version.lesson },
    remainingFixes: draft.remainingFixes - 1,
    version,
  };
}

/** Internal workflow bridge; checks and persistence are separate from the paid model calls. */
export async function checkLessonContent({
  draft,
  lessonId,
  workflowRunId,
}: {
  draft: LessonDraftState;
  lessonId: string;
  workflowRunId: string;
}): Promise<LessonContentOutcome | LessonDraftToFix> {
  const { cite, gate, inputs, previous, review, version: written } = draft;

  const checked = previous
    ? await checkFixedLesson({ fixed: written.lesson, gate, review: false })
    : await runLessonQualityGate({ ...gate, lesson: written.lesson, review: false });

  const writerRunId = draft.writerRunId ?? written.provenanceByScreen[0]?.runId;

  if (!previous) {
    await recordLessonQualityDecision({
      blocking: checked.blocking,
      lessonId,
      minor: checked.minor,
      phase: "codeCheck",
      writerRunId,
    });
  }

  if (checked.blocking.length > 0) {
    if (draft.remainingFixes > 0) {
      return { draft, first: checked, status: "needsFix" };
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
          instruments: getInstrumentScreens(inputs.spec).length > 0,
          lesson: written.lesson,
          repairBase: review ? await readLessonRepairBase({ lessonId, version }) : null,
          review,
          version,
          writerModel: gate.writerModel,
          writerRunId,
        },
        fixed: previous !== null,
        status: "published",
        stepCount: screens.length,
      };
}
