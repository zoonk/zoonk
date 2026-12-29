"use client";

import { useExtracted } from "next-intl";
import { QuestionActions, QuestionMainAction } from "../_components/question-actions";
import { AnswersSaveError } from "../_components/save-error";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { ClockFace } from "../_components/task-clock";
import { TaskFrame } from "../shell/task-frame";
import { useSkillTestProgress } from "./skill-test-frame";
import { type SkillTestView } from "./skill-test-types";

/** The clock ran out, here or while they were away: the result waits for what they sent last. */
export function SkillTestTimeUp({
  busy,
  exitHref,
  failures,
  isSaved,
  isTimeUp,
  onFinish,
  onRetry,
  view,
}: {
  busy: boolean;
  exitHref: string;
  failures: number;
  /** False until the server has what they sent last. */
  isSaved: boolean;
  /** False when everything was answered in time and only the result is left to open. */
  isTimeUp: boolean;
  onFinish: () => void;
  onRetry: () => void;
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
          {failures > 0 && !busy && <AnswersSaveError failures={failures} onRetry={onRetry} />}
          <QuestionActions>
            <QuestionMainAction
              action="seeResult"
              busy={busy}
              disabled={!isSaved}
              onPress={onFinish}
            />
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
          {isSaved && <StepDetail>{t("Your answers are saved.")}</StepDetail>}
        </StepHeader>
      </StepCard>
    </TaskFrame>
  );
}
