import "server-only";
import { isDeepStrictEqual } from "node:util";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type HeldBackDraft } from "../generation/held-back-drafts";
import {
  type CheckedVersion,
  type GateResult,
  fixVersionDraft,
  readLessonSources,
} from "../lessons/_utils/checked-version";
import { pickDraftWriter } from "../lessons/_utils/draft-writer";
import { toWrittenSpec } from "../lessons/_utils/instrument-screens";
import { withLessonSpec } from "../lessons/_utils/lesson-writing-inputs";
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
  reviewedVersion,
  toHeldBackDraft,
} from "./_utils/published-versions";
import { stageFixedVersion } from "./_utils/stage-fixed-version";
import { toReviewedLesson } from "./lesson-code-checks";
import { recordLessonQualityDecision } from "./lesson-quality-decision";
import {
  type LessonReview,
  finishLessonReview,
  prepareLessonReview,
  runLessonQualityGate,
} from "./lesson-quality-gate";
import { repairWrittenLesson } from "./lesson-repairs";
import { wasFlagged } from "./lesson-review-problems";

export type PublishedLessonOutcome =
  | { status: "passed" | "replaced" }
  | { savedAt: number; status: "republished"; version: number }
  | { draft: HeldBackDraft & { repairBase: string }; status: "heldBack" };

/** A step run again after staging its fix answers with that fix instead of writing another. */
async function readStagedFix(lessonId: string): Promise<PublishedLessonOutcome | null> {
  const staged = await readStagedLessonVersion(lessonId);
  return staged && { ...staged, status: "republished" };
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

  if (!loaded || (typeof plan.repairBase === "string" && loaded.repairBase !== plan.repairBase)) {
    return { status: "replaced" };
  }

  const { inputs } = loaded;
  const spec = toWrittenSpec({ lesson: plan.lesson, spec: inputs.spec });
  const gate = { ...loaded.gate, context: withLessonSpec(loaded.gate.context, spec) };

  return {
    state: {
      codeChecked: true,
      context,
      gate,
      inputs,
      live: true,
      repairBase: loaded.repairBase,
      replaces: plan.version,
      version: { lesson: plan.lesson, provenanceByScreen: [] },
      writerRunId: plan.writerRunId,
    },
    status: "drafted",
  };
}

export async function preparePublishedReview({
  state,
  fixed,
}: {
  state: PublishedDraftState;
  fixed: boolean;
}) {
  if ((await readCurrentLessonVersion(state.context.lessonId)) !== state.replaces) {
    return null;
  }

  return prepareLessonReview({
    ...state.gate,
    allowActivityFallback: fixed,
    lesson: state.version.lesson,
  });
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
  const version = await fixVersionDraft({ draft: state.version, first, gate: state.gate });
  const lesson = state.version.lesson;
  const unchanged = isDeepStrictEqual(lesson, version.lesson);

  if (state.live && unchanged) {
    return { status: "passed" };
  }

  const flaggedScreens = first.blocking
    .filter((problem) => problem.source === "review")
    .map((problem) => problem.screen);

  return {
    before: unchanged ? null : toReviewedLesson({ lesson, screens: first.screens }).screens,
    flaggedScreens,
    state: { ...state, version },
    status: "fixed",
  };
}

export async function checkPublishedDraft({
  state,
  review,
}: {
  state: PublishedDraftState;
  review: LessonReview;
}): Promise<
  | Extract<PublishedDraftOutcome, { status: "checked" | "needsFix" }>
  | { status: "passed" | "replaced" }
> {
  if ((await readCurrentLessonVersion(state.context.lessonId)) !== state.replaces) {
    return { status: "replaced" };
  }

  const gated = finishLessonReview(review);

  const checked = state.codeChecked
    ? { ...gated, blocking: gated.blocking.filter((problem) => problem.source === "review") }
    : gated;

  const { lessonId } = state.context;

  const { version, writerRunId } = await reviewedVersion({
    needsFix: checked.blocking.length > 0,
    state,
  });

  await Promise.all([
    !state.live &&
      recordLessonQualityDecision({
        blocking: checked.blocking.filter((problem) => problem.source === "code"),
        lessonId,
        minor: checked.minor,
        phase: "codeCheck",
        writerRunId,
      }),
    recordLessonQualityDecision({
      blocking: checked.blocking.filter((problem) => problem.source === "review"),
      lessonId,
      phase: "firstReview",
      reviewerRunId: checked.reviewerRunId,
      writerRunId,
    }),
  ]);

  if (checked.blocking.length > 0) {
    return { first: checked, state: { ...state, version }, status: "needsFix" };
  }

  return state.live
    ? { status: "passed" }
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
  review,
}: Omit<Extract<PublishedFix, { status: "fixed" }>, "status"> & {
  review: LessonReview | null;
}): Promise<
  Extract<PublishedDraftOutcome, { status: "checked" | "heldBack" }> | { status: "replaced" }
> {
  if (
    (before && !review) ||
    (await readCurrentLessonVersion(state.context.lessonId)) !== state.replaces
  ) {
    return { status: "replaced" };
  }

  const checked = review
    ? finishLessonReview({ ...review, fixed: true })
    : await runLessonQualityGate({
        allowActivityFallback: true,
        context: state.gate.context,
        lesson: state.version.lesson,
      });

  const after = toReviewedLesson({
    lesson: state.version.lesson,
    screens: checked.screens,
  }).screens;

  const blocking = checked.blocking.filter(
    (problem) =>
      problem.source === "code" ||
      problem.screen === null ||
      !before ||
      !wasFlagged({ after, before, flaggedScreens, screen: problem.screen }),
  );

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
    return staged;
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
          language: inputs.language,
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
