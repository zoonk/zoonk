import "server-only";
import { readSavedMindMaps } from "../../learner/facts/saved-mind-maps";
import { getDayBeforePlan, loadShortPlanDay } from "../../plans/_utils/load-short-plan-day";
import { getItemKey } from "../../plans/planner/plan-items";
import { type SessionBuildInput } from "../session-builder";
import { type loadDayPlan } from "./day-plan";
import { findPlannedReview } from "./day-review";
import { getExamPrepAccess } from "./exam-access";
import { isExamTomorrow } from "./exam-tomorrow";
import { loadMapReview } from "./load-map-review";
import { type SelectedDayPlan } from "./selected-day-plan";
import { type SessionDayContext } from "./session-placement";

export async function loadPlannedMapReview({
  base,
  context,
  plan,
}: {
  base: Pick<SessionBuildInput, "allowsReviewLessons" | "fullReviewSkillIds" | "mockReplacesDay">;
  context: SessionDayContext & { selection?: SelectedDayPlan };
  plan: Awaited<ReturnType<typeof loadDayPlan>>;
}) {
  const { goal, localDate, now } = context;

  if (
    !context.showsMapReview ||
    base.allowsReviewLessons ||
    base.fullReviewSkillIds ||
    base.mockReplacesDay ||
    plan.dayMinutes <= 0 ||
    !isExamTomorrow({ day: localDate, goal })
  ) {
    return;
  }

  const item = findPlannedReview({
    items: plan.items.filter(
      (candidate) => candidate.scheduledFor?.getTime() === localDate.getTime(),
    ),
    today: localDate,
  });

  if (!item) {
    return;
  }

  const shortPlan = await loadShortPlanDay({
    goal,
    source: { items: plan.items, phases: plan.phases, settings: plan.settings },
    today: localDate,
  });

  const { includesMockExams } = getExamPrepAccess({ examPrep: plan.examPrep, goal });

  if (getDayBeforePlan({ includesMockExams, shortPlan, today: localDate }) !== "light") {
    return;
  }

  const maps = await loadMapReview({
    blueprint: context.blueprint,
    goal,
    now,
    readSaves: context.readSubscription ? readSavedMindMaps : undefined,
    source: context.selection?.source,
  });

  if (maps.length > 0) {
    return { maps, reviewPlanItemId: item.id, reviewPlanItemKey: item.key ?? getItemKey(item) };
  }
}
