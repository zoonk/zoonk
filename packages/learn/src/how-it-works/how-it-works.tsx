"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { EnterLink } from "../_components/enter-button";
import { ProgressRing } from "../_components/progress-ring";
import { StatusRegion } from "../_components/status-region";
import { StepDots } from "../_components/step-dots";
import { useFormatDuration } from "../_utils/time-format";
import { usePressGuard } from "../_utils/use-press-guard";
import { BuddyArt } from "../buddies/buddy-art";
import { useOnboardingBuddy } from "../onboarding/buddy-says";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../onboarding/onboarding-frame";
import { BeatPicture, type StoryFacts } from "./beat-picture";
import { type Story } from "./use-story";

/** The lesson 1 a story is told over: being written, or ready to start. */
export type StoryLesson = {
  /** Null until it can start. */
  href: string | null;
  /** About how long is left; null past the usual time. */
  minutes: number | null;
  share: number;
  /** The lesson's own once it can start, and until then what's being done for it. */
  title: React.ReactNode;
};

/** The lesson being written, then the lesson itself: the one thing this screen is waiting for. */
function LessonLine({ lesson: { href, minutes, share, title } }: { lesson: StoryLesson }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return (
    <p className="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
      {href ? (
        <span
          aria-hidden="true"
          className="animate-settle text-success-text ring-success flex size-7 shrink-0 items-center justify-center rounded-full ring-2 ring-inset"
        >
          <PlayIcon className="size-3.5 fill-current" />
        </span>
      ) : (
        <ProgressRing className="size-7" moving={minutes === null} share={share} strokeWidth={12} />
      )}
      <span className="min-w-0 truncate">
        <span className="font-medium">{title}</span>
        {!href && minutes !== null && (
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
 * How a plan works: one moment of studying a screen, as it usually goes and then, on the learner's
 * press, as it goes here. Nothing asks them anything or moves on by itself. Told over lesson 1 while
 * it's written, its Start takes the main action once it's ready.
 */
export function HowItWorks({
  facts,
  lesson = null,
  story,
}: {
  facts: StoryFacts;
  lesson?: StoryLesson | null;
  story: Story;
}) {
  const t = useExtracted();
  const buddy = useOnboardingBuddy();
  const startHref = lesson?.href ?? null;
  const pressGuard = usePressGuard(startHref ? "ready" : "waiting", { arrives: true });
  const { beat, isLast, press, turned } = story;
  const isOver = turned && isLast;
  const onward = turned ? t("Next") : beat.action;

  return (
    <OnboardingColumn
      bar={
        <div className="contents" {...pressGuard}>
          <OnboardingActions>
            {startHref ? (
              <>
                {!isOver && (
                  <OnboardingSecondaryButton onClick={press}>{onward}</OnboardingSecondaryButton>
                )}
                <EnterLink href={startHref} lessonWritten>
                  {t("Start lesson 1")}
                </EnterLink>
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
        {lesson && <LessonLine lesson={lesson} />}
        <StepDots
          className={lesson ? "w-16 shrink-0" : "w-full"}
          current={story.index}
          total={story.count}
        />
      </div>

      <button
        aria-hidden="true"
        className="w-full cursor-default text-[min(1rem,4.5vw,1.9dvh)]"
        onClick={turned ? undefined : press}
        tabIndex={-1}
        type="button"
      >
        <BeatPicture
          beat={beat.key}
          buddy={<BuddyArt buddy={buddy} className="h-auto w-full" expression="happy" />}
          facts={facts}
          key={beat.key}
          turned={turned}
        />
      </button>
      <OnboardingTitle className="flex flex-col gap-1.5 text-balance">
        <span className={cn("transition-colors", turned && "text-muted-foreground")}>
          {beat.usual}
        </span>{" "}
        <span aria-hidden={turned ? undefined : true} className={turned ? undefined : "invisible"}>
          {beat.here}
        </span>
      </OnboardingTitle>

      <StatusRegion className="sr-only">{turned && beat.here}</StatusRegion>
    </OnboardingColumn>
  );
}
