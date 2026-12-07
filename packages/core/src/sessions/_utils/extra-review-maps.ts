import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { loadSavedGoalPlanSource } from "../../learner/_utils/goal-plan-source";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readSavedMindMaps } from "../../learner/facts/saved-mind-maps";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { isMapReview, readBlockPayload } from "../block-payload";
import { type PlannedBlock } from "../session-builder";
import { type DayBlockInput } from "./day-block-view";
import { getGoalDayMinutes } from "./day-minutes";
import { isExamTomorrow } from "./exam-tomorrow";
import { loadMapReview } from "./load-map-review";
import { buildMapReviewBlock } from "./map-review-block";
import { type StudySessionRow } from "./study-session-access";

export async function planExtraMapReview({
  minutes,
  preview,
  session,
  timeZone,
  tx,
}: {
  minutes: number;
  preview: boolean;
  session: Pick<StudySessionRow, "goal" | "localDate"> & { blocks: readonly DayBlockInput[] };
  timeZone: string;
  tx?: TransactionClient;
}): Promise<PlannedBlock | null> {
  const { goal, localDate } = session;

  if (
    !goal ||
    !isExamTomorrow({ day: localDate, goal }) ||
    session.blocks.length === 0 ||
    session.blocks.some(
      (block) =>
        isMapReview(readBlockPayload(block)) ||
        block.status === "pending" ||
        block.status === "active",
    )
  ) {
    return null;
  }

  const now = preview ? await getRequestInstant() : new Date();

  if (getDateInTimeZone({ date: now, timeZone }).getTime() !== localDate.getTime()) {
    return null;
  }

  const source = preview
    ? await readSavedPlan(goal.userId, goal.id)
    : await loadSavedGoalPlanSource(goal.id, tx);

  const budget = getGoalDayMinutes({ date: localDate, goal, planSettings: source?.settings });

  if (budget <= 0) {
    return null;
  }

  const maps = await loadMapReview({
    goal,
    now,
    readSaves: preview ? readSavedMindMaps : undefined,
    source: source ?? undefined,
    tx,
  });

  return maps.length > 0 ? buildMapReviewBlock({ extra: true, maps, minutes }) : null;
}
