import "server-only";
import { listChangeTopics } from "../_utils/living-plan-change";
import { toPlanChangePayload } from "../_utils/plan-change-payload";
import { type PlanContext } from "../_utils/plan-context";
import {
  findTestedOutItemIds,
  restorePlanItems,
  withoutSkippedAreas,
} from "../_utils/relearn-plan";
import { type PlanChangeRecord } from "../_utils/replan";
import { countLessons } from "../_utils/stand-in-lessons";
import { type PlanState } from "../planner/plan-state";
import { type OnPathLessonStates, refreshGoalPath } from "../refresh-goal-path";

export async function selectPathRelearning({
  context,
  skillIds,
  state = context.state,
}: {
  context: PlanContext;
  skillIds: readonly string[];
  state?: PlanState;
}) {
  const relearnSkillIds = new Set(withoutSkippedAreas({ skillIds, state }));
  const ids = await findTestedOutItemIds({ context, skillIds: relearnSkillIds });

  if (ids.size === 0) {
    return null;
  }

  const { items } = restorePlanItems({ context, ids });

  const topics = listChangeTopics({ graph: state.graph, skillIds: relearnSkillIds });

  const change: PlanChangeRecord = {
    kind: "relearn",
    payload: toPlanChangePayload({
      carriedItemIds: [...ids],
      pathEffect: {
        lessonsAdded: countLessons(items.filter((item) => ids.has(item.id))),
        lessonsRemoved: 0,
        topics: [...new Set(topics.flatMap((entry) => entry.topics))],
      },
      recheckedSkillIds: [...relearnSkillIds],
      source: "system",
    }),
    reason: "",
    status: "applied",
  };

  return { change, items, relearnSkillIds, state };
}

export async function bringBackPathLessons({
  goalId,
  now,
  onLessonStates,
  skillIds,
}: {
  goalId: string;
  now: Date;
  onLessonStates?: OnPathLessonStates;
  skillIds: readonly string[];
}) {
  if (skillIds.length === 0) {
    return;
  }

  await refreshGoalPath({
    goalId,
    now,
    onLessonStates,
    selectUpdate: (context) => selectPathRelearning({ context, skillIds }),
  });
}
