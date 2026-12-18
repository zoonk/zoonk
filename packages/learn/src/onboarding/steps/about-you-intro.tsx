"use client";

import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { AccessibilityIcon, BriefcaseIcon, HeadphonesIcon, type LucideIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "../../_components/list-group";
import { BuddySays } from "../buddy-says";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../onboarding-frame";

type ProfileQuestionId = ProfileQuestionView["id"];

type AboutYouTopic = "enjoy" | "learn" | "work";

const TOPIC: Readonly<Record<ProfileQuestionId, AboutYouTopic | null>> = {
  activities: "enjoy",
  addressForm: null,
  conditions: "learn",
  learningSupport: "learn",
  listen: "enjoy",
  play: "enjoy",
  read: "enjoy",
  studies: "work",
  tools: "work",
  watch: "enjoy",
  work: "work",
};

const TOPIC_ICON: Readonly<Record<AboutYouTopic, LucideIcon>> = {
  enjoy: HeadphonesIcon,
  learn: AccessibilityIcon,
  work: BriefcaseIcon,
};

const TOPICS: readonly AboutYouTopic[] = ["work", "enjoy", "learn"];

function useTopicName(): (topic: AboutYouTopic) => string {
  const t = useExtracted();

  return (topic) => {
    switch (topic) {
      case "enjoy":
        return t("What you enjoy");
      case "learn":
        return t("What helps you learn");
      case "work":
        return t("Work and studies");
      default:
        return topic satisfies never;
    }
  };
}

/**
 * Before the questions about the learner: how many are left, what they're about and why, answered
 * now or later from Settings, which keeps them.
 */
export function AboutYouIntro({
  count,
  onAnswerNow,
  onLater,
  pending,
  questions,
}: {
  count: number;
  onAnswerNow: () => void;
  onLater: () => void;
  pending: boolean;
  questions: readonly ProfileQuestionId[];
}) {
  const t = useExtracted();
  const format = useFormatter();
  const topicName = useTopicName();
  const asked = new Set(questions.map((question) => TOPIC[question]));
  const topics = TOPICS.filter((topic) => asked.has(topic));

  return (
    <OnboardingColumn
      bar={
        <OnboardingActions>
          <OnboardingSecondaryButton disabled={pending} onClick={onLater}>
            {t({
              description:
                "Puts off the questions about the learner: Settings keeps them, to answer any time.",
              message: "Later, in Settings",
            })}
          </OnboardingSecondaryButton>
          {/* Opening the questions writes nothing, so it never waits for an answer still saving. */}
          <OnboardingPrimaryButton onClick={onAnswerNow}>{t("Answer now")}</OnboardingPrimaryButton>
        </OnboardingActions>
      }
    >
      <OnboardingHeading>
        <OnboardingTitle>{t("About you")}</OnboardingTitle>
        <BuddySays>{t("Tell me about yourself so I can use examples you’ll recognize.")}</BuddySays>
      </OnboardingHeading>

      <p className="flex flex-col gap-1">
        <BigQuantity className="text-7xl leading-none">{format.number(count)}</BigQuantity>
        <span className="text-muted-foreground text-base">
          {t({
            description:
              'Under the big number of About-you questions, such as "10" then "optional questions": the number is already shown, so leave it out.',
            message: "{count, plural, one {optional question} other {optional questions}}",
            values: { count },
          })}
        </span>
      </p>

      {topics.length > 0 && (
        <ListGroup>
          {topics.map((topic) => {
            const Icon = TOPIC_ICON[topic];

            return (
              <ListRow key={topic}>
                <ListRowIcon>
                  <Icon />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle className="text-base">{topicName(topic)}</ListRowTitle>
                </ListRowContent>
              </ListRow>
            );
          })}
        </ListGroup>
      )}
    </OnboardingColumn>
  );
}
