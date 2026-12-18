"use client";

import { isSituationStep } from "@zoonk/core/lesson-player/lesson-run";
import { ActivityStep } from "../../activities/activity-step";
import { LessonStepPicture, useIsRequiredPictureDrawing } from "../_components/lesson-pictures";
import { getPrefilledRule, isSituationRule } from "../_utils/lesson-steps";
import { LastMoveMark, useLastMoveId } from "./last-move";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";
import { SituationRuleResult } from "./situation-rule-result";

export function ActivityStepView({
  answer,
  isLocked,
  onAnswer,
  result,
  step,
}: LessonStepViewProps<StepOf<"activity">>) {
  const isRequiredPictureDrawing = useIsRequiredPictureDrawing(step);
  const given = answer ?? getPrefilledRule(step);
  const shown = given?.kind === "activity" ? given.answer : null;
  const rule = isSituationRule(step);
  const lastMoveId = useLastMoveId(step);

  return (
    <ActivityStep
      after={rule && <SituationRuleResult answer={shown} content={step.content} />}
      answer={shown}
      choiceTags={lastMoveId ? { [lastMoveId]: <LastMoveMark /> } : undefined}
      content={step.content}
      isCorrect={result && !isSituationStep(step) ? result.isCorrect : null}
      isLocked={isRequiredPictureDrawing}
      onAnswerChange={(value) => {
        if (!isLocked) {
          onAnswer(value ? { answer: value, kind: "activity" } : null);
        }
      }}
      phase={result ? "checked" : "answering"}
      picture={<LessonStepPicture asks step={step} />}
    />
  );
}
