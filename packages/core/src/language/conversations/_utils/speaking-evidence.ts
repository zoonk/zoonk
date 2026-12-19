import { type CefrLevel, parseCefrScore } from "@zoonk/utils/cefr";
import { getExamTaskEvidence } from "../../exam-speaking/speaking-evidence";
import { type LevelEvidence } from "../../levels/skill-level-rules";
import { type WrittenFeedback } from "./conversation-feedback";
import { type SavedScenario } from "./conversation-view";

const CALL_WEIGHT = 3;

export function getSpeakingEvidence({
  answers,
  understood,
  feedback,
  level,
  objectivesMet,
  scenario,
  spokenSeconds,
}: {
  answers: number;
  understood: number;
  feedback: WrittenFeedback | null;
  level: CefrLevel;
  objectivesMet: number;
  scenario: SavedScenario;
  spokenSeconds: number;
}): LevelEvidence | null {
  if (spokenSeconds === 0) {
    return null;
  }

  if (scenario.examTask) {
    return getExamTaskEvidence({
      feedback: feedback?.feedback.kind === "examSpeaking" ? feedback.feedback : null,
      snapshot: scenario.examTask,
    });
  }

  if (!scenario.objectives) {
    if (!feedback || !answers) {
      return null;
    }

    return {
      ceiling: parseCefrScore(level) ?? 0,
      correct: Math.round((CALL_WEIGHT * understood) / answers),
      total: CALL_WEIGHT,
    };
  }

  return {
    ceiling: parseCefrScore(level) ?? 0,
    correct: objectivesMet,
    total: scenario.objectives.length,
  };
}
