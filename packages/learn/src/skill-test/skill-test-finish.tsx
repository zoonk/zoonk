"use client";

import { useExtracted } from "next-intl";
import { QuestionActions, QuestionMainAction } from "../_components/question-actions";
import { AnswersSaveError } from "../_components/save-error";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { ClockFace } from "../_components/task-clock";
import { TaskFrame } from "../shell/task-frame";
import { useSkillTestProgress } from "./skill-test-frame";
import { type SentPart, type SkillTestView } from "./skill-test-types";

/** The clock ran out, here or while they were away: the result waits for what they sent last. */
export function SkillTestTimeUp({
  busy,
  exitHref,
  failures,
  isOwed,
  isTimeUp,
  lastSaved,
  onFinish,
  onRetry,
  view,
}: {
  busy: boolean;
  exitHref: string;
  failures: number;
  /** The server hasn't answered yet for what they sent last. */
  isOwed: boolean;
  /** False when everything was answered in time and only the result is left to open. */
  isTimeUp: boolean;
  /** Whether what they did last counts: the part that came too late, or null when it's not known. */
  lastSaved: SentPart | "saved" | null;
  onFinish: () => void;
  onRetry: () => void;
  view: SkillTestView;
}) {
  const t = useExtracted();

  const lines = {
    answer: t({
      description: "Under “Time’s up”: the last answer in a test arrived after its time ended.",
      message: "Your last answer wasn’t saved.",
    }),
    saved: t("Your answers are saved."),
    text: t({
      description:
        "Under “Time’s up”: the last words somebody wrote in a test's text arrived after its time ended. What they wrote before that is saved.",
      message: "Your last changes weren’t saved.",
    }),
  };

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
              disabled={isOwed}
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
          {lastSaved && <StepDetail>{lines[lastSaved]}</StepDetail>}
        </StepHeader>
      </StepCard>
    </TaskFrame>
  );
}
