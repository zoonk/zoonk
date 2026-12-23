import "server-only";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import {
  type QuickLessonRef,
  ensureQuickLessons,
  findQuickLessons,
} from "../../library/quick-lessons/quick-lessons";
import { type PlanSettings, type PlanState } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";

function listQuickBases(settings: Pick<PlanSettings, "baseChoices">): string[] {
  return settings.baseChoices.flatMap((entry) => (entry.choice === "quick" ? [entry.skillId] : []));
}

type QuickBases = {
  goal: NonNullable<Parameters<typeof loadQuestionBank>[0]["goal"]>;
  state: Pick<PlanState, "graph" | "settings">;
};

function toPlannerLesson([skillId, ref]: [string, QuickLessonRef]): [string, PlannerLesson] {
  return [
    skillId,
    {
      chapterId: null,
      lessonId: ref.lessonId,
      minutes: ref.estimatedMinutes,
      skillIds: [skillId],
      title: ref.title,
    },
  ];
}

/** `standIns` counts the quick lessons a change will create before they exist, for its preview. */
export async function loadQuickBaseLessons({
  goal,
  standIns = false,
  state,
}: QuickBases & { standIns?: boolean }): Promise<Map<string, PlannerLesson>> {
  const skillIds = listQuickBases(state.settings);

  if (skillIds.length === 0) {
    return new Map();
  }

  const bank = await loadQuestionBank({ goal, graph: state.graph });
  const refs = await findQuickLessons({ bank, skillIds, standIns });

  return new Map(
    [...refs].toSorted(([a], [b]) => a.localeCompare(b)).map((entry) => toPlannerLesson(entry)),
  );
}

/** Outlines only, no model call. Call it before planning, from the request that chooses them. */
export async function ensureQuickBaseLessons({ goal, state }: QuickBases): Promise<void> {
  const skillIds = listQuickBases(state.settings);

  if (skillIds.length > 0) {
    const bank = await loadQuestionBank({ goal, graph: state.graph });
    await ensureQuickLessons({ bank, skillIds });
  }
}
