"use client";

import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { type InstrumentChoice } from "@zoonk/core/goals/instrument-choice-contract";
import { type OnboardingGuide } from "@zoonk/core/view-models/onboarding/onboarding-guide-contract";
import {
  BookOpenIcon,
  ClockIcon,
  MapIcon,
  PlayIcon,
  SlidersHorizontalIcon,
  TargetIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { PageSectionTitle } from "../_components/page";
import { useFormatDuration } from "../_utils/time-format";
import { useBuddyName } from "../buddies/use-buddy-name";
import { BuddySays, useOnboardingBuddy } from "./buddy-says";
import { type GuideStepRow, GuideSteps } from "./guide-steps";
import { InstrumentMark } from "./instrument-mark";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "./onboarding-frame";
import { usePersonalizeDetail } from "./personalize-detail";

type GuideStepKey = OnboardingGuide["steps"][number]["key"];

function readState(guide: OnboardingGuide, key: GuideStepKey) {
  return guide.steps.find((step) => step.key === key)?.state ?? "todo";
}

/** Nothing is written before it can be tried: it's ready, or a limit answers the try. */
function hasNoWait({ lesson }: OnboardingGuide): boolean {
  return lesson.state === "ready" || lesson.hold !== null;
}

function useLessonRow(guide: OnboardingGuide): Pick<GuideStepRow, "detail" | "icon"> {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { hold, preparationMinutes, state, title } = guide.lesson;

  if (hold) {
    return { detail: title, icon: BookOpenIcon };
  }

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

function useSentence({ guide, kind }: { guide: OnboardingGuide; kind: GoalView["kind"] }): string {
  const t = useExtracted();
  const name = useBuddyName(useOnboardingBuddy());

  // Their own words said it all, so no answer of theirs is still to come.
  if (!guide.steps.some((step) => step.key === "personalize")) {
    return hasNoWait(guide)
      ? t("Try your first lesson to see how it works.")
      : t("Only your first lesson takes a while.");
  }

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
      title: t({
        description:
          "[mission-step] The step of the first mission that asks the optional questions shaping the plan.",
        id: "personalizeStep",
        message: "Personalize",
      }),
    },
    { ...lesson, key: "lesson", state: readState(guide, "lesson"), title: t("Lesson 1") },
    { icon: MapIcon, key: "plan", state: readState(guide, "plan"), title: t("See your plan") },
  ];

  const asked = steps.filter((step) => guide.steps.some(({ key }) => key === step.key));

  return guide.firstGoal
    ? asked
    : asked.filter((step) => step.key === "personalize" || step.key === "lesson");
}

export type GoalOverviewPress = "lesson" | "personalize";

/**
 * After a goal is read: the first mission's steps for a first goal, and for a later one its own two.
 * Personalize is the main action; lesson 1 waits or plays from the quiet one above it. Required
 * questions left have no way around them: Continue asks them. With nothing to ask, lesson 1 is
 * the one action.
 */
export function GoalOverview({
  bar,
  children,
  guide,
  instrument = null,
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
  /** What the goal plays, drawn above its name. */
  instrument?: InstrumentChoice | null;
  kind: GoalView["kind"];
  onPress: (press: GoalOverviewPress) => void;
  /** The press on its way, while it's saved. */
  pressed: GoalOverviewPress | null;
  title: string;
  /** Nothing can be pressed, such as while the goal can't start. */
  waits?: boolean;
}) {
  const t = useExtracted();
  const missionId = useId();
  const sentence = useSentence({ guide, kind });
  const steps = useOverviewSteps(guide);
  const ready = hasNoWait(guide);
  const disabled = waits || pressed !== null;
  const requiredLeft = readState(guide, "goal") !== "done";
  const asksAnything = requiredLeft || readState(guide, "personalize") === "current";
  const lessonLabel = ready ? t("Play lesson 1") : t("Wait for lesson 1");

  return (
    <OnboardingColumn
      bar={
        bar ?? (
          <OnboardingActions>
            {asksAnything && !requiredLeft && (
              <OnboardingSecondaryButton
                busy={pressed === "lesson"}
                disabled={disabled}
                icon={ready ? <PlayIcon aria-hidden="true" /> : undefined}
                onClick={() => onPress("lesson")}
              >
                {lessonLabel}
              </OnboardingSecondaryButton>
            )}
            <OnboardingPrimaryButton
              busy={pressed === (asksAnything ? "personalize" : "lesson")}
              disabled={disabled}
              onClick={() => onPress(asksAnything ? "personalize" : "lesson")}
            >
              {requiredLeft && t("Continue")}
              {!requiredLeft &&
                asksAnything &&
                t({
                  description:
                    "[personalize] The button that asks the optional questions shaping the plan. Verb.",
                  message: "Personalize",
                })}
              {!asksAnything && lessonLabel}
            </OnboardingPrimaryButton>
          </OnboardingActions>
        )
      }
    >
      <OnboardingHeading>
        {instrument && <InstrumentMark className="size-8" instrument={instrument} />}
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
