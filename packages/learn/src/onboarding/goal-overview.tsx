"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { type OnboardingGuide } from "@zoonk/core/view-models/onboarding/onboarding-guide-contract";
import { ClockIcon, MapIcon, PlayIcon, SlidersHorizontalIcon, TargetIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { PageSectionTitle } from "../_components/page";
import { useFormatDuration } from "../_utils/time-format";
import { useBuddyName } from "../buddies/use-buddy-name";
import { BuddySays, useOnboardingBuddy } from "./buddy-says";
import { type GuideStepRow, GuideSteps } from "./guide-steps";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "./onboarding-frame";

type GuideStepKey = OnboardingGuide["steps"][number]["key"];

function readState(guide: OnboardingGuide, key: GuideStepKey) {
  return guide.steps.find((step) => step.key === key)?.state ?? "todo";
}

/** How much Personalize asks: the plan's own questions and a language's level test, never About you's. */
function usePersonalizeDetail(): (guide: OnboardingGuide) => string {
  const t = useExtracted();

  return ({ planQuestions, testMinutes }) => {
    if (testMinutes !== null && planQuestions > 0) {
      return t(
        "{count, plural, one {# question and a short test} other {# questions and a short test}} · Optional",
        { count: planQuestions },
      );
    }

    if (testMinutes !== null) {
      return t("A short test · Optional");
    }

    return planQuestions > 0
      ? t("{count, plural, one {# question} other {# questions}} · Optional", {
          count: planQuestions,
        })
      : t("About you · Optional");
  };
}

function useLessonRow(guide: OnboardingGuide): Pick<GuideStepRow, "detail" | "icon"> {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { preparationMinutes, state, title } = guide.lesson;

  if (state === "ready" || state === "done") {
    return { detail: title, icon: PlayIcon };
  }

  return {
    detail:
      preparationMinutes === null
        ? null
        : t("About {time} to prepare", { time: formatDuration(preparationMinutes) }),
    icon: ClockIcon,
  };
}

function useSentence(kind: GoalPathView["kind"]): string {
  const t = useExtracted();
  const name = useBuddyName(useOnboardingBuddy());

  switch (kind) {
    case "exam":
      return t(
        "I’m {name}, and I’ll use your answers to choose lessons that fit what you need to practice.",
        { name },
      );
    case "language":
      return t(
        "I’m {name}, and I’ll use your answers to choose lessons that fit what you can already say.",
        { name },
      );
    case "explain":
    case "learn":
      return t("I’m {name}, and I’ll use your answers to choose lessons that fit what you know.", {
        name,
      });
    default:
      return kind satisfies never;
  }
}

/** The first mission's four steps, or a later goal's two: Personalize and lesson 1. */
function useOverviewSteps(guide: OnboardingGuide): GuideStepRow[] {
  const t = useExtracted();
  const personalizeDetail = usePersonalizeDetail();
  const lesson = useLessonRow(guide);
  const answers = guide.goalAnswers.join(", ");

  const steps: GuideStepRow[] = [
    {
      icon: TargetIcon,
      key: "goal",
      state: readState(guide, "goal"),
      title: answers ? t("Set a goal · {answers}", { answers }) : t("Set a goal"),
    },
    {
      detail: personalizeDetail(guide),
      icon: SlidersHorizontalIcon,
      key: "personalize",
      state: readState(guide, "personalize"),
      title: t("Personalize"),
    },
    { ...lesson, key: "lesson", state: readState(guide, "lesson"), title: t("Lesson 1") },
    {
      detail: t("What to study next"),
      icon: MapIcon,
      key: "plan",
      state: readState(guide, "plan"),
      title: t("See your plan"),
    },
  ];

  return guide.firstGoal
    ? steps
    : steps.filter((step) => step.key === "personalize" || step.key === "lesson");
}

export type GoalOverviewPress = "lesson" | "personalize";

/**
 * After a goal is read: the first mission's steps for a first goal, and for a later one its own two.
 * Personalize is the main action; lesson 1 waits or plays from the quiet one above it.
 */
export function GoalOverview({
  bar,
  children,
  guide,
  kind,
  onPress,
  pressed,
  title,
  waits = false,
}: {
  /** Replaces the actions, such as a limit that stops the goal from starting. */
  bar?: React.ReactNode;
  /** Said under the steps, such as why the goal couldn't start. */
  children?: React.ReactNode;
  guide: OnboardingGuide;
  kind: GoalPathView["kind"];
  onPress: (press: GoalOverviewPress) => void;
  /** The press on its way, while it's saved. */
  pressed: GoalOverviewPress | null;
  title: string;
  /** Nothing can be pressed, such as while the goal can't start. */
  waits?: boolean;
}) {
  const t = useExtracted();
  const missionId = useId();
  const sentence = useSentence(kind);
  const steps = useOverviewSteps(guide);
  const ready = guide.lesson.state === "ready";
  const disabled = waits || pressed !== null;

  return (
    <OnboardingColumn
      bar={
        bar ?? (
          <OnboardingActions>
            <OnboardingSecondaryButton
              busy={pressed === "lesson"}
              disabled={disabled}
              icon={ready ? <PlayIcon aria-hidden="true" /> : undefined}
              onClick={() => onPress("lesson")}
            >
              {ready ? t("Play lesson 1") : t("Wait for lesson 1")}
            </OnboardingSecondaryButton>
            <OnboardingPrimaryButton
              busy={pressed === "personalize"}
              disabled={disabled}
              onClick={() => onPress("personalize")}
            >
              {t("Personalize")}
            </OnboardingPrimaryButton>
          </OnboardingActions>
        )
      }
    >
      <OnboardingHeading>
        <OnboardingTitle>{title}</OnboardingTitle>
        {guide.firstGoal && <BuddySays>{sentence}</BuddySays>}
      </OnboardingHeading>

      <section
        aria-labelledby={guide.firstGoal ? missionId : undefined}
        className="flex flex-col gap-3"
      >
        {guide.firstGoal && (
          <PageSectionTitle id={missionId}>{t("Your first mission")}</PageSectionTitle>
        )}
        <GuideSteps steps={steps} />
      </section>

      {children}
    </OnboardingColumn>
  );
}
