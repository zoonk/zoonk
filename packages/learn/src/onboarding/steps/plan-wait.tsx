"use client";

import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { type OnboardingGuide } from "@zoonk/core/view-models/onboarding/onboarding-guide-contract";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { BookOpenIcon, MapIcon, PlayIcon, SlidersHorizontalIcon, TargetIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { EnterLink } from "../../_components/enter-button";
import { HeldLessonLine } from "../../_components/held-lesson-line";
import { LimitLogInLink, LimitMainLink } from "../../_components/help-limit-notice";
import { StatusRegion } from "../../_components/status-region";
import { useFormatDuration } from "../../_utils/time-format";
import { usePressGuard } from "../../_utils/use-press-guard";
import { type GenerationRun } from "../../generation/generation-run";
import { type StoryFacts } from "../../how-it-works/beat-picture";
import { useStory } from "../../how-it-works/use-story";
import { usePlaysReadyLessons } from "../../ready-lessons/ready-lessons-context";
import { PlayLessonNowButton } from "../../ready-lessons/ready-lessons-sheet";
import { StoppedStrip, useRunWait } from "../../wait/wait-strip";
import { BuddySays } from "../buddy-says";
import { type GuideStepRow, GuideSteps } from "../guide-steps";
import { useOnboardingWait } from "../onboarding-clock";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../onboarding-frame";
import { HowItWorksWait } from "./how-it-works-wait";
import { type PlanNotice, useNoticeTitle } from "./notice-reading";
import { useLessonOneWait } from "./setup-strip";
import { type SetupWait, isReadingNotice } from "./setup-wait";
import { WAITING_RUN } from "./wait-run";

/** A filling ring stops short of full: only the lesson's read says it's ready. */
const MOST_SHARE = 0.9;

type PlanWaitProps = {
  goalId: string;
  goalKind: GoalView["kind"];
  guide: OnboardingGuide;
  lessonHref: (lessonId: string) => string;
  notice: PlanNotice | null;
  onSeePlan: () => void;
  run: GenerationRun | null;
  /** What the story of how a plan works says of this goal; left out where it isn't told. */
  storyFacts?: Omit<StoryFacts, "firstLesson">;
  subject: string;
  wait: SetupWait;
};

/** Past the usual time no number would be true, so the wait says that instead of nothing. */
function useTimeLeft(): (minutes: number | null) => string {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return function timeLeft(minutes) {
    return minutes === null
      ? t("This is taking longer than usual.")
      : t("About {time} left", { time: formatDuration(minutes) });
  };
}

/** The goal's way to its plan as it stands: what's done, what's being written, what follows. */
function useWaitSteps({
  goalKind,
  guide,
  notice,
  run,
  wait,
}: Pick<PlanWaitProps, "goalKind" | "guide" | "notice" | "run" | "wait">): {
  /** About how long lesson 1 still takes; null past its usual time. */
  minutes: number | null;
  steps: GuideStepRow[];
} {
  const t = useExtracted();
  const timeLeft = useTimeLeft();
  const noticeTitle = useNoticeTitle(notice?.lastNotice ?? false);
  const { preparationMinutes } = guide.lesson;
  const lessonWait = useLessonOneWait({ goalKind, preparationMinutes, run });
  const planWait = useRunWait({ kind: "curriculum", run: run ?? WAITING_RUN });
  const reading = isReadingNotice(wait);
  const personalize = guide.steps.find((step) => step.key === "personalize")?.state;

  const writing: GuideStepRow = {
    detail: timeLeft(lessonWait.minutes),
    icon: BookOpenIcon,
    key: "lesson",
    moving: lessonWait.minutes === null,
    share: Math.min(lessonWait.value / 100, MOST_SHARE),
    state: "current",
    title: reading ? noticeTitle : t("Writing lesson 1"),
  };

  const written: GuideStepRow =
    wait.kind === "lessonReady"
      ? {
          detail: t("Lesson 1"),
          icon: PlayIcon,
          key: "lesson",
          state: "current",
          title: wait.lesson.title,
        }
      : {
          icon: BookOpenIcon,
          key: "lesson",
          state: guide.lesson.state === "done" ? "done" : "todo",
          title: guide.lesson.title ?? t("Lesson 1"),
        };

  const lesson = wait.kind === "lesson" ? writing : written;

  const plan: GuideStepRow =
    wait.kind === "plan"
      ? {
          detail: timeLeft(planWait.minutes),
          icon: MapIcon,
          key: "plan",
          moving: planWait.minutes === null,
          share: Math.min(planWait.value / 100, MOST_SHARE),
          state: "current",
          title: reading ? noticeTitle : t("Building your plan"),
        }
      : {
          icon: MapIcon,
          key: "plan",
          state: wait.kind === "planReady" ? "current" : "todo",
          title: t("See your plan"),
        };

  const questions: GuideStepRow = {
    icon: SlidersHorizontalIcon,
    key: "personalize",
    state: personalize === "later" ? "later" : "done",
    title:
      personalize === "later"
        ? t("Questions for later")
        : t({
            description:
              "[mission-step] The step of the first mission that asks the optional questions shaping the plan.",
            id: "personalizeStep",
            message: "Personalize",
          }),
  };

  return {
    minutes: lessonWait.minutes,
    steps: [
      { icon: TargetIcon, key: "goal", state: "done", title: t("Set a goal") },
      ...(personalize ? [questions] : []),
      lesson,
      plan,
    ],
  };
}

function useBuddyLine(wait: SetupWait): React.ReactNode {
  const t = useExtracted();

  switch (wait.kind) {
    case "held":
      return <HeldLessonLine limit={wait.limit} />;
    case "lesson":
      return t("Only your first lesson takes a while.");
    case "lessonReady":
      return t("Try your first lesson to see how it works.");
    case "plan":
      return t("I’m choosing what comes after your first lesson.");
    case "planReady":
      return t("Let’s see what comes after your first lesson.");
    case "stopped":
      return null;
    default:
      return wait satisfies never;
  }
}

function PlanWaitAction({
  lessonHref,
  onSeePlan,
  wait,
}: Pick<PlanWaitProps, "lessonHref" | "onSeePlan" | "wait">) {
  const t = useExtracted();
  const playsReady = usePlaysReadyLessons();

  if (wait.kind === "lessonReady") {
    return (
      <EnterLink href={lessonHref(wait.lesson.id)} lessonWritten>
        {t("Start lesson 1")}
      </EnterLink>
    );
  }

  if (wait.kind === "planReady") {
    return <OnboardingPrimaryButton onClick={onSeePlan}>{t("See plan")}</OnboardingPrimaryButton>;
  }

  if (wait.kind === "held") {
    return (
      <>
        {playsReady ? <PlayLessonNowButton quiet /> : <LimitLogInLink limit={wait.limit} />}
        <LimitMainLink limit={wait.limit} />
      </>
    );
  }

  return <PlayLessonNowButton />;
}

function useReadyAnnouncement(wait: SetupWait): string | null {
  const t = useExtracted();

  if (wait.kind === "lessonReady") {
    return t("Lesson 1 is ready");
  }

  return wait.kind === "planReady" ? t("Your plan is ready") : null;
}

/** The goal's steps with the one being written filling, and a lesson that's ready to play meanwhile. */
function StepsWait({
  lessonHref,
  onHowItWorks,
  onSeePlan,
  steps,
  subject,
  wait,
}: Pick<PlanWaitProps, "lessonHref" | "onSeePlan" | "subject" | "wait"> & {
  /** Opens the story of how a plan works again, for a learner who left it. */
  onHowItWorks?: () => void;
  steps: readonly GuideStepRow[];
}) {
  const t = useExtracted();
  const pressGuard = usePressGuard(wait.kind, { arrives: true });
  const line = useBuddyLine(wait);

  return (
    <OnboardingColumn
      bar={
        <div className="contents" {...pressGuard}>
          <OnboardingActions>
            {onHowItWorks && (
              <OnboardingSecondaryButton onClick={onHowItWorks}>
                {t({
                  description:
                    "A button on the screen that waits for a learner's first lesson: tells, in a few drawings, how their study plan works.",
                  message: "How it works",
                })}
              </OnboardingSecondaryButton>
            )}
            <PlanWaitAction lessonHref={lessonHref} onSeePlan={onSeePlan} wait={wait} />
          </OnboardingActions>
        </div>
      }
    >
      <OnboardingHeading>
        <OnboardingTitle>{subject}</OnboardingTitle>
        {line && <BuddySays>{line}</BuddySays>}
      </OnboardingHeading>

      <GuideSteps steps={steps} />

      {wait.kind === "stopped" && <StoppedStrip failure={wait.failure} retry={wait.retry} />}
    </OnboardingColumn>
  );
}

/**
 * Lesson 1 being written, then the plan. A first goal's wait tells how its plan works, until the
 * learner skips it. Nothing moves on by itself: lesson 1 ready waits for Start, and a plan ready for
 * See plan. No wait ends in a lesson 1 that a limit holds, so the bar has the way on.
 */
export function PlanWait({ storyFacts, wait, ...props }: PlanWaitProps) {
  const { goalId, goalKind, guide, lessonHref } = props;
  const opened = useFirstValue(wait.kind);
  const announcement = useReadyAnnouncement(wait);
  const { minutes, steps } = useWaitSteps({ ...props, wait });
  const story = useStory({ goalId, kind: goalKind });
  const isReady = wait.kind === "lessonReady" || wait.kind === "planReady";

  useOnboardingWait(
    isReadingNotice(wait) ? "examNotice" : "planWait",
    !isReady && wait.kind !== "held",
  );

  const facts =
    storyFacts && guide.firstGoal && opened === "lesson"
      ? { ...storyFacts, firstLesson: guide.lesson.title }
      : null;

  const now = steps.find((step) => step.state === "current");
  const tells = facts && !story.left && (wait.kind === "lesson" || wait.kind === "lessonReady");

  return (
    <>
      <StatusRegion className="sr-only">
        {!isReady || wait.kind === opened ? null : announcement}
      </StatusRegion>

      {tells ? (
        <HowItWorksWait
          minutes={minutes}
          facts={facts}
          lesson={
            wait.kind === "lessonReady"
              ? { href: lessonHref(wait.lesson.id), title: wait.lesson.title }
              : null
          }
          share={now?.share ?? 0}
          story={story}
          title={now?.title}
        />
      ) : (
        <StepsWait
          lessonHref={lessonHref}
          onHowItWorks={facts && wait.kind === "lesson" ? story.reopen : undefined}
          onSeePlan={props.onSeePlan}
          steps={steps}
          subject={props.subject}
          wait={wait}
        />
      )}
    </>
  );
}
