"use client";

import { type ChallengeCall } from "@zoonk/core/checkpoints/challenge-contract";
import { useExtracted } from "next-intl";
import { StepCard } from "../_components/step-card";
import { TaskMeta } from "../_components/task-meta";
import { useFormatDuration } from "../_utils/time-format";
import { useChallengeScreen } from "./challenge-context";
import { IntroHeading, useRematchEyebrow } from "./challenge-intro-parts";

export function CallIntro({ call }: { call: ChallengeCall }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { challenge } = useChallengeScreen();
  const rematch = useRematchEyebrow();
  const weekly = challenge.kind === "weekly";
  const eyebrow = weekly ? t("Conversation") : rematch;

  return (
    <StepCard>
      <IntroHeading
        detail={t({
          description:
            'A call in the language the learner studies. "Get your point across" means make yourself understood.',
          message: "A live call where you get your point across. Speak or type.",
        })}
        eyebrow={eyebrow}
        title={call.title ?? t("The unit’s call")}
      />

      <TaskMeta
        facts={[
          t("{time} · Level {level}", { level: call.level, time: formatDuration(call.minutes) }),
        ]}
        reward={challenge.reward.brainPower}
      />
    </StepCard>
  );
}

export function WonCallIntro() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();

  return (
    <StepCard>
      <IntroHeading eyebrow={t("Conversation")} title={challenge.call?.title ?? challenge.title} />
    </StepCard>
  );
}
