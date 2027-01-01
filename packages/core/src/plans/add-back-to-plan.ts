import "server-only";
import { trackPlanEdited } from "../analytics/track-plan-edited";
import { oweGoalLessons } from "../follow-ups/owe-goal-lessons";
import { withOnboardingMissions } from "../onboarding-missions/with-onboarding-missions";
import { type OwnedPlan, findOwnedPlan } from "./_utils/owned-plan";
import { type PlanContext } from "./_utils/plan-context";
import { readPathItem } from "./path/build-path";
import { dropMovedSkills } from "./path/chapter-moves";
import { commitPath } from "./path/commit-path";
import { computePath } from "./path/compute-path";
import { applyPathEdit } from "./path/edit-path";
import { loadSkippedEntries } from "./path/load-skipped-entries";
import { type PathItem } from "./path/path-item";
import { hasCurrentPath } from "./path/path-key";
import { type PlanState } from "./path/plan-state";
import { type AddBack } from "./path/skipped-rows";
import { type PlanAddition } from "./plan-addition-contract";
import { withPlanRetry } from "./plan-conflict";
import { type PlanOperation } from "./plan-contract";
import { refreshGoalPath } from "./refresh-goal-path";

type AddBackResult =
  | { status: "applied" }
  | { status: "conflict" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/**
 * The lessons that left with the one with `key`, by "Skip topic" or a test: those of its topic or
 * chapter counted as known at the same moment, which one skipped by itself never was.
 */
function findTopicAddBack({
  items,
  key,
}: {
  items: readonly PathItem[];
  key: string;
}): AddBack | null {
  const known = items.filter((item) => item.status === "testedOut");
  const skipped = known.find((item) => item.key === key);

  if (!skipped) {
    return null;
  }

  const { chapterId, completedAt, skillId } = skipped;

  const itemKeys = known.flatMap((item) =>
    item.completedAt?.getTime() === completedAt?.getTime() &&
    ((skillId && item.skillId === skillId) || (chapterId && item.chapterId === chapterId))
      ? [item.key]
      : [],
  );

  return { itemKeys, kind: "items" };
}

async function findAddBack({
  context,
  key,
  scope,
}: PlanAddition & { context: PlanContext }): Promise<AddBack | null> {
  const { goal, state } = context;
  const items = context.items.flatMap((item) => readPathItem(item) ?? []);

  if (scope === "topic") {
    return findTopicAddBack({ items, key });
  }

  const { graph, settings } = state;
  const entries = await loadSkippedEntries({ goal, graph, items, settings });
  const row = entries.find((entry) => entry.row.key === key);

  if (row) {
    return row.addBack;
  }

  const grouped = entries.some((entry) => entry.row.items.some((item) => item.key === key));
  return grouped ? { itemKeys: [key], kind: "items" } : null;
}

/** Keeps lessons on the path that its own rules leave out, such as ones below the learner's level. */
function includeLessons({
  lessons,
  state,
}: {
  lessons: readonly { chapterId: string; lessonId: string }[];
  state: PlanState;
}): PlanState {
  const added = Map.groupBy(lessons, (lesson) => lesson.chapterId);
  const choices = state.settings.chapterLessons ?? [];

  const included = [...added].map(([chapterId, rows]) => {
    const before = choices.find((choice) => choice.chapterId === chapterId && choice.included);

    return {
      chapterId,
      included: true,
      lessonIds: [
        ...new Set([...(before?.lessonIds ?? []), ...rows.map(({ lessonId }) => lessonId)]),
      ],
    };
  });

  return {
    ...state,
    settings: {
      ...state.settings,
      chapterLessons: [...choices.filter((choice) => !added.has(choice.chapterId)), ...included],
    },
  };
}

/** A chapter the learner left out would leave the plan again on its next build. */
function withoutLeftOutChapters({
  skillIds,
  state,
}: {
  skillIds: readonly string[];
  state: PlanState;
}): PlanState {
  const { chapterMoves, ...settings } = state.settings;

  return chapterMoves
    ? {
        ...state,
        settings: {
          ...settings,
          chapterMoves: chapterMoves.flatMap((move) =>
            move.to === "out" ? dropMovedSkills({ moves: [move], skillIds }) : [move],
          ),
        },
      }
    : state;
}

async function addItemsBack({
  context,
  itemKeys,
}: {
  context: PlanContext;
  itemKeys: readonly string[];
}): Promise<void> {
  const keys = new Set(itemKeys);

  const left = context.items.filter((item) => keys.has(readPathItem(item)?.key ?? ""));
  const ids = new Set(left.map((item) => item.id));

  const items = context.items.map((item) =>
    ids.has(item.id) ? { ...item, completedAt: null, status: "todo" as const } : item,
  );

  const restored = {
    ...context,
    items,
    state: withoutLeftOutChapters({
      skillIds: left.flatMap((item) => item.skillId ?? []),
      state: context.state,
    }),
  };

  const planned = await computePath({ context: restored });
  const onPath = new Set(planned.built.items.map((item) => item.lessonId));

  const leftOut = left.flatMap(({ chapterId, lessonId }) =>
    chapterId && lessonId && !onPath.has(lessonId) ? [{ chapterId, lessonId }] : [],
  );

  const computed =
    leftOut.length > 0
      ? await computePath({
          context: restored,
          state: includeLessons({ lessons: leftOut, state: restored.state }),
        })
      : planned;

  const { id: goalId, userId } = context.goal;

  await commitPath({
    computed,
    context,
    extraWrites: (tx) => oweGoalLessons({ db: tx, goalId, userId }),
  });

  trackPlanEdited({ changeKind: "addBack", goalId, userId });
}

function toOperation(addBack: Exclude<AddBack, { kind: "items" }>): PlanOperation {
  switch (addBack.kind) {
    case "area":
      return { areas: [addBack.area], kind: "restoreAreas" };
    case "base":
      return {
        choices: [{ choice: "essential", skillId: addBack.skillId }],
        kind: "setBaseChoices",
      };
    case "chapter": {
      const { chapterId, skillIds, title } = addBack;

      return {
        kind: "moveChapters",
        moves: [
          { afterCurrent: true, ...(chapterId && { chapterId }), skillIds, title, to: "next" },
        ],
      };
    }
    case "basics":
      return { areas: [addBack.area], kind: "setAreaStart", start: "basics" };
    default:
      return addBack satisfies never;
  }
}

async function applyAddBack({
  addBack,
  context,
}: {
  addBack: AddBack;
  context: PlanContext;
}): Promise<AddBackResult> {
  if (addBack.kind === "items") {
    await addItemsBack({ context, itemKeys: addBack.itemKeys });
    return { status: "applied" };
  }

  const { status } = await applyPathEdit({ context, operations: [toOperation(addBack)] });

  if (status === "notFound") {
    return { status };
  }

  return { status: status === "invalid" ? "conflict" : "applied" };
}

async function findSavedPlan(goalId: string): Promise<OwnedPlan> {
  const owned = await findOwnedPlan({ goalId });

  if (owned.status !== "ready" || hasCurrentPath(owned.context.plan.inputsKey)) {
    return owned;
  }

  await refreshGoalPath({ goalId });
  return findOwnedPlan({ goalId });
}

/**
 * Brings back one row of what the signed-in learner's plan leaves out, or one lesson of it. A key
 * that is no longer left out changes nothing, so the same request twice adds it once.
 */
export function addBackToPlan(request: PlanAddition & { goalId: string }) {
  return withOnboardingMissions({
    done: ["applied"],
    goalId: request.goalId,
    write: () => addBackToOwnPlan(request),
  });
}

async function addBackToOwnPlan({
  goalId,
  ...addition
}: PlanAddition & { goalId: string }): Promise<AddBackResult> {
  return withPlanRetry(async () => {
    const owned = await findSavedPlan(goalId);

    if (owned.status !== "ready") {
      return owned;
    }

    const { context } = owned;
    const addBack = await findAddBack({ ...addition, context });
    return addBack ? applyAddBack({ addBack, context }) : { status: "applied" };
  });
}
