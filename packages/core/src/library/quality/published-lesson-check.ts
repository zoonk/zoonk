import "server-only";
import { isDeepStrictEqual } from "node:util";
import { asRetrievalCheck } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type HeldBackDraft } from "../generation/held-back-drafts";
import {
  type CheckedVersion,
  type GateResult,
  checkFixedLesson,
  fixVersionDraft,
  practiceFallback,
  readLessonSources,
} from "../lessons/_utils/checked-version";
import { pickDraftWriter } from "../lessons/_utils/draft-writer";
import { publishStagedLessonVersion } from "../lessons/_utils/save-lesson-content";
import { loadLessonReuse } from "../lessons/lesson-reuse";
import { readCurrentLessonVersion, readStagedLessonVersion } from "../lessons/lesson-versions";
import { type LessonCheckPlan } from "../lessons/write-lesson-content";
import {
  BACKGROUND_TIER,
  type CheckContext,
  type PublishedDraftState,
  type PublishedFix,
  loadCheck,
  loadVersionSteps,
  toHeldBackDraft,
  toProvenance,
} from "./_utils/published-versions";
import { isStagedFrom, stageFixedVersion } from "./_utils/stage-fixed-version";
import { toReviewedLesson } from "./lesson-code-checks";
import {
  recordDraftChecks,
  recordLessonQualityDecision,
  recordPracticeLosses,
  writtenPracticeLosses,
} from "./lesson-quality-decision";
import { runLessonQualityGate } from "./lesson-quality-gate";
import { repairWrittenLesson } from "./lesson-repairs";
import { wasFlagged } from "./lesson-review-problems";

export type PublishedLessonOutcome =
  | { status: "passed" | "replaced" }
  /** `lesson` is what was staged, to cite; absent when another run staged the fix. */
  | { lesson?: WrittenLesson; savedAt: number; status: "republished"; version: number }
  | { draft: HeldBackDraft & { repairBase: string }; status: "heldBack" };

/** A step run again after staging its fix answers with that fix instead of writing another. */
async function readStagedFix(lessonId: string) {
  const staged = await readStagedLessonVersion(lessonId);
  return staged && { ...staged, status: "republished" as const };
}

/** Internal workflow bridge; not an app authorization boundary. */
export async function checkPublishedLesson({
  plan,
  ...context
}: CheckContext & { plan: LessonCheckPlan }): Promise<PublishedDraftOutcome> {
  const staged = await readStagedFix(context.lessonId);

  if (staged) {
    return staged;
  }

  const loaded = await loadCheck({ context, version: plan.version, writerModel: plan.writerModel });

  if (!loaded || loaded.repairBase !== plan.repairBase) {
    return { status: "replaced" };
  }

  const { gate, inputs } = loaded;

  // A published fallback is already a check. An unrelated correction must preserve it.
  const { screens } = gate.context.spec;

  gate.context.spec.screens = screens.map((screen, index) =>
    screen.activityTemplate && plan.lesson.screens[index]?.kind === "check"
      ? asRetrievalCheck(screen)
      : screen,
  );

  const checked = await runLessonQualityGate({ ...gate, lesson: plan.lesson, review: true });

  const first = {
    ...checked,
    blocking: checked.blocking.filter((problem) => problem.source === "review"),
  };

  const previous =
    first.blocking.length > 0
      ? await loadVersionSteps({ lessonId: context.lessonId, version: plan.version })
      : [];

  await recordLessonQualityDecision({
    blocking: first.blocking,
    lessonId: context.lessonId,
    phase: "firstReview",
    reviewerRunId: checked.reviewerRunId,
    writerRunId: plan.writerRunId,
  });

  if (first.blocking.length === 0) {
    return { status: "passed" };
  }

  return {
    first,
    state: {
      context,
      gate,
      inputs,
      live: true,
      repairBase: loaded.repairBase,
      replaces: plan.version,
      version: {
        lesson: plan.lesson,
        provenanceByScreen: previous.map((step) => toProvenance(step)),
      },
    },
    status: "needsFix",
  };
}

export type PublishedDraftOutcome =
  | PublishedLessonOutcome
  | { first: GateResult; status: "needsFix"; state: PublishedDraftState }
  | { status: "drafted"; state: PublishedDraftState }
  | {
      status: "checked";
      state: PublishedDraftState;
      checked: Extract<CheckedVersion, { status: "passed" }>;
    };

export async function fixPublishedDraft({
  first,
  state,
}: {
  first: GateResult;
  state: PublishedDraftState;
}): Promise<PublishedFix> {
  const version = await fixVersionDraft({
    draft: state.version,
    first,
    gate: state.gate,
    lessonId: state.context.lessonId,
  });

  const lesson = state.version.lesson;
  const unchanged = isDeepStrictEqual(lesson, version.lesson);

  if (state.live && unchanged && !state.gate.fallbackScreens) {
    return { status: "passed" };
  }

  const flaggedScreens = first.blocking.map((problem) => problem.screen);

  return {
    before: unchanged ? null : toReviewedLesson({ lesson, screens: first.screens }).screens,
    flaggedScreens,
    state: { ...state, version },
    status: "fixed",
  };
}

export async function checkPublishedDraft({
  state,
}: {
  state: PublishedDraftState;
}): Promise<
  Extract<PublishedDraftOutcome, { status: "checked" | "needsFix" }> | { status: "replaced" }
> {
  if ((await readCurrentLessonVersion(state.context.lessonId)) !== state.replaces) {
    return { status: "replaced" };
  }

  const checked = await runLessonQualityGate({
    ...state.gate,
    lesson: state.version.lesson,
    review: true,
  });

  const writerRunId = state.writerRunId ?? state.version.provenanceByScreen[0]?.runId;
  const { lessonId } = state.context;

  await recordDraftChecks({ checked, lessonId, writerRunId });

  return checked.blocking.length > 0
    ? { first: checked, state, status: "needsFix" }
    : {
        checked: { screens: checked.screens, status: "passed", version: state.version },
        state,
        status: "checked",
      };
}

export async function recheckPublishedDraft({
  before,
  flaggedScreens,
  state,
}: Omit<Extract<PublishedFix, { status: "fixed" }>, "status">): Promise<
  | Extract<PublishedDraftOutcome, { status: "checked" | "heldBack" | "needsFix" }>
  | { status: "replaced" }
> {
  if ((await readCurrentLessonVersion(state.context.lessonId)) !== state.replaces) {
    return { status: "replaced" };
  }

  const checked = await checkFixedLesson({
    fixed: state.version.lesson,
    gate: state.gate,
    review: before === null ? "practice" : true,
  });

  const after = toReviewedLesson({
    lesson: state.version.lesson,
    screens: checked.screens,
  }).screens;

  const blocking = checked.blocking.filter(
    (problem) =>
      problem.source === "code" ||
      problem.screen === null ||
      after[problem.screen]?.kind === "activity" ||
      !before ||
      !wasFlagged({ after, before, flaggedScreens, screen: problem.screen }),
  );

  const fallback = practiceFallback({ attempted: flaggedScreens, blocking, gate: state.gate });

  if (fallback) {
    return {
      first: { ...checked, blocking },
      state: { ...state, gate: fallback },
      status: "needsFix",
    };
  }

  return blocking.length > 0
    ? {
        draft: {
          ...toHeldBackDraft({
            model: state.gate.writerModel,
            problems: blocking,
            workflowRunId: state.context.workflowRunId,
          }),
          repairBase: state.repairBase,
        },
        status: "heldBack",
      }
    : {
        checked: { screens: checked.screens, status: "passed", version: state.version },
        state,
        status: "checked",
      };
}

export async function stagePublishedDraft({
  state,
  checked,
}: Extract<PublishedDraftOutcome, { status: "checked" }>): Promise<PublishedLessonOutcome> {
  const staged = await readStagedFix(state.context.lessonId);

  if (staged) {
    return (await isStagedFrom({ state, version: staged.version }))
      ? { ...staged, lesson: state.version.lesson }
      : staged;
  }

  return state.repairBase ? stageFixedVersion({ checked, state }) : { status: "replaced" };
}

/** Internal workflow bridge; not an app authorization boundary. */
export async function redraftPublishedLesson({
  heldBackDrafts,
  version,
  ...context
}: CheckContext & {
  heldBackDrafts: (HeldBackDraft & { repairBase?: string })[];
  version: number;
}): Promise<PublishedDraftOutcome> {
  const [staged, reuse] = await Promise.all([
    readStagedFix(context.lessonId),
    loadLessonReuse({ forExam: context.forExam, lessonId: context.lessonId }),
  ]);

  if (staged) {
    return staged;
  }

  const writer = pickDraftWriter({ heldBackDrafts, reuse });
  const loaded = await loadCheck({ context, version, writerModel: writer.model });

  const first = heldBackDrafts.find((draft) => draft.repairBase !== undefined);

  if (!loaded || (first && loaded.repairBase !== first.repairBase)) {
    return { status: "replaced" };
  }

  const { gate, inputs, repairBase } = loaded;

  const draft = await writeLessonDraft({
    ...gate.context,
    analytics: gate.analytics,
    heldBackProblems: writer.heldBackProblems,
    model: writer.model,
    serviceTier: BACKGROUND_TIER,
  });

  await recordPracticeLosses({
    lessonId: context.lessonId,
    losses: writtenPracticeLosses({ lesson: draft.data, spec: inputs.spec, stage: "write" }),
    runId: draft.provenance.runId,
  });

  return {
    state: {
      context,
      gate: { ...gate, writerModel: draft.provenance.model },
      inputs,
      live: false,
      repairBase,
      replaces: version,
      version: {
        lesson: repairWrittenLesson({
          country: gate.context.country,
          language: gate.context.language,
          lesson: draft.data,
          spec: inputs.spec,
        }),
        provenanceByScreen: draft.data.screens.map(() => ({
          ...draft.provenance,
          sources: readLessonSources(inputs),
        })),
      },
      writerRunId: draft.provenance.runId,
    },
    status: "drafted",
  };
}

/** Internal workflow bridge: makes a staged fix the version learners get. */
export async function publishFixedVersion({
  lessonId,
  version,
}: {
  lessonId: string;
  version: number;
}): Promise<boolean> {
  return (await publishStagedLessonVersion({ lessonId, version })) !== null;
}
