import "server-only";
import { prisma } from "@zoonk/db";
import { MAX_PICKABLE_DAILY_MINUTES } from "../daily-minutes";
import { type DeepenTopicOperation } from "../plan-contract";
import { getSkillArea } from "../planner/graph-areas";
import { getItemKey } from "../planner/plan-items";
import { applyPlanOperations } from "../planner/plan-operations";
import { type PlanState } from "../planner/plan-state";
import { DEFAULT_LESSON_MINUTES } from "../planner/plan-units";
import { computeChange } from "./compute-change";
import { type DeepeningDonor, listDeepeningDonors } from "./deepen-donors";
import { loadDeepenAnchor, loadDeepenAnchors } from "./deepen-library";
import { type DeepenRequest, getItemsForPreview, verifyDeepening } from "./deepen-trade";
import { type PlanContext, getStateTargetDate } from "./plan-context";
import { type ComputedChange, computePlan } from "./replan";
import { getChangePlanning } from "./steered-areas";

function withDonors({
  donors,
  operation,
  state,
}: {
  donors: readonly DeepeningDonor[];
  operation: DeepenTopicOperation;
  state: PlanState;
}): PlanState {
  const donorLessonIds = donors.map((donor) => donor.lessonId);

  return {
    ...state,
    settings: {
      ...state.settings,
      deepenings: state.settings.deepenings?.map((entry) =>
        entry.id === operation.requestId ? { ...entry, donorLessonIds } : entry,
      ),
    },
  };
}

async function tryDeepening({
  donors,
  minutes,
  operation,
  request,
}: {
  donors: readonly DeepeningDonor[];
  minutes?: number;
  operation: DeepenTopicOperation;
  request: DeepenRequest;
}) {
  const { baseline, context, opened } = request;

  const operations =
    minutes === undefined
      ? [operation]
      : [operation, { kind: "setDailyMinutes", minutes } as const];

  const result = applyPlanOperations({
    goalKind: context.goal.kind,
    operations,
    state: context.state,
    today: context.today,
  });

  if ("error" in result) {
    return null;
  }

  const state = withDonors({ donors, operation, state: result.state });

  const change = await computeChange({
    baseline,
    context,
    deepeningKeep: new Set(
      context.items.filter((item) => item.status !== "skipped").map((item) => getItemKey(item)),
    ),
    openedKeys: [...opened],
    operations,
    state,
  });

  const trade = verifyDeepening({ computed: change.computed, donors, operation, request });

  if (!trade || (minutes !== undefined && trade.paid.length > 0)) {
    return null;
  }

  if (trade.paid.length > donors.length) {
    return tryDeepening({ donors: trade.paid, operation, request });
  }

  return {
    ...change,
    deepen: trade.card,
    operation: { ...operation, donorLessonIds: trade.paid.map(({ lessonId }) => lessonId) },
    unchanged: false,
  };
}

function requestedMinutes({
  operation,
  request,
}: {
  operation: DeepenTopicOperation;
  request: DeepenRequest;
}) {
  const lessons = operation.lessonIds.reduce(
    (sum, id) => sum + (request.incomingMinutes.get(id) ?? DEFAULT_LESSON_MINUTES),
    0,
  );

  return Math.ceil(
    lessons * request.baseline.pace.factor +
      DEFAULT_LESSON_MINUTES * operation.write +
      (operation.redo?.minutes ?? 0),
  );
}

function sizes(operation: DeepenTopicOperation): DeepenTopicOperation[] {
  const ready = operation.lessonIds.flatMap((_, index) => ({
    ...operation,
    lessonIds: operation.lessonIds.slice(0, operation.lessonIds.length - index),
  }));

  return [
    ...ready,
    ...(operation.write > 0 ? [operation] : []),
    ...(operation.redo ? [{ ...operation, lessonIds: [], write: 0 }] : []),
  ];
}

async function findFunding({
  operation,
  request,
}: {
  operation: DeepenTopicOperation;
  request: DeepenRequest;
}) {
  const byLesson = new Map(
    request.baseline.built.items.flatMap((item) =>
      item.lessonId ? [[item.lessonId, item.minutes] as const] : [],
    ),
  );

  const upperBound = requestedMinutes({ operation, request });

  let cutMinutes = 0;

  for (const [count, donor] of [undefined, ...request.donors].entries()) {
    if (donor) {
      cutMinutes += byLesson.get(donor.lessonId) ?? DEFAULT_LESSON_MINUTES;
    }

    // oxlint-disable-next-line no-await-in-loop -- Check the least costly donor prefix first.
    const result = await tryDeepening({
      donors: request.donors.slice(0, count),
      operation,
      request,
    });

    if (result || cutMinutes > upperBound * 2) {
      return result;
    }
  }

  return null;
}

async function findMinimumMinutes({
  operation,
  request,
}: {
  operation: DeepenTopicOperation;
  request: DeepenRequest;
}) {
  const daily = request.context.state.goal.dailyMinutes;

  const max = Math.min(
    MAX_PICKABLE_DAILY_MINUTES,
    daily + requestedMinutes({ operation, request }),
  );

  for (let minutes = daily + 1; minutes <= max; minutes += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Day shapes are discrete, so test each smaller schedule before a larger one.
    if (await tryDeepening({ donors: [], minutes, operation, request })) {
      return minutes;
    }
  }
}

export async function computeDeepening({
  allowShrink = true,
  context,
  operation,
}: {
  allowShrink?: boolean;
  context: PlanContext;
  operation: DeepenTopicOperation;
}): Promise<ComputedChange> {
  const { graph } = context.state;
  const skill = graph.skills.find((entry) => entry.skillId === operation.skillId);

  const [anchor, ready, session] = await Promise.all([
    loadDeepenAnchor({ lessonId: operation.anchorLessonId, userId: context.goal.userId }),
    loadDeepenAnchors({ lessonIds: operation.lessonIds, userId: context.goal.userId }),
    prisma.studySession.findFirst({
      select: { id: true },
      where: { blocks: { some: {} }, goalId: context.goal.id, localDate: context.today },
    }),
  ]);

  const opened = new Set(
    session
      ? context.items.flatMap((item) =>
          item.scheduledFor?.getTime() === context.today.getTime() ? [getItemKey(item)] : [],
        )
      : [],
  );

  const planning = getChangePlanning([operation]);
  const baseline = await computePlan({ ...planning, context, openedKeys: [...opened] });

  const unchanged = {
    baseline,
    bringsBackSetAside: false,
    computed: baseline,
    contradicts: false,
    effect: baseline.effect,
    unchanged: true,
  };

  if (!anchor || !skill || !anchor.skills.some(({ skill: entry }) => entry.id === skill.skillId)) {
    return unchanged;
  }

  const area = getSkillArea({ graph, skill });

  const items = getItemsForPreview({
    context,
    plan: baseline,
    target: getStateTargetDate(context.state),
  });

  const donors = await listDeepeningDonors({
    area,
    context,
    items,
    opened,
    operation,
    ranks: baseline.courseRanks,
  });

  const incomingMinutes = new Map(ready.map((lesson) => [lesson.id, lesson.estimatedMinutes]));
  const request = { area, baseline, context, donors, incomingMinutes, opened, title: anchor.title };

  const available = {
    ...operation,
    lessonIds: operation.lessonIds.filter((id) => incomingMinutes.has(id)),
    redo: context.items.some((item) => item.lessonId === anchor.id && item.status === "todo")
      ? null
      : operation.redo,
  };

  const attempts = allowShrink ? sizes(available) : [available];

  for (const attempt of attempts) {
    // oxlint-disable-next-line no-await-in-loop -- Stop at the largest offer the plan can honor.
    const funded = await findFunding({ operation: attempt, request });

    if (funded) {
      return funded;
    }
  }

  const suggestedMinutes = await findMinimumMinutes({ operation: available, request });
  return { ...unchanged, suggestedMinutes };
}
