"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { BotIcon, Check, X } from "lucide-react";
import { useExtracted } from "next-intl";
import { usePlayerInteractionState } from "../../player-context";
import {
  ACTIVITY_CARD_CLASS,
  ACTIVITY_PRESS_CLASS,
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { ACTIVITY_COLOR } from "../_utils/activity-colors";
import { expectedInteraction } from "../_utils/activity-expected";
import { type ActivityRendererProps } from "../activity-renderer";

type FindErrorProps = ActivityRendererProps<"findError">;
type StepVerdict = "error" | "picked" | "plain";

function StepNumber({ index, verdict }: { index: number; verdict: StepVerdict }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
        verdict === "plain" && "bg-muted",
        verdict === "error" && ACTIVITY_COLOR.right.solid,
        verdict === "picked" && ACTIVITY_COLOR.wrong.solid,
      )}
    >
      {verdict === "error" && <Check className="size-4" />}
      {verdict === "picked" && <X className="size-4" />}
      {verdict === "plain" && index + 1}
    </span>
  );
}

function FindErrorStep({
  correction,
  index,
  isChecked,
  isPicked,
  onToggle,
  text,
  verdict,
}: {
  correction: string;
  index: number;
  isChecked: boolean;
  isPicked: boolean;
  onToggle: () => void;
  text: string;
  verdict: StepVerdict;
}) {
  const t = useExtracted();
  const spoken = useSpokenText();
  const number = String(index + 1);

  const label =
    verdict === "error"
      ? t({
          description: "A worked answer's wrong step, read with its correction once checked.",
          message: "Step {number}: {text}. Corrected: {correction}",
          values: { correction: spoken.inline(correction), number, text: spoken.inline(text) },
        })
      : t("Step {number}: {text}", { number, text: spoken.inline(text) });

  return (
    <button
      aria-checked={isPicked}
      aria-keyshortcuts={shortcutKeys("pick", index)}
      aria-label={label}
      className={cn(
        ACTIVITY_CARD_CLASS,
        ACTIVITY_PRESS_CLASS,
        "focus-visible:border-ring flex w-full items-start gap-3 text-sm leading-snug sm:text-base",
        !isChecked && !isPicked && "hover:bg-accent",
        !isChecked && isPicked && "bg-selected-tint contrast-more:border-input border-transparent",
        verdict === "error" && cn(ACTIVITY_COLOR.right.box, ACTIVITY_COLOR.right.soft),
        verdict === "picked" && cn(ACTIVITY_COLOR.wrong.box, ACTIVITY_COLOR.wrong.soft),
      )}
      disabled={isChecked}
      onClick={onToggle}
      role="radio"
      type="button"
    >
      <LineMarker>
        <StepNumber index={index} verdict={isChecked ? verdict : "plain"} />
      </LineMarker>

      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span
          className={cn(
            verdict === "error" && cn(ACTIVITY_COLOR.guess.text, "line-through decoration-2"),
          )}
        >
          <LessonRichText text={text} />
        </span>

        {verdict === "error" && (
          <span className={cn(ACTIVITY_COLOR.right.text, "font-medium")}>
            <LessonRichText text={correction} />
          </span>
        )}
      </span>
    </button>
  );
}

export function FindErrorActivity({
  answer,
  content,
  expected,
  labelId,
  onAnswerChange,
  phase,
}: FindErrorProps) {
  const t = useExtracted();
  const { fields } = content;
  const isChecked = phase === "checked";
  const pickedId = answer?.kind === "selection" ? (answer.ids[0] ?? null) : null;
  const errorId = expectedInteraction(expected, "selection")?.ids[0] ?? null;
  const isAiAnswer = fields.author === "ai";
  const interactionState = usePlayerInteractionState();

  function verdictOf(stepId: string): StepVerdict {
    if (stepId === errorId) {
      return "error";
    }

    return isChecked && stepId === pickedId ? "picked" : "plain";
  }

  function toggle(stepId: string) {
    onAnswerChange(stepId === pickedId ? null : { ids: [stepId], kind: "selection" });
  }

  useNumberKeys({
    count: fields.steps.length,
    enabled: !isChecked && interactionState !== "paused",
    onPick: (index) => {
      const step = fields.steps[index];

      if (!step) {
        return false;
      }

      toggle(step.id);
    },
  });

  return (
    <ActivityCanvas className="gap-4" labelId={labelId}>
      <div className="flex flex-col gap-1">
        <ActivityCanvasLabel className="font-medium">
          {isAiAnswer ? t("Someone asked an AI assistant") : t("Problem")}
        </ActivityCanvasLabel>
        <RichTextBlocks
          className="text-base leading-snug [&>p]:font-medium"
          text={fields.problem}
        />
      </div>

      {isAiAnswer && (
        <p
          className="text-muted-foreground flex items-start gap-2 text-sm"
          data-slot="find-error-ai-label"
        >
          <LineMarker>
            <BotIcon aria-hidden="true" className="size-4" />
          </LineMarker>
          {t("The AI's answer. One step is wrong: spot the AI's mistake.")}
        </p>
      )}

      <ol
        aria-label={isAiAnswer ? t("The AI assistant's answer") : t("Worked answer")}
        className="flex flex-col gap-2"
      >
        {fields.steps.map((step, index) => {
          const verdict = verdictOf(step.id);

          return (
            <li key={step.id}>
              <FindErrorStep
                correction={fields.correction}
                index={index}
                isChecked={isChecked}
                isPicked={step.id === pickedId}
                onToggle={() => toggle(step.id)}
                text={step.text}
                verdict={verdict}
              />
            </li>
          );
        })}
      </ol>

      {isChecked && (
        <div className="flex flex-col gap-1.5" data-slot="find-error-why">
          {pickedId !== errorId && (
            <p className="text-sm">
              {t("The wrong step is step {number}.", {
                number: String(fields.steps.findIndex((step) => step.id === errorId) + 1),
              })}
            </p>
          )}

          <p className="text-muted-foreground text-sm leading-relaxed">
            <LessonRichText text={fields.why} />
          </p>
        </div>
      )}

      <ActivityTextAlternative>
        {isAiAnswer
          ? t("An AI assistant's answer in {count} steps. One step is wrong; pick it.", {
              count: String(fields.steps.length),
            })
          : t("A worked answer in {count} steps. One step is wrong; pick it.", {
              count: String(fields.steps.length),
            })}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
