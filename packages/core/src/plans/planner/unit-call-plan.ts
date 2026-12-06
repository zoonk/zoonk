import { MS_PER_DAY } from "@zoonk/utils/date";
import { USAGE_WINDOW_MS } from "../../entitlements/limits";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../../language/conversations/conversation-rules";
import {
  getWeeklyActivity,
  readSelectedItemFacts,
  readUnitCallFact,
} from "../_utils/selected-item-contract";
import { type BuildPlanInput } from "./build-plan";
import { type BuiltPlan } from "./built-plan";
import { LEARN_KINDS } from "./plan-item-rules";
import { type PlannedItem, getUnitCallKey } from "./plan-items";

export type UnitCallPlan = {
  activeGoals?: number;
  budgetMinutes: number;
  chapterMinutes: number;
  checkpointMinutes: number;
  plus: boolean;
};

function getPriorityMinutes(item: PlannedItem, options: UnitCallPlan): number {
  if (item.status === "skipped") {
    return 0;
  }

  const call =
    item.kind === "boss" || (item.weeklyActivity ?? getWeeklyActivity(item)) === "conversation";

  return call
    ? ((item.status === "done" ? readSelectedItemFacts(item.facts)?.callMinutes : null) ??
        (item.status === "done" || options.plus ? options.checkpointMinutes : 0))
    : 0;
}

function fitsWindow(byDay: ReadonlyMap<number, number>, day: number, minutes: number, cap: number) {
  let used = minutes;

  for (let end = day - USAGE_WINDOW_MS + MS_PER_DAY; end <= day; end += MS_PER_DAY) {
    used += byDay.get(end) ?? 0;
  }

  for (let end = day; end < day + USAGE_WINDOW_MS; end += MS_PER_DAY) {
    if (used > cap) {
      return false;
    }

    used +=
      (byDay.get(end + MS_PER_DAY) ?? 0) - (byDay.get(end + MS_PER_DAY - USAGE_WINDOW_MS) ?? 0);
  }

  return true;
}

function addMinutes(byDay: Map<number, number>, day: number, minutes: number) {
  if (minutes > 0) {
    byDay.set(day, (byDay.get(day) ?? 0) + minutes);
  }
}

export function planUnitCalls<Plan extends BuiltPlan>({
  built,
  input,
}: {
  built: Plan;
  input: BuildPlanInput;
}): Plan {
  const options = input.unitCalls;

  if (!options) {
    return built.items.some((item) => item.status === "todo" && readUnitCallFact(item.facts))
      ? {
          ...built,
          items: built.items.filter(
            (item) => item.status !== "todo" || !readUnitCallFact(item.facts),
          ),
        }
      : built;
  }

  const prior = new Map(
    input.items.flatMap((item) =>
      item.chapterId && readUnitCallFact(item.facts) ? [[item.chapterId, item] as const] : [],
    ),
  );

  const byDay = new Map<number, number>();

  const items = built.items.flatMap((item) => {
    const fact = readUnitCallFact(item.facts);

    if (fact && item.status === "todo") {
      return [];
    }

    const callMinutes = getPriorityMinutes(item, options);
    const date = item.scheduledFor ?? item.completedAt;

    if (date) {
      addMinutes(
        byDay,
        date.getTime(),
        fact && item.status === "done" ? fact.minutes : callMinutes,
      );
    }

    return [callMinutes ? { ...item, callMinutes } : item];
  });

  const teaching = items.filter((item) => LEARN_KINDS.has(item.kind) && item.status !== "skipped");
  const lastByPhase = new Map(teaching.map((item) => [item.phase, item.chapterId]));
  const byChapter = Map.groupBy(teaching, (item) => item.chapterId);

  return {
    ...built,
    items: items.flatMap((item) => {
      const { chapterId, phase } = item;

      if (!chapterId || lastByPhase.get(phase) === chapterId) {
        return [item];
      }

      const lessons = byChapter.get(chapterId);
      const previous = prior.get(chapterId);
      const pending = lessons?.some((lesson) => lesson.status === "todo");

      if (lessons?.at(-1) !== item || (previous ? previous.status !== "todo" : !pending)) {
        return [item];
      }

      const end = built.teachingEnds.get(item.key) ?? item.scheduledFor;
      const scheduledFor = !pending && previous?.scheduledFor ? previous.scheduledFor : end;

      if (!scheduledFor) {
        return [item];
      }

      const { chapterMinutes, budgetMinutes, plus } = options;
      const day = scheduledFor.getTime();

      if (plus && !fitsWindow(byDay, day, chapterMinutes, budgetMinutes)) {
        return [item];
      }

      addMinutes(byDay, day, plus ? chapterMinutes : 0);

      return [
        item,
        {
          chapterId,
          completedAt: null,
          facts: { unitCall: { minutes: chapterMinutes } },
          id: previous?.id ?? null,
          key: getUnitCallKey(chapterId),
          kind: "checkpoint",
          lessonId: null,
          minutes: plus ? CHECKPOINT_CALL_BLOCK_MINUTES : 0,
          phase,
          scheduledFor,
          skillId: null,
          status: "todo",
          titleSnapshot: "",
        },
      ];
    }),
  };
}
