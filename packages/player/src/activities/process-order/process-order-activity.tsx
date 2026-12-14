"use client";

import { CheckedOrder } from "@zoonk/learn/_components/checked-order";
import { SlideIntoPlace } from "@zoonk/learn/_components/slide-into-place";
import { SortableList } from "@zoonk/learn/_components/sortable-list";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  ACTIVITY_CARD_CLASS,
  ActivityCanvas,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { type ActivityRendererProps } from "../activity-renderer";
import { shuffleSteps } from "./process-order-model";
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

  const order = initialOrder(answer, shuffled);
  const byId = new Map(steps.map((step) => [step.id, step]));

  function handleReorder(ids: string[]) {
    onAnswerChange({ ids, kind: "order" });
  }

  if (phase === "explore") {
    return <ExploreSteps labelId={labelId} steps={steps} />;
  }

  const isChecked = phase === "checked";

  function stepFace(id: string) {
    const step = byId.get(id);
    return step ? <StepFace step={step} /> : null;
  }

  return (
    <ActivityCanvas className="gap-2" labelId={labelId}>
      <SlideIntoPlace arrangement={isChecked}>
        {isChecked ? (
          <CheckedOrder
            expected={steps.map((step) => step.id)}
            order={answer?.kind === "order" ? answer.ids : []}
          >
            {stepFace}
          </CheckedOrder>
        ) : (
          <SortableList
            items={order.flatMap((id) => {
              const step = byId.get(id);
              return step ? [{ id, label: step.text }] : [];
            })}
            label={t("Steps, in your order")}
            onReorder={handleReorder}
            renderItem={(item) => stepFace(item.id)}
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
