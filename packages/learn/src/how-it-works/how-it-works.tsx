"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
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
import { type Story } from "./use-story";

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
    <p className="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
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

/** A screen too short for both lines starts on the drawing, and shows the answer once it's pressed for. */
function bringIntoView(part: HTMLElement | null) {
  part?.scrollIntoView({ block: "nearest" });
}

/**
 * How a plan works: one moment of studying a screen, as it usually goes and then, on the learner's
 * press, as it goes here. Nothing asks them anything or moves on by itself. Told over a wait, what
 * they wait for takes the main button once it's ready.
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
  const { beat, isLast, press, turned } = story;
  const isOver = turned && isLast;
  const onward = turned ? t("Next") : beat.action;

  return (
    <OnboardingColumn
      bar={
        <div className="contents" {...pressGuard}>
          <OnboardingActions>
            {wait?.action ? (
              <>
                {!isOver && (
                  <OnboardingSecondaryButton onClick={press}>{onward}</OnboardingSecondaryButton>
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
                  {isOver ? t("Done") : onward}
                </OnboardingPrimaryButton>
              </>
            )}
          </OnboardingActions>
        </div>
      }
      className="gap-5"
    >
      <div className="flex items-center gap-4">
        {wait && <WaitLine wait={wait} />}
        <StepDots
          className={wait ? "w-16 shrink-0" : "w-full"}
          current={story.index}
          total={story.count}
        />
      </div>

      <button
        aria-hidden="true"
        className="w-full cursor-default scroll-mt-28 text-[max(0.5rem,min(1rem,4.5vw,1.9dvh,calc((100dvh-24rem)/22)))]"
        onClick={turned ? undefined : press}
        ref={turned ? undefined : bringIntoView}
        tabIndex={-1}
        type="button"
      >
        <BeatPicture
          beat={beat.key}
          buddy={{
            asleep: <BuddyArt buddy={buddy} className="h-auto w-full" expression="sleepy" />,
            awake: <BuddyArt buddy={buddy} className="h-auto w-full" expression="happy" />,
          }}
          facts={facts}
          key={beat.key}
          turned={turned}
        />
      </button>
      <OnboardingTitle className="flex flex-col gap-1.5 text-balance">
        <span className={cn("transition-colors", turned && "text-muted-foreground")}>
          {beat.usual}
        </span>{" "}
        <span
          aria-hidden={turned ? undefined : true}
          className={cn("scroll-mb-40", !turned && "invisible")}
          ref={turned ? bringIntoView : undefined}
        >
          {beat.here}
        </span>
      </OnboardingTitle>

      <StatusRegion className="sr-only">{turned && beat.here}</StatusRegion>
    </OnboardingColumn>
  );
}
