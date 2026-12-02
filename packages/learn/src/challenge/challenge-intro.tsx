"use client";

import { useExtracted } from "next-intl";
import { StepCard } from "../_components/step-card";
import { TaskAsideContent } from "../_components/task-layout";
import { TaskMeta } from "../_components/task-meta";
import { TricksterArt } from "../checkpoints/trickster-art";
import { MockIntro } from "../mock/mock-intro";
import { type TaskFrameAside } from "../shell/task-frame";
import { CallIntro, WonCallIntro } from "./challenge-call-intro";
import { useChallengeScreen } from "./challenge-context";
import { IntroHeading, useQuestionsFact, useRematchEyebrow } from "./challenge-intro-parts";
import { useChallengeWhen } from "./challenge-labels";
import { ChallengeTopics, DuelTopics, useTopicsTitle } from "./challenge-topics";

function useTricksterDetail(): string {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const { passMark, questions } = challenge;
  const sized = Boolean(questions && passMark);

  if (challenge.recordings !== 0) {
    return sized
      ? t(
          "{count, plural, one {# question on a recording, played as in the exam. Get {passMark} right to win.} other {# questions on recordings, played as in the exam. Get {passMark} right to win.}}",
          { count: questions ?? 0, passMark: String(passMark) },
        )
      : t("Questions on recordings, played as in the exam.");
  }

  return sized
    ? t(
        "{count, plural, one {# question on what you just learned. Get {passMark} right to win.} other {# questions on what you just learned. Get {passMark} right to win.}}",
        { count: questions ?? 0, passMark: String(passMark) },
      )
    : t("Questions on what you just learned.");
}

function TricksterIntro() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const eyebrow = useRematchEyebrow();
  const detail = useTricksterDetail();

  return (
    <StepCard>
      <TricksterArt reaction={{ act: "sly" }} />
      <IntroHeading detail={detail} eyebrow={eyebrow} title={t("Beat the Trickster")} />
      <TaskMeta facts={[]} reward={challenge.reward.brainPower} />
      <DuelTopics />
    </StepCard>
  );
}

function WonIntro() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const { result } = challenge;

  return (
    <StepCard>
      <TricksterArt cracks={2} outcome="won" />
      <IntroHeading title={t("You beat the Trickster!")} />

      {result && (
        <TaskMeta
          className="text-sm leading-6"
          facts={[
            t(
              "{correct, plural, =0 {# of {total} right} one {# of {total} right} other {# of {total} right}}",
              { correct: result.correct, total: String(result.total) },
            ),
          ]}
        />
      )}

      <TaskAsideContent className="w-full">
        <ChallengeTopics />
      </TaskAsideContent>
    </StepCard>
  );
}

function WeeklyIntro() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const when = useChallengeWhen(challenge);
  const questions = useQuestionsFact();

  return (
    <StepCard>
      <IntroHeading
        detail={t("Questions on what you studied this week.")}
        title={t("Weekly challenge")}
      />

      <TaskMeta
        facts={[
          challenge.startTime && when,
          challenge.questions !== null && challenge.questions > 0 && questions(challenge.questions),
        ]}
        reward={challenge.reward.brainPower}
      />

      <DuelTopics />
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

  const won = challenge.status === "done";

  if (challenge.call) {
    return won ? <WonCallIntro /> : <CallIntro call={challenge.call} />;
  }

  if (challenge.kind === "weekly") {
    return <WeeklyIntro />;
  }

  return won ? <WonIntro /> : <TricksterIntro />;
}
