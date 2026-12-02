import { readSelectedItemFacts } from "../_utils/selected-item-contract";
import { type BuiltPlan } from "./built-plan";
import { getStartOfWeek, toIsoDate } from "./plan-calendar";
import { type PlannedItem, getSortDate } from "./plan-items";

export function getFightWeek(item: { scheduledFor: Date | null }): number | null {
  return item.scheduledFor && getStartOfWeek(item.scheduledFor).getTime();
}

export function listPhaseFightWeeks(
  items: readonly Pick<PlannedItem, "kind" | "scheduledFor" | "status">[],
): ReadonlySet<number | null> {
  return new Set(
    items
      .filter((item) => item.kind === "boss" && (item.status === "todo" || item.status === "done"))
      .map((item) => getFightWeek(item)),
  );
}

function isWeeklyFight(item: PlannedItem): boolean {
  return (item.weeklyActivity ?? readSelectedItemFacts(item.facts)?.weeklyActivity) === "trickster";
}

function addSparePractice({
  items,
  plan,
  removed,
}: {
  items: readonly PlannedItem[];
  plan: BuiltPlan;
  removed: readonly PlannedItem[];
}) {
  const used = new Set(items.map((item) => item.scheduledFor?.getTime()));

  const teachingDays = new Set(
    [...plan.lessonDayMinutes.values()].flatMap((days) => [...days.keys()]),
  );

  const days = new Map(plan.planDays.map((day) => [day.date.getTime(), day.shape]));

  return removed.flatMap((item) => {
    const date = item.scheduledFor;

    if (!date || used.has(date.getTime()) || teachingDays.has(toIsoDate(date))) {
      return [];
    }

    const day = days.get(date.getTime());
    const minutes = (day?.minutes ?? 0) - (day?.writtenMinutes ?? 0);

    if (minutes <= 0 || !day?.open) {
      return [];
    }

    return [
      {
        ...item,
        facts: null,
        id: null,
        key: `review:${toIsoDate(date)}`,
        kind: "review" as const,
        minutes,
        weeklyActivity: undefined,
      },
    ];
  });
}

export function removeOverlappingWeeklyFights<Plan extends BuiltPlan>(
  plan: Plan,
  openedKeys: readonly string[] = [],
  targetDate?: Date | null,
): Plan {
  const takenWeeks = new Set(listPhaseFightWeeks(plan.items));

  for (const item of plan.items) {
    if (isWeeklyFight(item) && (item.status === "done" || openedKeys.includes(item.key))) {
      takenWeeks.add(getFightWeek(item));
    }
  }

  const opened = new Set(openedKeys);
  const removedMinutes = new Map<number, number>();
  const removed: PlannedItem[] = [];

  const items = plan.items.filter((item) => {
    if (!isWeeklyFight(item) || item.status !== "todo" || opened.has(item.key)) {
      return true;
    }

    const week = getFightWeek(item);

    if (!takenWeeks.has(week)) {
      takenWeeks.add(week);
      return true;
    }

    removed.push(item);
    removedMinutes.set(item.phase, (removedMinutes.get(item.phase) ?? 0) + item.minutes);
    return false;
  });

  if (removedMinutes.size === 0) {
    return plan;
  }

  const practice = targetDate ? addSparePractice({ items, plan, removed }) : [];

  for (const item of practice) {
    removedMinutes.set(item.phase, (removedMinutes.get(item.phase) ?? 0) - item.minutes);
  }

  const total = [...removedMinutes.values()].reduce((sum, minutes) => sum + minutes, 0);

  return {
    ...plan,
    estimate: {
      ...plan.estimate,
      remainingMinutes: plan.estimate.remainingMinutes - total,
      totalMinutes: plan.estimate.totalMinutes - total,
    },
    items:
      practice.length === 0
        ? items
        : [...items, ...practice].toSorted((a, b) => getSortDate(a) - getSortDate(b)),
    phases: plan.phases.map((phase, index) => ({
      ...phase,
      minutes: phase.minutes - (removedMinutes.get(index) ?? 0),
    })),
  };
}
