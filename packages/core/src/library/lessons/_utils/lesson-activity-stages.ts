import "server-only";
import { planLessonActivities } from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";
import { type StepKind, db } from "@zoonk/db";
import { describeActivityTemplates, listPlannerTemplates } from "../../activities/writer-templates";
import { recordPracticeLosses } from "../../quality/lesson-quality-decision";
import {
  type FinishedLessonActivitiesDraft,
  type LessonActivitiesDraft,
  type LessonActivitiesDraftState,
  type LessonDraftKind,
} from "../add-lesson-activities";
import { CURRENT_STEPS } from "../lesson-versions";
import { toFixScreens } from "./lesson-activity-screens";
import { loadPublishedLessonInputs, toWritingContext } from "./lesson-writing-inputs";
import { keepChanges, reviewActivities } from "./review-activities";
import {
  ACTIVITY_SERVICE_TIER,
  checkWrittenActivities,
  writeActivities,
} from "./written-activities";

type Analytics = Parameters<typeof planLessonActivities>[0]["analytics"];
type Plan = Extract<LessonActivitiesDraftState, { stage: "write" }>["plan"];

export async function findLesson(lessonId: string) {
  return db.query.lessons.findFirst({
    columns: {
      contentStatus: true,
      ownerId: true,
      summary: true,
      targetLanguage: true,
      visibility: true,
    },
    where: { id: lessonId },
    with: {
      steps: {
        columns: {
          content: true,
          id: true,
          kind: true,
          marks: true,
          model: true,
          skillId: true,
          version: true,
        },
        orderBy: { position: "asc" },
        where: CURRENT_STEPS,
      },
    },
  });
}

const QUESTION_KINDS: ReadonlySet<StepKind> = new Set(["check", "typedAnswer"]);

export type StoredLesson = NonNullable<Awaited<ReturnType<typeof findLesson>>>;
type StoredStep = StoredLesson["steps"][number];

function describeReason(added: readonly { template: string }[]): string {
  const templates = [...new Set(added.map(({ template }) => template))].join(" and ");

  return `Lets the learner do the lesson's skill in ${templates}, as lessons written since activities became common do, keeping every other screen.`;
}

export function done({
  costUsd,
  key,
  kind,
  lessonId,
  outcome,
}: {
  costUsd: number;
  key: string | null;
  kind?: LessonDraftKind;
  lessonId: string;
  outcome: LessonActivitiesDraft;
}): FinishedLessonActivitiesDraft {
  return { costUsd, key, ...(kind && { kind }), lessonId, outcome, stage: "done" };
}

export function skipped(lessonId: string, reason: string): LessonActivitiesDraft {
  return { lessonId, reason, status: "skipped" };
}

async function readLessonInputs(lessonId: string) {
  const [lesson, inputs] = await Promise.all([
    findLesson(lessonId),
    loadPublishedLessonInputs(lessonId),
  ]);

  if (!lesson || !inputs) {
    throw new Error(`Lesson ${lessonId} can no longer be drafted.`);
  }

  return { inputs, lesson };
}

function planContext({
  inputs,
  plan,
}: {
  inputs: NonNullable<Awaited<ReturnType<typeof loadPublishedLessonInputs>>>;
  plan: Plan;
}) {
  return toWritingContext({
    ...inputs,
    activityTemplates: describeActivityTemplates(
      plan.spec.screens.flatMap((screen) => screen.activityTemplate ?? []),
    ),
    spec: plan.spec,
  });
}

function toScreens(steps: readonly StoredStep[]) {
  return steps.map((step) => ({ content: step.content, kind: step.kind }));
}

function addCost(costUsd: number, cost: number | undefined) {
  return costUsd + (cost ?? 0);
}

export async function reviewPublishedStage(
  state: Extract<LessonActivitiesDraftState, { stage: "reviewPublished" }>,
  analytics?: Analytics,
): Promise<FinishedLessonActivitiesDraft> {
  const { inputs, lesson } = await readLessonInputs(state.lessonId);

  const { costUsd, findings } = await reviewActivities({
    analytics,
    context: toWritingContext(inputs),
    steps: lesson.steps,
    summary: lesson.summary,
    valid: new Map(),
    writerModel: lesson.steps[0]?.model ?? "",
  });

  return done({
    ...state,
    costUsd: addCost(state.costUsd, costUsd),
    outcome: { ...skipped(state.lessonId, state.skipReason), findings },
  });
}

/**
 * The planner picks which of the lesson's practice screens become the activity built for its skill.
 * A staff fix may have reordered the live screens since the plan was written: only a live question
 * is replaced, never the explanation that took its place.
 */
export async function planStage(
  state: Extract<LessonActivitiesDraftState, { stage: "plan" }>,
  analytics?: Analytics,
): Promise<LessonActivitiesDraftState> {
  const { inputs, lesson } = await readLessonInputs(state.lessonId);

  const planned = await planLessonActivities({
    activityTemplates: listPlannerTemplates(),
    analytics,
    chapterTitle: inputs.chapterTitle,
    courseTitle: inputs.courseTitle,
    exams: inputs.exams,
    language: inputs.language,
    level: inputs.level,
    screens: toScreens(lesson.steps),
    serviceTier: ACTIVITY_SERVICE_TIER,
    spec: inputs.spec,
  });

  const costUsd = addCost(state.costUsd, planned.provenance.costUsd);

  const { changes: proposed, spec } = planned.data;

  const changes = proposed.filter(({ index }) =>
    QUESTION_KINDS.has(lesson.steps[index]?.kind ?? "summary"),
  );

  if (changes.length === 0) {
    await recordPracticeLosses({
      lessonId: state.lessonId,
      losses: (spec.practiceLosses ?? []).map((loss) => ({ ...loss, stage: "retrofit" })),
      runId: planned.provenance.runId,
    });

    return done({
      ...state,
      costUsd,
      outcome: skipped(
        state.lessonId,
        "No practice screen fits an activity: its skills aren't done in one.",
      ),
    });
  }

  return {
    ...state,
    costUsd,
    firstTry: null,
    plan: { changes, runId: planned.provenance.runId, spec },
    stage: "write",
  };
}

/** Writes the planned activities, or once more those whose content or programs failed. */
export async function writeStage(
  state: Extract<LessonActivitiesDraftState, { stage: "write" }>,
  analytics?: Analytics,
): Promise<LessonActivitiesDraftState> {
  const { inputs, lesson } = await readLessonInputs(state.lessonId);
  const earlier = state.firstTry?.filter(({ problems }) => problems.length > 0);

  const indexes =
    earlier?.map(({ index }) => index) ?? state.plan.changes.map(({ index }) => index);

  const { costUsd, model, written } = await writeActivities({
    analytics,
    context: planContext({ inputs, plan: state.plan }),
    earlier,
    indexes,
    screens: toScreens(lesson.steps),
  });

  return {
    ...state,
    costUsd: addCost(state.costUsd, costUsd),
    indexes,
    model,
    stage: "check",
    written,
  };
}

/** Runs each written activity through core's validator and its programs. No model call. */
export async function checkStage(
  state: Extract<LessonActivitiesDraftState, { stage: "check" }>,
): Promise<LessonActivitiesDraftState> {
  const { inputs } = await readLessonInputs(state.lessonId);

  const checked = await checkWrittenActivities({
    indexes: state.indexes,
    language: inputs.language,
    tables: inputs.data,
    written: state.written,
  });

  const activities = checked.map((activity) => ({ ...activity, model: state.model }));
  const { firstTry, written: _written, indexes: _indexes, model: _model, ...rest } = state;

  if (!firstTry) {
    return activities.some(({ problems }) => problems.length > 0)
      ? { ...rest, firstTry: activities, stage: "write" }
      : { ...rest, activities, stage: "review" };
  }

  return {
    ...rest,
    activities: firstTry.map(
      (activity) => activities.find(({ index }) => index === activity.index) ?? activity,
    ),
    stage: "review",
  };
}

/** The lesson check reads the lesson with its new activities, and leaves out the ones it flags. */
export async function reviewStage(
  state: Extract<LessonActivitiesDraftState, { stage: "review" }>,
  analytics?: Analytics,
): Promise<LessonActivitiesDraftState> {
  const { inputs, lesson } = await readLessonInputs(state.lessonId);
  const { activities, lessonId } = state;

  const valid = new Map(
    activities.flatMap(({ converted, index, problems }) =>
      problems.length === 0 && converted.ok ? [[index, converted.content] as const] : [],
    ),
  );

  const codeDropped = activities.flatMap(({ index, problems }) =>
    problems.length > 0 ? [`Screen ${index + 1} was left out: ${problems.join("; ")}`] : [],
  );

  function recordDropped(kept: ReadonlyMap<number, object>, dropped: string[] = []) {
    const losses = state.plan.changes
      .filter(({ index }) => !kept.has(index))
      .map(({ activityTemplate, index }) => ({
        action: state.plan.spec.screens[index]?.brief,
        limitation: (valid.has(index) ? dropped : codeDropped).join(" "),
        reason: valid.has(index) ? "review" : "invalidContent",
        screen: index,
        skill: inputs.spec.canDo,
        stage: "retrofit" as const,
        template: activityTemplate,
      }));

    return recordPracticeLosses({ lessonId, losses, runId: state.plan.runId });
  }

  if (valid.size === 0) {
    await recordDropped(valid);
    return done({ ...state, outcome: skipped(lessonId, codeDropped.join(" ")) });
  }

  const reviewed = await reviewActivities({
    analytics,
    context: {
      ...planContext({ inputs, plan: state.plan }),
      spec: keepChanges({
        kept: new Set(valid.keys()),
        original: inputs.spec,
        revised: state.plan.spec,
      }),
    },
    steps: lesson.steps,
    summary: lesson.summary,
    valid,
    writerModel: activities.find(({ index }) => valid.has(index))?.model ?? "",
  });

  await recordDropped(reviewed.kept, reviewed.dropped);

  const costUsd = addCost(state.costUsd, reviewed.costUsd);
  const dropped = [...codeDropped, ...reviewed.dropped];

  if (reviewed.kept.size === 0) {
    return done({
      ...state,
      costUsd,
      outcome: { ...skipped(lessonId, dropped.join(" ")), findings: reviewed.findings },
    });
  }

  const added = state.plan.changes
    .filter(({ index }) => reviewed.kept.has(index))
    .map(({ activityTemplate, index }) => ({ screen: index + 1, template: activityTemplate }));

  return done({
    ...state,
    costUsd,
    outcome: {
      added,
      dropped,
      findings: reviewed.findings,
      lessonId,
      reason: describeReason(added),
      setPlan: keepChanges({
        kept: new Set(reviewed.kept.keys()),
        original: inputs.spec,
        revised: state.plan.spec,
      }),
      setScreens: {
        screens: toFixScreens({ kept: reviewed.kept, steps: lesson.steps }),
        version: lesson.steps[0]?.version ?? 1,
      },
      status: "drafted",
    },
  });
}
