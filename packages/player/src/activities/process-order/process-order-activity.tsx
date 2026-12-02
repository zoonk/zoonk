"use client";

import { SlideIntoPlace } from "@zoonk/learn/_components/slide-into-place";
import { SortableList, SortedRow } from "@zoonk/learn/_components/sortable-list";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { Check } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  ACTIVITY_CARD_CLASS,
  ACTIVITY_LINE_CLASS,
  ActivityCanvas,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { type ActivityRendererProps } from "../activity-renderer";
import { type StepResult, shuffleSteps, stepResults } from "./process-order-model";
import { ProcessStepIcon } from "./process-step-icon";

type ProcessOrderProps = ActivityRendererProps<"processOrder">;
type ProcessStep = ProcessOrderProps["content"]["fields"]["steps"][number];

function StepFace({ step }: { step: ProcessStep }) {
  return (
    <span className="flex min-w-0 flex-1 items-start gap-3">
      <span className="flex h-8 shrink-0 items-center">
        <ProcessStepIcon icon={step.icon} />
      </span>
      <span className="min-w-0 flex-1 pt-1.5 text-sm leading-snug font-medium">
        <LessonRichText text={step.text} />
      </span>
    </span>
  );
}

/**
 * A step where the lesson puts it. One the learner had there is right; one that had to move shows
 * its place as a correction: the place the learner gave it, crossed out and quiet, then its own.
 */
function CheckedStep({ result, step }: { result: StepResult | undefined; step: ProcessStep }) {
  const t = useExtracted();
  const position = result?.position ?? 0;
  const had = result?.learnerPosition ?? null;
  const isRight = had === position;

  return (
    <SortedRow
      className={
        isRight ? cn(ACTIVITY_LINE_CLASS.right, "bg-success/10") : ACTIVITY_LINE_CLASS.missed
      }
      data-slides={step.id}
      lead={
        isRight ? (
          <Check
            aria-hidden="true"
            className="text-success-text in-data-arrives:animate-draw size-4 [--draw-from:-24]"
          />
        ) : (
          <span
            aria-hidden="true"
            className="relative translate-y-1 text-sm leading-none tabular-nums"
          >
            <span className="text-muted-foreground decoration-destructive-text absolute bottom-full left-1/2 -translate-x-1/2 text-xs leading-none line-through decoration-[1.5px]">
              {had}
            </span>
            <span className="text-success-text font-semibold">{position}</span>
          </span>
        )
      }
    >
      <span className="sr-only">
        {isRight
          ? t("Step {position}, where you had it:", { position: String(position) })
          : t(
              "Step {position}, you had it {had, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}:",
              { had: had ?? 0, position: String(position) },
            )}
      </span>
      <StepFace step={step} />
    </SortedRow>
  );
}

function ExploreSteps({ labelId, steps }: { labelId: string; steps: readonly ProcessStep[] }) {
  return (
    <ActivityCanvas className="gap-2" labelId={labelId}>
      <ol className="flex flex-col gap-2">
        {steps.map((step, index) => (
          <li className={cn(ACTIVITY_CARD_CLASS, "flex gap-3 text-sm leading-snug")} key={step.id}>
            <span className="flex h-8 shrink-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="text-compact bg-foreground text-background flex size-7 shrink-0 items-center justify-center rounded-full font-semibold tabular-nums"
              >
                {index + 1}
              </span>
              <ProcessStepIcon icon={step.icon} />
            </span>

            <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1.5">
              <p className="font-medium">
                <LessonRichText text={step.text} />
              </p>

              {step.why && <p className="text-muted-foreground">{step.why}</p>}
            </div>
          </li>
        ))}
      </ol>
    </ActivityCanvas>
  );
}

function initialOrder(answer: ProcessOrderProps["answer"], shuffled: readonly ProcessStep[]) {
  return answer?.kind === "order" ? answer.ids : shuffled.map((step) => step.id);
}

export function ProcessOrderActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: ProcessOrderProps) {
  const t = useExtracted();
  const { steps } = content.fields;

  const shuffled = shuffleSteps(
    steps,
    `${content.prompt}:${steps.map((step) => step.id).join(",")}`,
  );

  const [order, setOrder] = useState(() => initialOrder(answer, shuffled));
  const byId = new Map(steps.map((step) => [step.id, step]));

  function handleReorder(ids: string[]) {
    setOrder(ids);
    onAnswerChange({ ids, kind: "order" });
  }

  if (phase === "explore") {
    return <ExploreSteps labelId={labelId} steps={steps} />;
  }

  const isChecked = phase === "checked";
  const results = stepResults({ expected: steps.map((step) => step.id), order });

  return (
    <ActivityCanvas className="gap-2" labelId={labelId}>
      <SlideIntoPlace arrangement={isChecked}>
        {isChecked ? (
          <ol className="flex flex-col gap-2">
            {steps.map((step, index) => (
              <CheckedStep key={step.id} result={results[index]} step={step} />
            ))}
          </ol>
        ) : (
          <SortableList
            items={order.flatMap((id) => {
              const step = byId.get(id);
              return step ? [{ id, label: step.text }] : [];
            })}
            label={t("Steps, in your order")}
            onReorder={handleReorder}
            renderItem={(item) => {
              const step = byId.get(item.id);
              return step ? <StepFace step={step} /> : null;
            }}
          />
        )}
      </SlideIntoPlace>

      <p className={cn("text-muted-foreground text-sm", isChecked && "invisible")}>
        {t("Drag the steps into order.")}
      </p>

      <ActivityTextAlternative>
        {t("{count, plural, one {# step} other {# steps}} to put in order.", {
          count: steps.length,
        })}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
