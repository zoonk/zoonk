import "server-only";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { wordTutorSuggestions } from "@zoonk/player/questions/tutor-suggestion-words";
import { lang } from "next/root-params";
import { getLearnerBuddy } from "./learner-buddy";

/** For a page whose buddy acts on the goal of what it shows, such as a call's, not the active one. */
export async function getTutorAsker() {
  const [session, buddy] = await Promise.all([getLearnerSession(), getLearnerBuddy()]);
  return { buddy, canAsk: Boolean(session && !session.user.isAnonymous) };
}

export async function getTutorViewer() {
  const asker = await getTutorAsker();

  if (!asker.canAsk) {
    return { ...asker, goalId: null };
  }

  const goalId = await getActiveGoalId();

  return { ...asker, goalId };
}

export async function getQuestionTutorViewer() {
  const [viewer, suggestions] = await Promise.all([
    getTutorViewer(),
    lang().then(wordTutorSuggestions),
  ]);

  return { ...viewer, suggestions };
}
