import { type AnalyticsEvent } from "@zoonk/core/analytics/events";
import { gradeStepAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { type Dispatch } from "react";
import { fromLocalGrade, revealGuess } from "./_utils/lesson-results";
import { type LessonPlayerAction } from "./lesson-player-state";
import {
  type LessonPlayerAnswer,
  type LessonStepResult,
  type PlayableLibraryStep,
} from "./lesson-player-types";

type Asked = { answer: LessonPlayerAnswer; language: string; step: PlayableLibraryStep };

function reveal({ answer, language, step }: Asked): LessonStepResult | null {
  if (answer.kind === "hook") {
    return revealGuess({ optionId: answer.optionId, step });
  }

  const graded = gradeStepAnswer({ answer, language, step });
  return graded && { ...fromLocalGrade(graded), isGuess: true };
}

/** Answers here, on this device, and nothing counts it. */
export function checkAsGuess({
  dispatch,
  lessonId,
  track,
  ...asked
}: Asked & {
  dispatch: Dispatch<LessonPlayerAction>;
  lessonId: string;
  track: (event: AnalyticsEvent) => void;
}) {
  const result = reveal(asked);

  if (asked.answer.kind === "hook") {
    track({ name: "Hook Answered", properties: { lesson_id: lessonId } });
  }

  if (result) {
    dispatch({ counts: false, result, stepId: asked.step.id, type: "checkResolved" });
  }
}
