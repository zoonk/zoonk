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
import { type PlanState } from "../path/plan-state";
import { type ComputedPath } from "./compute-path";

function toRelearnChange({
  lessonsAdded,
  relearnSkillIds,
  state,
}: {
  lessonsAdded: number;
  relearnSkillIds: ReadonlySet<string>;
  state: PlanState;
}): PlanChangeRecord {
  const topics = listChangeTopics({ graph: state.graph, skillIds: relearnSkillIds });

  return {
    kind: "relearn",
    payload: toPlanChangePayload({
      pathEffect: {
        lessonsAdded,
        lessonsRemoved: 0,
        topics: [...new Set(topics.flatMap((entry) => entry.topics))],
      },
      recheckedSkillIds: [...relearnSkillIds],
      source: "system",
    }),
    reason: "",
    status: "applied",
  };
}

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

  const change = toRelearnChange({
    lessonsAdded: countLessons(items.filter((item) => ids.has(item.id))),
    relearnSkillIds,
    state,
  });

  return { change, items, relearnSkillIds, state };
}

/**
 * A miss on a skill the plan took as known brings its lessons back: a tested-out lesson is to do
 * again, and a basic the learner passed over comes back onto the path.
 */
export async function selectMissRelearning({
  context,
  skillIds,
}: {
  context: PlanContext;
  skillIds: readonly string[];
}) {
  const restored = await selectPathRelearning({ context, skillIds });

  if (restored) {
    return restored;
  }

  const relearnSkillIds = new Set(withoutSkippedAreas({ skillIds, state: context.state }));

  if (relearnSkillIds.size === 0) {
    return null;
  }

  return {
    change: (effect: ComputedPath["effect"]) =>
      toRelearnChange({ lessonsAdded: effect.lessonsAdded, relearnSkillIds, state: context.state }),
    relearnSkillIds,
  };
}
