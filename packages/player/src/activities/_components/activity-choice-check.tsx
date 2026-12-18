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
  onAnswerChange,
  phase,
  situated = false,
  tags,
}: {
  answer: ActivityAnswer | null;
  className?: string;
  check: ChoiceCheck;
  onAnswerChange: (answer: ActivityAnswer | null) => void;
  phase: ActivityPhase;
  /** A situation's move: once made it stays picked, never marked right or wrong. */
  situated?: boolean;
  tags?: Readonly<Record<string, React.ReactNode>>;
}) {
  const spoken = useSpokenText();
  const selectedId = answer?.kind === "choice" ? answer.optionId : null;
  const isDone = phase === "checked";
  const isChecked = isDone && !situated;

  return (
    <div className={cn("flex flex-col gap-3", className)} data-slot="activity-choice-check">
      <ActivityCheckQuestion>{check.question}</ActivityCheckQuestion>

      <PlayerChoiceSceneOptions
        ariaLabel={spoken.blocks(check.question)}
        isChecked={isChecked}
        isLocked={isDone}
        onSelect={(id) =>
          onAnswerChange(id === selectedId ? null : { kind: "choice", optionId: id })
        }
        options={check.options.map((option) => ({
          content: <PlayerChoiceSceneOptionText>{option.text}</PlayerChoiceSceneOptionText>,
          isCorrect: option.isCorrect,
          key: option.id,
          tag: tags?.[option.id],
        }))}
        selectedKey={selectedId}
      />
    </div>
  );
}
