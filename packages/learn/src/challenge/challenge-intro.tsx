"use client";

import { isTricksterDuel } from "@zoonk/core/sessions/brain-power";
import { useExtracted } from "next-intl";
import { StepCard } from "../_components/step-card";
import { useQuestionCount } from "../_components/stop-copy";
import { TaskAsideContent } from "../_components/task-layout";
import { TaskMeta } from "../_components/task-meta";
import { useChallengeName } from "../checkpoints/checkpoint-labels";
import { type TaskFrameAside } from "../shell/task-frame";
import { CallIntro, WonCallIntro } from "./challenge-call-intro";
import { useChallengeScreen } from "./challenge-context";
import { IntroHeading } from "./challenge-intro-parts";
import { ChallengeTopics, useTopicsTitle } from "./challenge-topics";

export function useIsDuelIntro(): boolean {
  const { challenge } = useChallengeScreen();
  return !challenge.call && isTricksterDuel(challenge);
}

function QuestionsIntro() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const name = useChallengeName(challenge);
  const questions = useQuestionCount();

  return (
    <StepCard>
      <IntroHeading detail={t("Questions on what you studied.")} title={name} />

      <TaskMeta
        facts={[
          challenge.questions !== null && challenge.questions > 0 && questions(challenge.questions),
        ]}
        reward={challenge.reward.brainPower}
      />

      <TaskAsideContent className="w-full">
        <ChallengeTopics />
      </TaskAsideContent>
    </StepCard>
  );
}

/**
 * The route's skeleton draws one before knowing which challenge it is; an intro with nothing to
 * list drops it rather than keep an empty rail on screen.
 */
export function useChallengeIntroAside(): TaskFrameAside | null {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const callGoals = challenge.call?.goals && challenge.status !== "done";

  const hasTopics = challenge.call?.topics?.length && challenge.status !== "done";
  const previewTitle = hasTopics ? t("What you’ll practice") : null;
  const title = useTopicsTitle() ?? (callGoals ? t("Call goals") : previewTitle);

  return title ? { label: title, title } : null;
}

export function ChallengeIntro() {
  const { challenge } = useChallengeScreen();

  if (challenge.call) {
    return challenge.status === "done" ? <WonCallIntro /> : <CallIntro call={challenge.call} />;
  }

  return <QuestionsIntro />;
}
