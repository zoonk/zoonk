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
  /** Another stage, opened from the road or from all of them. */
  picked: PickedStage | null;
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

/** An address that names the learner's own stage, or one their plan doesn't have, is Learn itself. */
async function loadPickedStage({
  learn: { goal, road },
  stageId,
  timeZone,
}: {
  learn: GoalLearnView;
  stageId: number | null;
  timeZone?: string;
}): Promise<PickedStage | null> {
  if (stageId === null || stageId === road?.current?.id) {
    return null;
  }

  const result = await getGoalStage({ goalId: goal.id, stageId, timeZone });
  return result.status === "ready" ? result.picked : null;
}

/** Only reads: a stop that isn't open yet is shown as it will open, and opening it is the learner's own tap. */
export async function loadHome(stageId: number | null): Promise<HomeResult> {
  const timeZone = await getStudyTimeZone();
  const result = await getLearn({ timeZone });

  if (result.status !== "ready") {
    return result;
  }

  const { learn } = result;

  const [buddy, readAt, picked, pronunciation] = await Promise.all([
    getLearnerBuddy(),
    getReadAt(),
    loadPickedStage({ learn, stageId, timeZone }),
    loadPronunciation(learn),
  ]);

  return { data: { buddy, learn, picked, pronunciation }, readAt, status: "ready" };
}
