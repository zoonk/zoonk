"use client";

import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { useExtracted } from "next-intl";
import { AnswersSaveError } from "../_components/save-error";
import { StepCard, StepTitle } from "../_components/step-card";
import { WaitMeter } from "../generation/generation-wait";
import { TaskFrame } from "../shell/task-frame";

const CHECKING_SECONDS = 20;
const PERCENT = 100;

/** The text and the talk being checked: a language test's one wait, after its clock has stopped. */
export function SkillTestChecking({
  exitHref,
  failures,
  onRetry,
}: {
  exitHref: string;
  failures: number;
  onRetry: () => void;
}) {
  const t = useExtracted();
  const failed = failures > 0;

  const value = useAnimatedProgress({
    active: !failed,
    estimatedMs: CHECKING_SECONDS * 1000,
    progress: 0,
    target: PERCENT,
  });

  const title = t({
    description: "While a language test's text and call are being graded.",
    message: "Checking your writing and speaking",
  });

  return (
    <TaskFrame
      exitHref={exitHref}
      exitToApp
      footer={failed && <AnswersSaveError failures={failures} onRetry={onRetry} />}
    >
      <StepCard className="pt-4 lg:pt-10">
        <StepTitle>{title}</StepTitle>
        <WaitMeter
          className="w-full"
          done={false}
          label={title}
          statuses={[failed ? "failed" : "active"]}
          step={null}
          value={value}
          weights={[CHECKING_SECONDS]}
        />
      </StepCard>
    </TaskFrame>
  );
}
