"use client";

import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { cn } from "@zoonk/ui/lib/utils";
import {
  PlayerChoiceSceneOptionText,
  PlayerChoiceSceneOptions,
} from "../../components/player-choice-scene";
import { type ActivityPhase } from "../activity-renderer";
import { ActivityCheckQuestion } from "./activity-check-question";

type ChoiceCheck = Extract<ActivityStepContent["check"], { kind: "choice" }>;
export function ActivityChoiceCheck({
  answer,
  check,
  className,
  hidesQuestion = false,
  missed = false,
  onAnswerChange,
  phase,
}: {
  answer: ActivityAnswer | null;
  className?: string;
  check: ChoiceCheck;
  /** The screen's title already asks it. */
  hidesQuestion?: boolean;
  missed?: boolean;
  onAnswerChange: (answer: ActivityAnswer | null) => void;
  phase: ActivityPhase;
}) {
  const spoken = useSpokenText();
  const selectedId = answer?.kind === "choice" ? answer.optionId : null;
  const isChecked = phase === "checked";

  return (
    <div
      className={cn("flex flex-col gap-3", className)}
      data-bar-anchor=""
      data-slot="activity-choice-check"
    >
      {!hidesQuestion && <ActivityCheckQuestion>{check.question}</ActivityCheckQuestion>}

      <PlayerChoiceSceneOptions
        ariaLabel={spoken.blocks(check.question)}
        isChecked={isChecked}
        missedKey={missed ? selectedId : null}
        onSelect={(id) =>
          onAnswerChange(id === selectedId && !missed ? null : { kind: "choice", optionId: id })
        }
        options={check.options.map((option) => ({
          content: <PlayerChoiceSceneOptionText>{option.text}</PlayerChoiceSceneOptionText>,
          isCorrect: option.isCorrect,
          key: option.id,
        }))}
        selectedKey={selectedId}
      />
    </div>
  );
}
