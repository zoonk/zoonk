"use client";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { usePracticeProgress } from "../_sandbox/practice-hints";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import {
  type SolverPicks,
  addPick,
  currentStepIndex,
  firstPicks,
  picksFromFirst,
} from "./step-solver-progress";
import { StepSolverStep, type StepStatus } from "./step-solver-step";

const picksSchema = z.record(z.string(), z.array(z.string()));

type StepSolverProps = ActivityRendererProps<"stepSolver">;

function statusOf(index: number, current: number): StepStatus {
  if (index < current) {
    return "done";
  }

  return index === current ? "current" : "later";
}

export function StepSolverActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: StepSolverProps) {
  const t = useExtracted();
  const { check, fields } = content;

  const [picks, setPicks] = usePracticeState<SolverPicks>("picks", picksSchema, () =>
    answer?.kind === "assignment" ? picksFromFirst(fields.steps, answer.pairs) : {},
  );

  const isChecked = phase === "checked";
  const current = isChecked ? fields.steps.length : currentStepIndex(fields.steps, picks);

  usePracticeProgress(current, Boolean(picks[fields.steps[current]?.id ?? ""]?.length));

  function handlePick(stepId: string, choiceId: string) {
    const next = addPick(picks, stepId, choiceId);
    const pairs = firstPicks(fields.steps, next);
    setPicks(next);

    if (!pairs) {
      onAnswerChange(null);
      return;
    }

    if (check.kind === "numeric") {
      const value = computeActivityValue(content, { output: check.output });
      onAnswerChange(value === null ? null : { kind: "numeric", value });
      return;
    }

    onAnswerChange({ kind: "assignment", pairs });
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
