import { type Goal } from "@zoonk/db";
import { hasSpeakingPaper } from "../../../language/exam-speaking/_utils/exam-speaking-setup";
import { type LearnerSummaryGoal, type LearnerSummaryPlaces } from "../learner-summary-contract";
import { type LearnerFacts } from "./load-learner-facts";

/** Mind maps is listed for every learner: anyone can make maps of their own, with or without a goal. */
export function getPlaces({
  activeGoal,
  facts,
  goal,
  readyMistakes,
}: {
  activeGoal: Goal | null;
  facts: LearnerFacts;
  goal: LearnerSummaryGoal | null;
  readyMistakes: number;
}): LearnerSummaryPlaces {
  if (!goal || !activeGoal) {
    return {
      certificates: facts.hasCertificates,
      completedLessons: false,
      exam: false,
      mindMaps: true,
      readyMistakes: 0,
      savedLessons: false,
      speaking: false,
    };
  }

  const speakingScore = activeGoal.targetLanguage
    ? (facts.speakingScores[activeGoal.targetLanguage] ?? null)
    : null;

  return {
    certificates: facts.hasCertificates,
    completedLessons: facts.completedLessonGoalIds.includes(goal.id),
    exam: goal.kind === "exam",
    mindMaps: true,
    readyMistakes,
    savedLessons: facts.savedLessonGoalIds.includes(goal.id),
    speaking: hasSpeakingPaper({
      blueprintName: facts.blueprintNames[activeGoal.id] ?? null,
      goal: activeGoal,
      speakingScore,
    }),
  };
}
