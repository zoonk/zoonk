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
      exam: false,
      lessons: false,
      mindMaps: true,
      readyMistakes: 0,
      speaking: false,
    };
  }

  const speakingScore = activeGoal.targetLanguage
    ? (facts.speakingScores[activeGoal.targetLanguage] ?? null)
    : null;

  return {
    certificates: facts.hasCertificates,
    exam: goal.kind === "exam",
    lessons: facts.lessonGoalIds.includes(goal.id),
    mindMaps: true,
    readyMistakes,
    speaking: hasSpeakingPaper({
      blueprintName: facts.blueprintNames[activeGoal.id] ?? null,
      goal: activeGoal,
      speakingScore,
    }),
  };
}
