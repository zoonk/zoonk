"use client";

import { type ChallengeCall } from "@zoonk/core/checkpoints/challenge-contract";
import { useExtracted } from "next-intl";
import { PageSectionTitle } from "../_components/page";
import { StepCard } from "../_components/step-card";
import { TaskAsideContent } from "../_components/task-layout";
import { TaskMeta } from "../_components/task-meta";
import { useFormatDuration } from "../_utils/time-format";
import { ChecklistRow, ChecklistRows } from "../language/checklist-rows";
import { useChallengeScreen } from "./challenge-context";
import { IntroHeading, useRematchEyebrow } from "./challenge-intro-parts";

function CallGoals({ call }: { call: ChallengeCall }) {
  const t = useExtracted();

  if (!call.goals) {
    if (!call.topics?.length) {
      return null;
    }

    return (
      <TaskAsideContent className="flex w-full flex-col gap-1">
        <PageSectionTitle className="with-aside:sr-only">
          {t("What you'll practice")}
        </PageSectionTitle>
        <ChecklistRows>
          {call.topics.map((topic) => (
            <ChecklistRow key={topic} done={false}>
              {topic}
            </ChecklistRow>
          ))}
        </ChecklistRows>
      </TaskAsideContent>
    );
  }

  return (
    <TaskAsideContent className="flex w-full flex-col gap-1">
      <PageSectionTitle className="with-aside:sr-only">{t("Call goals")}</PageSectionTitle>
      <ChecklistRows>
        {call.goals.map((goal) => (
          <ChecklistRow
            description={goal.description}
            done={false}
            key={goal.label}
            lang={call.targetLanguage}
          >
            {goal.label}
          </ChecklistRow>
        ))}
      </ChecklistRows>
    </TaskAsideContent>
  );
}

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
          call.goals &&
            t("{count, plural, one {# goal} other {# goals}}", { count: call.goals.length }),
          !weekly &&
            challenge.passMark !== null &&
            t("{count, plural, one {# goal to win} other {# goals to win}}", {
              count: challenge.passMark,
            }),
        ]}
        reward={challenge.reward.brainPower}
      />

      <CallGoals call={call} />
    </StepCard>
  );
}

export function WonCallIntro() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const { result } = challenge;

  return (
    <StepCard>
      {challenge.kind === "weekly" ? (
        <IntroHeading
          eyebrow={t("Conversation")}
          title={challenge.call?.title ?? challenge.title}
        />
      ) : (
        <IntroHeading
          title={t({
            description: "The learner passed this challenge, not just finished it.",
            message: "Challenge passed",
          })}
        />
      )}

      {result && (
        <TaskMeta
          className="text-sm leading-6"
          facts={[
            t(
              "{correct, plural, =0 {# of {total} goals} one {# of {total} goals} other {# of {total} goals}}",
              { correct: result.correct, total: String(result.total) },
            ),
          ]}
        />
      )}
    </StepCard>
  );
}
