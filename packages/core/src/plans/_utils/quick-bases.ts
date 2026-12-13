import "server-only";
import {
  type QuickLessonRef,
  ensureQuickLessons,
  findQuickLessons,
} from "../../library/quick-lessons/quick-lessons";
import { type PlanSettings } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";

function listQuickBases(settings: Pick<PlanSettings, "baseChoices">): string[] {
  return settings.baseChoices.flatMap((entry) => (entry.choice === "quick" ? [entry.skillId] : []));
}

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
export async function loadQuickBaseLessons(
  settings: Pick<PlanSettings, "baseChoices">,
  { standIns = false }: { standIns?: boolean } = {},
): Promise<Map<string, PlannerLesson>> {
  const skillIds = listQuickBases(settings);

  if (skillIds.length === 0) {
    return new Map();
  }

  const refs = await findQuickLessons({ skillIds, standIns });

  return new Map(
    [...refs].toSorted(([a], [b]) => a.localeCompare(b)).map((entry) => toPlannerLesson(entry)),
  );
}

/** Outlines only, no model call. Call it before planning, from the request that chooses them. */
export async function ensureQuickBaseLessons(
  settings: Pick<PlanSettings, "baseChoices">,
): Promise<void> {
  const skillIds = listQuickBases(settings);

  if (skillIds.length > 0) {
    await ensureQuickLessons({ skillIds });
  }
}
