import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type CallReuse, type ServedSpeed, type ServiceTier } from "@zoonk/ai/provider-options";
import { type PartVerdict } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { type LessonSpec, isPlannedActivity } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { logWarning } from "@zoonk/utils/logger";
import { holdBackLessonDraft } from "../generation/hold-back-lesson";
import {
  recordDraftChecks,
  recordPracticeLosses,
  writtenPracticeLosses,
} from "../quality/lesson-quality-decision";
import { type LessonGateProblem } from "../quality/lesson-quality-gate";
import { repairWrittenLesson } from "../quality/lesson-repairs";
import { checkPracticeDraft } from "./_utils/check-practice-draft";
import {
  type GateResult,
  type LessonAnalytics,
  type LessonGate,
  type WrittenVersion,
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
  toWritingContext,
} from "./_utils/lesson-writing-inputs";
import { playedSpec, withPracticeQuestion } from "./_utils/practice-question";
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
  fixes?: number;
  gate: LessonGate;
  inputs: LessonWritingInputs;
  unchanged: LessonGateProblem[] | null;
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
  const context = toWritingContext({ ...inputs, spec: withPracticeQuestion(inputs.spec) });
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
    losses: writtenPracticeLosses({ lesson: draft.data, spec: context.spec, stage: "write" }),
    runId: draft.provenance.runId,
  });

  const writerModel = draft.provenance.model;
  const sources = readLessonSources(inputs);
  const cite = getLessonDocuments(inputs).length > 0;
  const review = inputs.ownerId === null;

  return {
    draft: {
      cite,
      gate: { analytics: taskAnalytics, context, serviceTier, sources, writerModel },
      inputs,
      review,
      unchanged: null,
      version: {
        lesson: repairWrittenLesson({
          country: context.country,
          language: context.language,
          lesson: draft.data,
          spec: context.spec,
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

  const unchanged = first.blocking.filter(({ source, screen }) => {
    if (source !== "review" || screen === null) {
      return false;
    }

    const plan = draft.gate.context.spec.screens[screen];

    return (
      plan &&
      isPlannedActivity(plan) &&
      isDeepStrictEqual(draft.version.lesson.screens[screen], version.lesson.screens[screen])
    );
  });

  // The next review of a school's lesson confirms this fix instead of starting over.
  const gate = draft.gate.context.stage ? { ...draft.gate, earlier: first.blocking } : draft.gate;

  return { ...draft, fixes: (draft.fixes ?? 0) + 1, gate, unchanged, version };
}

/**
 * A school's lesson is reviewed before anyone sees it, for more than its facts, so a second fix is
 * cheaper and better than throwing away a draft with one sentence left to settle.
 */
const SCHOOL_LESSON_FIXES = 2;

/** A school's published lesson keeps the review that says which parts of the curriculum it teaches. */
function withVerdicts({
  spec,
  verdicts,
}: {
  spec: LessonSpec;
  verdicts?: PartVerdict[];
}): LessonSpec {
  return spec.curriculum && verdicts
    ? { ...spec, curriculum: { ...spec.curriculum, verdicts } }
    : spec;
}

/** Internal workflow bridge; one review call for a playable practice, including a repaired draft. */
export async function checkLessonContent({
  draft,
  lessonId,
  planGoalId,
  workflowRunId,
}: {
  draft: LessonDraftState;
  lessonId: string;
  planGoalId?: string;
  workflowRunId: string;
}): Promise<LessonContentOutcome | LessonDraftToFix> {
  const { cite, gate, inputs, unchanged, review } = draft;
  const result = await checkPracticeDraft(draft);
  const { checked, version: written, reviewed, lost } = result;
  const writerRunId = draft.writerRunId ?? written.provenanceByScreen[0]?.runId;

  await recordDraftChecks({
    checked: reviewed,
    fixed: Boolean(unchanged),
    lessonId,
    writerRunId: written.fixRunId ?? writerRunId,
  });

  if (lost.length > 0 && written.fixRunId) {
    await recordPracticeLosses({
      lessonId,
      losses: writtenPracticeLosses({
        blocking: result.blocking,
        fallbackScreens: lost,
        lesson: draft.version.lesson,
        spec: gate.context.spec,
        stage: "repair",
      }),
      runId: written.fixRunId,
    });
  }

  if (checked.blocking.length > 0) {
    if (!unchanged || (inputs.stage && (draft.fixes ?? 0) < SCHOOL_LESSON_FIXES)) {
      return { draft, first: checked, lessonId, status: "needsFix" };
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

  const spec = withVerdicts({
    spec: playedSpec({ converted: checked.screens, spec: result.spec, version: written }),
    verdicts: result.reviewed.verdicts ?? checked.verdicts,
  });

  const screens = toScreensToSave({
    citations: [],
    inputs: { ...inputs, spec },
    screens: checked.screens,
    version: written,
  });

  const version = await saveLessonContent({
    directGoalId: gate.analytics?.goalId,
    language: inputs.language,
    lessonId,
    planGoalId,
    screens,
    spec: isDeepStrictEqual(spec, inputs.spec) ? undefined : spec,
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
        fixed: unchanged !== null,
        status: "published",
        stepCount: screens.length,
      };
}
