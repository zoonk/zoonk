import "server-only";
import { findChaptersOwingCovers } from "../library/lessons/owed-covers";
import { listGoalPreparation } from "./goal-preparation";
import { readGoalLearner } from "./learner-lookahead";

export type CoversAhead = {
  chapterIds: string[];
  /** Set when a guest is about to see them. */
  guestId: string | null;
  userId: string;
};

/**
 * The chapters a goal's learner is about to reach whose lessons have no cover yet: the library's
 * others wait until a plan comes near them. Workflow bridge: authorize goalId first.
 */
export async function listCoversAhead(goalId: string): Promise<CoversAhead | null> {
  const learner = await readGoalLearner(goalId);

  if (!learner) {
    return null;
  }

  const { isGuest, userId } = learner;
  const { shownLessonIds } = await listGoalPreparation({ goalId, userId });

  return {
    chapterIds: await findChaptersOwingCovers(shownLessonIds),
    guestId: isGuest ? userId : null,
    userId,
  };
}
