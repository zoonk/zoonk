"use client";

import { isTricksterDuel } from "@zoonk/core/sessions/brain-power";
import { useExtracted } from "next-intl";
import { StepCard } from "../_components/step-card";
import { TaskAsideContent } from "../_components/task-layout";
import { TaskMeta } from "../_components/task-meta";
import { useChallengeName } from "../checkpoints/checkpoint-labels";
import { MockIntro } from "../mock/mock-intro";
import { type TaskFrameAside } from "../shell/task-frame";
import { CallIntro, WonCallIntro } from "./challenge-call-intro";
import { useChallengeScreen } from "./challenge-context";
import { IntroHeading, useQuestionsFact } from "./challenge-intro-parts";
import { ChallengeTopics, useTopicsTitle } from "./challenge-topics";

/** A fight against the Trickster, which draws its own screen; a call, a mock and a plain set don't. */
export function useIsDuelIntro(): boolean {
  const { challenge } = useChallengeScreen();
  return !challenge.mock && !challenge.call && isTricksterDuel(challenge);
}

/** A set of questions with no duel: what it asks, how many and what it gives. */
function QuestionsIntro() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const name = useChallengeName(challenge);
  const questions = useQuestionsFact();

  return (
    <StepCard>
      <IntroHeading detail={t("Questions on what you studied this week.")} title={name} />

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

  const title = useTopicsTitle() ?? (callGoals ? t("What to get across") : null);

  return title ? { label: title, title } : null;
}

export function ChallengeIntro() {
  const { challenge } = useChallengeScreen();

  if (challenge.mock) {
    return <MockIntro />;
  }

  if (challenge.call) {
    return challenge.status === "done" ? <WonCallIntro /> : <CallIntro call={challenge.call} />;
  }

  return <QuestionsIntro />;
}
