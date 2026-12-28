"use client";

import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { useExtracted } from "next-intl";
import { QuestionActions, QuestionMainAction } from "../_components/question-actions";
import { AnswersSaveError } from "../_components/save-error";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { ClockFace } from "../_components/task-clock";
import { WaitMeter } from "../generation/generation-wait";
import { TaskFrame } from "../shell/task-frame";
import { useSkillTestProgress } from "./skill-test-frame";
import { type SkillTestView } from "./skill-test-types";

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

/** The clock ran out, here or while they were away: everything saved is in, and the result waits. */
export function SkillTestTimeUp({
  busy,
  exitHref,
  failures,
  isTimeUp,
  onFinish,
  view,
}: {
  busy: boolean;
  exitHref: string;
  failures: number;
  /** False when everything was answered in time and only the result is left to open. */
  isTimeUp: boolean;
  onFinish: () => void;
  view: SkillTestView;
}) {
  const t = useExtracted();
  const progress = useSkillTestProgress(view, { isComplete: !isTimeUp });

  return (
    <TaskFrame
      exitHref={exitHref}
      exitToApp
      footer={
        <>
          {failures > 0 && !busy && <AnswersSaveError failures={failures} onRetry={onFinish} />}
          <QuestionActions>
            <QuestionMainAction action="seeResult" busy={busy} onPress={onFinish} />
          </QuestionActions>
        </>
      }
      headerTitle={isTimeUp && <ClockFace ms={0} />}
      progress={progress}
    >
      <StepCard className="pt-4 lg:pt-10">
        <StepHeader className="gap-2">
          <StepTitle>
            {isTimeUp
              ? t({ description: "A test's clock reached zero.", message: "Time’s up" })
              : t({
                  description: "Somebody answered everything in a test.",
                  message: "That’s everything",
                })}
          </StepTitle>
          <StepDetail>{t("Your answers are saved.")}</StepDetail>
        </StepHeader>
      </StepCard>
    </TaskFrame>
  );
}
