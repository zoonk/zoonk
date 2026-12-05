import "server-only";
import { isDeepStrictEqual } from "node:util";
import { findActiveSubscription } from "../../auth/subscription";
import { type PlanOperation } from "../plan-contract";
import { hasFocusGain, hasReduceEffect } from "../planner/focus-gain";
import { getNextMockMove } from "../planner/next-mock-move";
import { getPhaseDatesEffect } from "../planner/phase-dates-move";
import { getWeeklyEventWeekday, toIsoDate } from "../planner/plan-calendar";
import {
  type PlanEffect,
  type WeeklyEventMove,
  getAddedSkillsStart,
  startsBeforeBasics,
} from "../planner/plan-effect";
import { type PlanState } from "../planner/plan-state";
import { isShortExam } from "../planner/short-exam-plan";
import { computeFocusedPlan, getFocusStarts } from "./focus-change";
import { planPhaseDatesMove } from "./moved-phase-dates";
import { type PlanContext, getStateTargetDate } from "./plan-context";
import { readSavedFinish } from "./plan-summary";
import { getGoalUpdate, hasSameItems } from "./plan-unchanged";
import { type ComputedChange, type ComputedPlan, computePlan } from "./replan";
import { getChangeFinish, getSeenEffect } from "./seen-effect";
import { pickSetAsidePlans, plansSetAsideBothWays } from "./set-aside-plans";
import {
  contradictsSteering,
  getAskedFocus,
  getChangeFocus,
  getChangePlanning,
  getReducedAreas,
  getSteeredEnds,
  getUnnamedAreaLessons,
} from "./steered-areas";

const ARRANGING_OPERATIONS: ReadonlySet<PlanOperation["kind"]> = new Set([
  "addLightWeek",
  "focusAreas",
  "moveWeeklyEvent",
  "reduceAreas",
  "restoreAreas",
  "setAreaStart",
  "setBaseChoices",
  "skipAreas",
]);

function hasNoEffect({
  baseline,
  computed,
  context,
  operations,
  requested,
  reviewsAhead,
}: {
  baseline: ComputedPlan;
  computed: ComputedPlan;
  context: PlanContext;
  operations: readonly PlanOperation[];
  requested: PlanState;
  reviewsAhead: boolean;
}): boolean {
  const onlyArranges =
    isDeepStrictEqual(requested.settings, context.state.settings) ||
    operations.every((operation) => ARRANGING_OPERATIONS.has(operation.kind));

  const keepsGoal =
    getGoalUpdate({ context, state: computed.state }) === null &&
    isDeepStrictEqual(requested.graph, context.state.graph);

  const focus = getAskedFocus({ baseline, computed, operations });
  const reduced = getReducedAreas({ computed, operations });

  const steers = operations.every(
    (operation) => operation.kind === "focusAreas" || operation.kind === "reduceAreas",
  );

  if (keepsGoal && steers) {
    const items = { after: computed.built.items, before: baseline.built.items };

    const refocuses =
      focus.areas.length > 0 &&
      reviewsAhead &&
      !isDeepStrictEqual(requested.settings, context.state.settings);

    return (
      !refocuses &&
      !(focus.areas.length > 0 && hasFocusGain({ ...focus, ...items })) &&
      !(reduced.areas.length > 0 && hasReduceEffect({ ...reduced, ...items }))
    );
  }

  return (
    onlyArranges &&
    keepsGoal &&
    hasSameItems({ after: computed.built.items, before: baseline.built.items })
  );
}

function getEventWeekday(plan: ComputedPlan): number {
  return getWeeklyEventWeekday({
    dailyMinutes: plan.state.goal.dailyMinutes,
    weekdayMinutes: plan.state.settings.weekdayMinutes,
  });
}

function getWeeklyEventMove({
  baseline,
  computed,
}: {
  baseline: ComputedPlan;
  computed: ComputedPlan;
}): WeeklyEventMove | null {
  const ahead = computed.built.items.filter((item) => item.status === "todo");
  const hasMocks = ahead.some((item) => item.kind === "mock");
  const hasChallenges = ahead.some((item) => item.kind === "checkpoint");
  const [before, after] = [getEventWeekday(baseline), getEventWeekday(computed)];

  if (before === after || (!hasMocks && !hasChallenges)) {
    return null;
  }

  return { after, before, kind: hasMocks ? "mock" : "challenge" };
}

function getChangeEffect({
  baseline,
  computed,
  context,
  operations,
  reviewDate,
}: {
  baseline: ComputedPlan;
  computed: ComputedPlan;
  context: PlanContext;
  operations: readonly PlanOperation[];
  reviewDate: string | null;
}): PlanEffect {
  const { items: shown, today } = context;

  const seen = getSeenEffect({
    computed,
    fallback: baseline,
    savedGraph: context.state.graph,
    shown,
  });

  const focus = getChangeFocus({ computed, operations });
  const areaEnds = getSteeredEnds({ baseline, computed, focus, operations, shown });
  const areaLessons = getUnnamedAreaLessons({ baseline, computed, operations, shown });
  const weeklyEvents = getWeeklyEventMove({ baseline, computed });

  const nextMock = weeklyEvents
    ? null
    : getNextMockMove({ after: computed.built.items, before: shown, today });

  const addedSkillIds = new Set(
    operations.flatMap((operation) =>
      operation.kind === "addSkills" ? operation.skills.map((skill) => skill.skillId) : [],
    ),
  );

  const addedTopicsStart = getAddedSkillsStart({
    items: computed.built.items,
    skillIds: addedSkillIds,
  });

  const beforeBasics = startsBeforeBasics({ items: computed.built.items, skillIds: addedSkillIds });
  const after = getChangeFinish({ plan: computed, today });
  const before = readSavedFinish(context) ?? getChangeFinish({ plan: baseline, today });

  return {
    ...seen,
    ...(addedTopicsStart && { addedTopicsStart }),
    ...(beforeBasics && { addedTopicsBeforeBasics: true }),
    ...(focus.areas.length > 0 && { areaStarts: getFocusStarts({ computed, focus, shown }) }),
    ...(areaEnds.length > 0 && { areaEnds }),
    ...(areaLessons.length > 0 && { areaLessons }),
    ...(focus.areas.length > 0 &&
      reviewDate && { reviewFirst: { areas: focus.areas, date: reviewDate } }),
    ...(weeklyEvents && { weeklyEvents }),
    ...(nextMock && { nextMock }),
    endDateAfter: after?.date ?? null,
    endDateBefore: before?.date ?? null,
    ...(after?.precision && { endPrecisionAfter: after.precision }),
    ...(before?.precision && { endPrecisionBefore: before.precision }),
  };
}

async function findReviewAhead({
  computed,
  context,
}: {
  computed: ComputedPlan;
  context: PlanContext;
}): Promise<string | null> {
  const targetDate = getStateTargetDate(computed.state);

  if (!targetDate || !isShortExam({ planStart: context.today, targetDate })) {
    return null;
  }

  const ahead = computed.built.items.filter(
    (item) =>
      (item.kind === "review" || item.kind === "mock") &&
      item.status === "todo" &&
      item.scheduledFor !== null &&
      item.scheduledFor.getTime() >= context.today.getTime(),
  );

  const mocksAreReviews =
    ahead.some((item) => item.kind === "mock") &&
    !(await findActiveSubscription(context.goal.userId));

  const days = ahead.flatMap((item) =>
    item.scheduledFor && (item.kind === "review" || mocksAreReviews)
      ? [item.scheduledFor.getTime()]
      : [],
  );

  return days.length > 0 ? toIsoDate(new Date(Math.min(...days))) : null;
}

async function planWithAndWithout({
  context,
  deepeningKeep,
  baseline: suppliedBaseline,
  operations,
  openedKeys,
  state,
}: Parameters<typeof computeChange>[0]): Promise<{
  baseline: ComputedPlan;
  bringsBackSetAside: boolean;
  computed: ComputedPlan;
}> {
  if (operations.some((operation) => operation.kind === "fitPhaseDates")) {
    const baseline = suppliedBaseline ?? (await computePlan({ context, mode: "automatic" }));

    const computed = await planPhaseDatesMove({
      bringBackExtras: true,
      context,
      kept: baseline.built,
      mode: "automatic",
      pace: "saved",
      state,
    });

    return { baseline, bringsBackSetAside: false, computed };
  }

  if (operations.some((operation) => operation.kind === "fitLessons")) {
    const planning = getChangePlanning(operations);

    const [baseline, computed] = await Promise.all([
      suppliedBaseline ?? computePlan({ context, mode: "automatic" }),
      computePlan({ ...planning, context, state }),
    ]);

    return { baseline, bringsBackSetAside: planning.bringBackSetAside, computed };
  }

  const request = { ...getChangePlanning(operations), context, deepeningKeep, openedKeys };

  const plan = async (planning: typeof request) => {
    const [baseline, computed] = await Promise.all([
      suppliedBaseline ?? computePlan(planning),
      computeFocusedPlan({ operations, request: { ...planning, state } }),
    ]);

    return { baseline, computed };
  };

  if (!plansSetAsideBothWays({ items: context.items, operations })) {
    return { ...(await plan(request)), bringsBackSetAside: request.bringBackSetAside };
  }

  const [brought, kept] = await Promise.all([
    plan(request),
    plan({ ...request, bringBackSetAside: false }),
  ]);

  return pickSetAsidePlans({ brought, kept, shown: context.items });
}

export async function computeChange({
  baseline,
  context,
  deepeningKeep,
  operations,
  openedKeys,
  state,
}: {
  context: PlanContext;
  deepeningKeep?: ReadonlySet<string>;
  operations: readonly PlanOperation[];
  openedKeys?: readonly string[];
  baseline?: ComputedPlan;
  state: PlanState;
}): Promise<ComputedChange> {
  const {
    baseline: compared,
    bringsBackSetAside,
    computed,
  } = await planWithAndWithout({ baseline, context, deepeningKeep, openedKeys, operations, state });

  const reviewDate = await findReviewAhead({ computed, context });

  const contradicts = contradictsSteering({
    baseline: compared,
    computed,
    operations,
    reviewsAhead: reviewDate !== null,
    shown: context.items,
  });

  return {
    baseline: compared,
    bringsBackSetAside,
    computed,
    contradicts,
    effect: {
      ...getChangeEffect({ baseline: compared, computed, context, operations, reviewDate }),
      ...(computed.effect.phaseEnds && { phaseEnds: computed.effect.phaseEnds }),
      ...(operations.some((operation) => operation.kind === "fitPhaseDates") &&
        getPhaseDatesEffect({
          graph: computed.state.graph,
          kept: compared.built,
          moved: computed.built,
          shown: context.phases,
        })),
    },
    unchanged:
      contradicts ||
      hasNoEffect({
        baseline: compared,
        computed,
        context,
        operations,
        requested: state,
        reviewsAhead: reviewDate !== null,
      }),
  };
}
