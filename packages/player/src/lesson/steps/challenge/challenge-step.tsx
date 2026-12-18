"use client";

import { useLayoutEffect } from "react";
import { getChallengeScreenIn, pickChallengeChoice } from "../../_utils/challenge-progress";
import { LESSON_CONTENT_ID } from "../../_utils/lesson-focus";
import { useLessonPlayer } from "../../lesson-player-context";
import { type LessonStepViewProps, type StepOf } from "../lesson-step-view-props";
import { ChallengeDecide } from "./challenge-decide";
import { ChallengeEnding } from "./challenge-ending";
import { ChallengeIntro } from "./challenge-intro";
import { ChallengeResult } from "./challenge-result";
import { useChallengeNames } from "./use-challenge-names";

/** A case's screens replace each other inside one lesson screen, which scrolls to its top only when it mounts. */
function FromTop({ children }: { children: React.ReactNode }) {
  useLayoutEffect(() => {
    document.querySelector(`#${LESSON_CONTENT_ID}`)?.scrollTo({ top: 0 });
  }, []);

  return children;
}

export function ChallengeStepView({
  isLocked,
  onAnswer,
  step,
}: LessonStepViewProps<StepOf<"challenge">>) {
  const { state } = useLessonPlayer();
  const view = (state.revealed[step.id] ?? 0) - state.challengeBack;

  return (
    <FromTop key={view}>
      <ChallengeScreenView isLocked={isLocked} onAnswer={onAnswer} step={step} />
    </FromTop>
  );
}

function ChallengeScreenView({
  isLocked,
  onAnswer,
  step,
}: Pick<LessonStepViewProps<StepOf<"challenge">>, "isLocked" | "onAnswer" | "step">) {
  const { state } = useLessonPlayer();
  const names = useChallengeNames(step.content.team);
  const screen = getChallengeScreenIn(state, step);
  const { content } = step;

  if (screen.stage === "intro") {
    return <ChallengeIntro content={content} names={names} />;
  }

  if (screen.stage === "result") {
    return <ChallengeResult content={content} names={names} screen={screen} />;
  }

  if (screen.stage === "ending") {
    return <ChallengeEnding names={names} screen={screen} />;
  }

  return (
    <ChallengeDecide
      content={content}
      isLocked={isLocked}
      names={names}
      onPick={(choiceId) =>
        onAnswer(pickChallengeChoice({ choiceId, confirmed: screen.confirmed }))
      }
      screen={screen}
    />
  );
}
