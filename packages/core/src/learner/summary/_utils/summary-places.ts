import { type Goal } from "@zoonk/db";
import { type LearnerSummaryGoal, type LearnerSummaryPlaces } from "../learner-summary-contract";
import { type LearnerFacts } from "./load-learner-facts";

export function hasCalls(goal: Goal | null) {
  return goal?.kind === "language" && Boolean(goal.targetLanguage);
}

/** Mind maps is listed for every learner: anyone can make maps of their own, with or without a goal. */
export function getPlaces({
  activeGoal,
  callSecondsLeft,
  facts,
  goal,
  readyMistakes,
}: {
  activeGoal: Goal | null;
  callSecondsLeft?: number;
  facts: LearnerFacts;
  goal: LearnerSummaryGoal | null;
  readyMistakes: number;
}): LearnerSummaryPlaces {
  return {
    certificates: facts.hasCertificates,
    exam: goal?.kind === "exam",
    lessons: activeGoal ? facts.lessonGoalIds.includes(activeGoal.id) : facts.hasCompletedLesson,
    mindMaps: true,
    readyMistakes,
    ...(callSecondsLeft !== undefined && { callSecondsLeft }),
    speaking: hasCalls(activeGoal),
  };
}
