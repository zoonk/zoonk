import { isDeepStrictEqual } from "node:util";
import { type DeepenCard } from "../deepen-card-contract";
import { type DeepenTopicOperation } from "../plan-contract";
import { toIsoDate } from "../planner/plan-calendar";
import { getItemKey } from "../planner/plan-items";
import { getLessonKey, getSkillKey } from "../planner/plan-units";
import { type DeepeningDonor, describeDeepeningDonors } from "./deepen-donors";
import { listLessonRedoDates, readLessonRedos } from "./lesson-redos";
import { type PlanContext, getStateTargetDate } from "./plan-context";
import { type ComputedPlan } from "./replan";

export type DeepenRequest = {
  area: string;
  baseline: ComputedPlan;
  context: PlanContext;
  donors: DeepeningDonor[];
  opened: ReadonlySet<string>;
  incomingMinutes: ReadonlyMap<string, number>;
  title: string;
};

function isBeforeExam({ date, target }: { date: Date | null; target: Date | null }) {
  return date !== null && (target === null || date <= target);
}

export function getItemsForPreview({
  context,
  plan,
  target,
}: {
  context?: PlanContext;
  plan: ComputedPlan;
  target: Date | null;
}) {
  const saved = context?.items.map((item) => ({
    ...item,
    key: getItemKey(item),
    minutes: item.minutes ?? 0,
  }));

  return (saved?.length ? saved : plan.built.items).filter(
    (item) =>
      item.status !== "skipped" &&
      isBeforeExam({ date: item.scheduledFor ?? item.completedAt, target }),
  );
}

function getRedoDay({
  computed,
  operation,
  target,
}: {
  computed: ComputedPlan;
  operation: DeepenTopicOperation;
  target: Date | null;
}) {
  const redos = readLessonRedos(computed.state.settings);

  const tests = new Set(
    computed.built.writingSchedule?.flatMap(({ date, test }) => (test ? [date] : [])),
  );

  const days = computed.built.planDays.flatMap(({ date, shape }) =>
    isBeforeExam({ date, target }) &&
    shape.minutes > 0 &&
    !tests.has(toIsoDate(date)) &&
    !shape.events.some((event) => event.replacesDay)
      ? [toIsoDate(date)]
      : [],
  );

  const dates = listLessonRedoDates({ days, redos });
  const day = dates.get(operation.requestId);

  const capacity = computed.built.planDays.find(({ date }) => toIsoDate(date) === day)?.shape
    .minutes;

  const reserved = redos.reduce(
    (sum, redo) => (dates.get(redo.id) === day ? sum + redo.minutes : sum),
    0,
  );

  return capacity !== undefined && reserved <= capacity ? day : undefined;
}

function toIncoming({
  after,
  baselineKeys,
  computed,
  operation,
  target,
  title,
}: {
  after: ReturnType<typeof getItemsForPreview>;
  baselineKeys: ReadonlySet<string>;
  computed: ComputedPlan;
  operation: DeepenTopicOperation;
  target: Date | null;
  title: string;
}): DeepenCard["incoming"] | null {
  const redoDay = operation.redo && getRedoDay({ computed, operation, target });
  const picked = new Set(operation.lessonIds);

  const ready = after.flatMap(({ lessonId, scheduledFor, titleSnapshot }) =>
    lessonId && picked.has(lessonId) && scheduledFor && !baselineKeys.has(getLessonKey(lessonId))
      ? [{ day: toIsoDate(scheduledFor), kind: "ready" as const, title: titleSnapshot }]
      : [],
  );

  const key = getSkillKey(operation.skillId);

  const fresh =
    operation.write > 0 &&
    !baselineKeys.has(key) &&
    after.find((item) => item.key === key)?.scheduledFor;

  if (
    (operation.redo && !redoDay) ||
    ready.length !== picked.size ||
    (operation.write > 0 && !fresh)
  ) {
    return null;
  }

  return [
    ...(redoDay ? [{ day: redoDay, kind: "redo" as const, title }] : []),
    ...ready,
    ...(fresh ? [{ day: toIsoDate(fresh), kind: "new" as const, title: null }] : []),
  ];
}

export function verifyDeepening({
  computed,
  donors,
  operation,
  request,
}: {
  computed: ComputedPlan;
  donors: readonly DeepeningDonor[];
  operation: DeepenTopicOperation;
  request: DeepenRequest;
}): { card: DeepenCard; paid: DeepeningDonor[] } | null {
  const { area, baseline, context, opened, title } = request;
  const target = getStateTargetDate(context.state);
  const before = getItemsForPreview({ context, plan: baseline, target });
  const after = getItemsForPreview({ plan: computed, target });
  const baselineKeys = new Set(before.map(({ key }) => key));
  const kept = new Map(after.map((item) => [item.key, item]));
  const donorKeys = new Set(donors.map((donor) => getLessonKey(donor.lessonId)));
  const best = request.donors[0];
  const lost = before.filter((item) => !kept.has(item.key));
  const lostKeys = new Set(lost.map((item) => item.key));
  const paid = request.donors.filter((donor) => lostKeys.has(getLessonKey(donor.lessonId)));

  const usedPriority = paid.every(
    (donor) =>
      donorKeys.has(getLessonKey(donor.lessonId)) ||
      (best && donor.tier === best.tier && donor.weight === best.weight),
  );

  if (
    paid.length !== lost.length ||
    !usedPriority ||
    [...donorKeys].some((key) => !lostKeys.has(key)) ||
    (baseline.built.writingRequirement?.reserved ?? 0) >
      (computed.built.writingRequirement?.reserved ?? 0)
  ) {
    return null;
  }

  const keepsBaseline = before.every((item) => {
    const next = kept.get(item.key);
    const staysOnDay = opened.has(item.key) || item.kind === "mock";

    return (
      !next ||
      ((item.lessons ?? 0) <= (next.lessons ?? 0) &&
        (!staysOnDay || isDeepStrictEqual(next.scheduledFor, item.scheduledFor)) &&
        (item.kind !== "mock" || item.minutes <= next.minutes))
    );
  });

  if (!keepsBaseline) {
    return null;
  }

  const incoming = toIncoming({ after, baselineKeys, computed, operation, target, title });

  return incoming?.length
    ? {
        card: {
          donors: describeDeepeningDonors(paid),
          incoming,
          keptArea: area || null,
          topic: operation.objective,
        },
        paid,
      }
    : null;
}
