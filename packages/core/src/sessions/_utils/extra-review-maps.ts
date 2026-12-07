import "server-only";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { loadSavedGoalPlanSource } from "../../learner/_utils/goal-plan-source";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readSavedMindMaps } from "../../learner/facts/saved-mind-maps";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { isMapReview, readBlockPayload } from "../block-payload";
import { type StudyMapRef } from "../map-review-contract";
import { type DayBlockInput } from "./day-block-view";
import { getGoalDayMinutes } from "./day-minutes";
import { isExamTomorrow } from "./exam-tomorrow";
import { loadMapReview } from "./load-map-review";
import { type StudySessionRow } from "./study-session-access";

type MapReviewDay = Pick<StudySessionRow, "goal" | "localDate"> & {
  blocks: readonly DayBlockInput[];
};

/** The eve of the exam, once the day's work is done and no map review is among it. */
export function hasRoomForMapReview({ blocks, goal, localDate }: MapReviewDay): boolean {
  return (
    goal !== null &&
    isExamTomorrow({ day: localDate, goal }) &&
    blocks.length > 0 &&
    !blocks.some(
      (block) =>
        isMapReview(readBlockPayload(block)) ||
        block.status === "pending" ||
        block.status === "active",
    )
  );
}

/** The maps more time could review, empty when it has none to offer. Load them before a transaction opens. */
export async function loadExtraReviewMaps({
  preview = false,
  session,
  timeZone,
}: {
  preview?: boolean;
  session: MapReviewDay;
  timeZone: string;
}): Promise<StudyMapRef[]> {
  const { goal, localDate } = session;

  if (!goal || !hasRoomForMapReview(session)) {
    return [];
  }

  const now = preview ? await getRequestInstant() : new Date();

  if (getDateInTimeZone({ date: now, timeZone }).getTime() !== localDate.getTime()) {
    return [];
  }

  const source = preview
    ? await readSavedPlan(goal.userId, goal.id)
    : await loadSavedGoalPlanSource(goal.id);

  if (getGoalDayMinutes({ date: localDate, goal, planSettings: source?.settings }) <= 0) {
    return [];
  }

  return loadMapReview({
    goal,
    now,
    readSaves: preview ? readSavedMindMaps : undefined,
    source: source ?? undefined,
  });
}
