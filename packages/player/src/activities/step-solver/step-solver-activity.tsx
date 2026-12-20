"use client";
import { solverPicksSchema } from "@zoonk/core/library/activities/activity-answer-schema";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { useExtracted } from "next-intl";
import { useLayoutEffect } from "react";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { usePracticeProgress } from "../_sandbox/practice-hints";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { addPick, currentStepIndex, firstPicks, picksFromFirst } from "./step-solver-progress";
import { StepSolverStep, type StepStatus } from "./step-solver-step";

type StepSolverProps = ActivityRendererProps<"stepSolver">;

function statusOf(index: number, current: number): StepStatus {
  if (index < current) {
    return "done";
  }

  return index === current ? "current" : "later";
}

export function StepSolverActivity(props: StepSolverProps) {
  if (props.preview) {
    return <RichTextBlocks text={props.content.fields.problem} />;
  }

  return <Exercise {...props} />;
}

function Exercise({ answer, content, labelId, onAnswerChange, phase }: StepSolverProps) {
  const t = useExtracted();
  const { check, fields } = content;

  const [picks, setPicks] = usePracticeState("picks", solverPicksSchema, () => {
    if (answer?.kind === "assignment") {
      return picksFromFirst(fields.steps, answer.pairs);
    }

    return answer?.kind === "numeric" ? (answer.operations ?? {}) : {};
  });

  const isChecked = phase === "checked";
  const current = currentStepIndex(fields.steps, picks);
  const target = check.kind === "numeric" ? (check.output ?? fields.steps.at(-1)?.id) : undefined;

  useLayoutEffect(() => {
    if (
      phase === "answering" &&
      answer?.kind === "numeric" &&
      !answer.operations &&
      Object.keys(picks).length > 0
    ) {
      onAnswerChange({ ...answer, operations: picks });
    }
  }, [answer, onAnswerChange, phase, picks]);

  usePracticeProgress(current, Boolean(picks[fields.steps[current]?.id ?? ""]?.length));

  function handlePick(stepId: string, choiceId: string) {
    const next = addPick(picks, stepId, choiceId);
    setPicks(next);

    if (check.kind === "numeric") {
      if (answer?.kind === "numeric") {
        onAnswerChange({ ...answer, operations: next });
      }

      return;
    }

    const pairs = firstPicks(fields.steps, next);
    onAnswerChange(pairs ? { kind: "assignment", pairs } : null);
  }

  return (
    <ActivityCanvas className="gap-4" labelId={labelId}>
      <RichTextBlocks className="text-base leading-snug [&>p]:font-medium" text={fields.problem} />

      <ol aria-label={t("Steps")} className="flex flex-col gap-5">
        {fields.steps.map((step, index) => (
          <StepSolverStep
            index={index}
            isChecked={isChecked}
            key={step.id}
            onPick={(choiceId) => handlePick(step.id, choiceId)}
            picks={picks[step.id] ?? []}
            showWork={isChecked || target !== step.id}
            status={statusOf(index, current)}
            step={step}
          />
        ))}
      </ol>

      <ActivityTextAlternative>
        {t("Step {current} of {total}.", {
          current: String(Math.min(current + 1, fields.steps.length)),
          total: String(fields.steps.length),
        })}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
