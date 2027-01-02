"use client";

import { useExtracted } from "next-intl";
import { useState } from "react";
import { ProgressRing } from "../_components/progress-ring";
import { StatusRegion } from "../_components/status-region";
import { StepDots } from "../_components/step-dots";
import { useFormatDuration } from "../_utils/time-format";
import { usePressGuard } from "../_utils/use-press-guard";
import { BuddyArt } from "../buddies/buddy-art";
import { useOnboardingBuddy } from "../onboarding/buddy-says";
import { type GuideStepRow } from "../onboarding/guide-steps";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../onboarding/onboarding-frame";
import { BeatPicture, type StoryFacts } from "./beat-picture";
import { useBeatWords } from "./beats";
import { type Story } from "./use-story";

/** As tall as the Trickster it faces. */
const DUELIST = "[--buddy-height:10.5em]";

/** On a screen too short for all of it, the next one starts on its drawing, not where the last was left. */
function bringIntoView(part: HTMLElement | null) {
  part?.scrollIntoView({ block: "nearest" });
}

/** What the learner waits for while the story is told: lesson 1, or their plan. */
export type StoryWait = {
  /** What takes the main button once there's something to open; null until then. */
  action: React.ReactNode;
  /** About how long is left; null past the usual time. */
  minutes: number | null;
  /** The one thing being written, or ready to open. */
  step: Pick<GuideStepRow, "icon" | "share" | "title">;
};

function WaitLine({
  wait: {
    action,
    minutes,
    step: { icon: Icon, share = 0, title },
  },
}: {
  wait: StoryWait;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return (
    <p className="flex min-w-0 items-center gap-2.5 text-sm">
      {action ? (
        <span
          aria-hidden="true"
          className="animate-settle text-success-text ring-success flex size-7 shrink-0 items-center justify-center rounded-full ring-2 ring-inset"
        >
          <Icon className="size-3.5" />
        </span>
      ) : (
        <ProgressRing className="size-7" moving={minutes === null} share={share} strokeWidth={12} />
      )}
      <span className="min-w-0 truncate">
        <span className="font-medium">{title}</span>
        {!action && minutes !== null && (
          <span className="text-muted-foreground ms-2">
            {t({
              description: "How long is left of a short wait, such as about 2 min.",
              message: "about {time}",
              values: { time: formatDuration(minutes) },
            })}
          </span>
        )}
      </span>
    </p>
  );
}

/**
 * What a plan comes with, one thing a screen: a drawing, what the learner gets and a line on what it
 * means. Nothing asks them anything or moves on by itself. Told over a wait, what they wait for takes
 * the main button once it's ready.
 */
export function HowItWorks({
  facts,
  story,
  wait = null,
}: {
  facts: StoryFacts;
  story: Story;
  wait?: StoryWait | null;
}) {
  const t = useExtracted();
  const buddy = useOnboardingBuddy();
  const pressGuard = usePressGuard(wait?.action ? "ready" : "waiting", { arrives: true });
  const [hasPressed, setHasPressed] = useState(false);
  const { beat, isOver } = story;
  const { text, title } = useBeatWords()[beat];

  const press = () => {
    setHasPressed(true);
    story.press();
  };

  return (
    <OnboardingColumn
      bar={
        <div className="contents" {...pressGuard}>
          <OnboardingActions>
            {wait?.action ? (
              <>
                {!isOver && (
                  <OnboardingSecondaryButton onClick={press}>{t("Next")}</OnboardingSecondaryButton>
                )}
                {wait.action}
              </>
            ) : (
              <>
                {!isOver && (
                  <OnboardingSecondaryButton onClick={story.skip}>
                    {t("Skip")}
                  </OnboardingSecondaryButton>
                )}
                <OnboardingPrimaryButton onClick={press}>
                  {isOver ? t("Done") : t("Next")}
                </OnboardingPrimaryButton>
              </>
            )}
          </OnboardingActions>
        </div>
      }
      className="gap-5"
    >
      {wait && <WaitLine wait={wait} />}

      <div className="flex flex-col items-center gap-3">
        <div
          className="w-full"
          key={beat}
          ref={hasPressed ? bringIntoView : undefined}
          style={{ scrollMarginTop: "7rem" }}
        >
          <BeatPicture
            arrives={hasPressed}
            beat={beat}
            buddy={{
              asleep: <BuddyArt buddy={buddy} className="h-auto w-full" expression="sleepy" />,
              face: <BuddyArt buddy={buddy} className="h-auto w-full" view="face" />,
              ink: <BuddyArt buddy={buddy} className={DUELIST} expression="happy" fit="ink" />,
            }}
            facts={facts}
          />
        </div>
        <StepDots className="w-32" current={story.index} total={story.count} />
      </div>

      <div className="flex flex-col gap-2">
        <OnboardingTitle className="text-balance">{title}</OnboardingTitle>
        <p className="text-muted-foreground text-base text-pretty">{text}</p>
      </div>

      <StatusRegion className="sr-only">{hasPressed && `${title}. ${text}`}</StatusRegion>
    </OnboardingColumn>
  );
}
