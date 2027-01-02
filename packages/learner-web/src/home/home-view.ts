import "server-only";
import { getLanguageTodayView } from "@zoonk/core/view-models/language/get-language-today-view";
import { type LanguageTodayView } from "@zoonk/core/view-models/language/language-view-contract";
import { getGoalStage } from "@zoonk/core/view-models/learn/get-goal-stage";
import {
  type GoalLearnResult,
  type GoalLearnView,
  getLearn,
} from "@zoonk/core/view-models/learn/get-learn";
import { type PickedStage } from "@zoonk/core/view-models/learn/learn-contract";
import { type LearnerBuddy, getLearnerBuddy } from "../lib/learn/learner-buddy";
import { getReadAt } from "../lib/learn/read-at";
import { getStudyTimeZone } from "../lib/learner/learner-clock";

export type HomeData = {
  buddy: LearnerBuddy;
  learn: GoalLearnView;
  pronunciation: LanguageTodayView["pronunciation"];
};

export type HomeResult =
  | Exclude<GoalLearnResult, { status: "ready" }>
  | { data: HomeData; readAt: number; status: "ready" };

/** The words to say again, read only when they're the row Learn offers. */
async function loadPronunciation({ goal, quiet }: GoalLearnView) {
  if (quiet?.kind !== "pronunciation") {
    return null;
  }

  const result = await getLanguageTodayView({ goalId: goal.id });
  return result.status === "ready" ? result.today.pronunciation : null;
}

/** Another stage, opened from the road or from Full plan; null for one their plan doesn't have. */
export async function loadPickedStage({
  goalId,
  stageId,
}: {
  goalId: string;
  stageId: number | null;
}): Promise<PickedStage | null> {
  if (stageId === null) {
    return null;
  }

  const result = await getGoalStage({ goalId, stageId, timeZone: await getStudyTimeZone() });
  return result.status === "ready" ? result.picked : null;
}

/** Only reads: a stop that isn't open yet is shown as it will open, and opening it is the learner's own tap. */
export async function loadHome(): Promise<HomeResult> {
  const result = await getLearn({ timeZone: await getStudyTimeZone() });

  if (result.status !== "ready") {
    return result;
  }

  const { learn } = result;

  const [buddy, readAt, pronunciation] = await Promise.all([
    getLearnerBuddy(),
    getReadAt(),
    loadPronunciation(learn),
  ]);

  return { data: { buddy, learn, pronunciation }, readAt, status: "ready" };
}
