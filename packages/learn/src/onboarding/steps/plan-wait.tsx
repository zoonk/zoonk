"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { type OnboardingGuide } from "@zoonk/core/view-models/onboarding/onboarding-guide-contract";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { BookOpenIcon, MapIcon, PlayIcon, SlidersHorizontalIcon, TargetIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { EnterLink } from "../../_components/enter-button";
import { StatusRegion } from "../../_components/status-region";
import { useFormatDuration } from "../../_utils/time-format";
import { usePressGuard } from "../../_utils/use-press-guard";
import { type GenerationRun } from "../../generation/generation-run";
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
  OnboardingTitle,
} from "../onboarding-frame";
import { NoticeWords, type PlanNotice, useNoticeTitle } from "./notice-reading";
import { useLessonOneWait } from "./setup-strip";
import { type SetupWait, isReadingNotice } from "./setup-wait";
import { WAITING_RUN } from "./wait-run";

/** A filling ring stops short of full: only the lesson's read says it's ready. */
const MOST_SHARE = 0.9;

type PlanWaitProps = {
  goalKind: GoalPathView["kind"];
  guide: OnboardingGuide;
  lessonHref: (lessonId: string) => string;
  notice: PlanNotice | null;
  onSeePlan: () => void;
  run: GenerationRun | null;
  subject: string;
  wait: SetupWait;
};

function isLessonPast(wait: SetupWait): boolean {
  return wait.kind === "plan" || wait.kind === "planReady";
}

function useTimeLeft(): (minutes: number | null) => string | null {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return function timeLeft(minutes) {
    return minutes === null ? null : t("About {time} left", { time: formatDuration(minutes) });
  };
}

/** The goal's way to its plan as it stands: what's done, what's being written, what follows. */
function useWaitSteps({
  goalKind,
  guide,
  notice,
  run,
  wait,
}: Pick<PlanWaitProps, "goalKind" | "guide" | "notice" | "run" | "wait">): GuideStepRow[] {
  const t = useExtracted();
  const timeLeft = useTimeLeft();
  const noticeTitle = useNoticeTitle(notice?.lastNotice ?? false);
  const lessonWait = useLessonOneWait({ goalKind, run });
  const planWait = useRunWait({ kind: "curriculum", run: run ?? WAITING_RUN });
  const reading = isReadingNotice(wait);
  const later = guide.questionsLater;

  const writing: GuideStepRow = {
    detail: reading && notice ? <NoticeWords {...notice} /> : timeLeft(lessonWait.minutes),
    icon: BookOpenIcon,
    key: "lesson",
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
          state: "done",
          title: guide.lesson.title ?? t("Lesson 1"),
        };

  const lesson = wait.kind === "lessonReady" || isLessonPast(wait) ? written : writing;

  const plan: GuideStepRow =
    wait.kind === "plan"
      ? {
          detail: reading && notice ? <NoticeWords {...notice} /> : timeLeft(planWait.minutes),
          icon: MapIcon,
          key: "plan",
          share: Math.min(planWait.value / 100, MOST_SHARE),
          state: "current",
          title: reading ? noticeTitle : t("Building your plan"),
        }
      : {
          detail: t("What to study next"),
          icon: MapIcon,
          key: "plan",
          state: wait.kind === "planReady" ? "current" : "todo",
          title: t("See your plan"),
        };

  return [
    { icon: TargetIcon, key: "goal", state: "done", title: t("Set a goal") },
    {
      icon: SlidersHorizontalIcon,
      key: "personalize",
      state: later ? "later" : "done",
      title: later
        ? t("Questions for later")
        : t({
            description:
              "[mission-step] The step of the first mission that asks the optional questions shaping the plan.",
            id: "personalizeStep",
            message: "Personalize",
          }),
    },
    lesson,
    plan,
  ];
}

function useBuddyLine(wait: SetupWait): string | null {
  const t = useExtracted();

  switch (wait.kind) {
    case "lesson":
      return t("While I write your first lesson, you can play one that’s ready.");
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

  return <PlayLessonNowButton />;
}

function useReadyAnnouncement(wait: SetupWait): string | null {
  const t = useExtracted();

  if (wait.kind === "lessonReady") {
    return t("Lesson 1 is ready");
  }

  return wait.kind === "planReady" ? t("Your plan is ready") : null;
}

/**
 * Lesson 1 being written, then the plan: the goal's steps with the one being written filling, and
 * a lesson that's ready to play meanwhile. Nothing moves on by itself: lesson 1 ready waits for
 * Start, and a plan ready for See plan.
 */
export function PlanWait({ wait, ...props }: PlanWaitProps) {
  const opened = useFirstValue(wait.kind);
  const pressGuard = usePressGuard(wait.kind, { arrives: true });
  const isReady = wait.kind === "lessonReady" || wait.kind === "planReady";
  const announcement = useReadyAnnouncement(wait);
  const line = useBuddyLine(wait);
  const steps = useWaitSteps({ ...props, wait });
  const { lessonHref, onSeePlan, subject } = props;

  useOnboardingWait(isReadingNotice(wait) ? "examNotice" : "planWait", !isReady);

  return (
    <OnboardingColumn
      bar={
        <div className="contents" {...pressGuard}>
          <OnboardingActions>
            <PlanWaitAction lessonHref={lessonHref} onSeePlan={onSeePlan} wait={wait} />
          </OnboardingActions>
        </div>
      }
    >
      <StatusRegion className="sr-only">
        {!isReady || wait.kind === opened ? null : announcement}
      </StatusRegion>

      <OnboardingHeading>
        <OnboardingTitle>{subject}</OnboardingTitle>
        {line && <BuddySays>{line}</BuddySays>}
      </OnboardingHeading>

      <GuideSteps steps={steps} />

      {wait.kind === "stopped" && <StoppedStrip failure={wait.failure} retry={wait.retry} />}
    </OnboardingColumn>
  );
}
