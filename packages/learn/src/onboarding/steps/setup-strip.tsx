"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { usePressGuard } from "../../_utils/use-press-guard";
import { type GenerationRun } from "../../generation/generation-run";
import { GenerationSteps } from "../../generation/generation-steps";
import {
  LessonOneFacts,
  ReadyStrip,
  StoppedStrip,
  WaitStrip,
  useMinutesLeft,
  useRunWait,
} from "../../wait/wait-strip";
import {
  NOTICE_SECONDS,
  NoticeWords,
  type PlanNotice,
  READING_SECONDS,
  useNoticeProgress,
  useNoticeTitle,
} from "./notice-reading";
import {
  type SetupWait,
  getLessonOneSeconds,
  getRunStartedAt,
  isReadingNotice,
} from "./setup-wait";
import { WAITING_RUN } from "./wait-run";

type StripProps = { children?: ReactNode; run: GenerationRun | null };

/** Lesson 1's ring and minutes left, timed from the run's first step or this screen's opening. */
export function useLessonOneWait({
  goalKind,
  run,
}: {
  goalKind: GoalPathView["kind"];
  run: GenerationRun | null;
}) {
  const opened = useMountTime().getTime();
  const seconds = getLessonOneSeconds(goalKind);
  const since = getRunStartedAt(run) ?? opened;

  const value = useAnimatedProgress({
    active: true,
    estimatedMs: seconds * MS_PER_SECOND,
    progress: 0,
    since,
    target: 100,
  });

  const minutes = useMinutesLeft({ endsAt: since + seconds * MS_PER_SECOND, seconds, value });

  return { minutes, value };
}

function LessonStrip({
  children,
  goalKind,
  phase,
  run,
}: StripProps & {
  goalKind: GoalPathView["kind"];
  phase: Extract<SetupWait, { kind: "lesson" }>["phase"];
}) {
  const t = useExtracted();
  const noticeTitle = useNoticeTitle(false);
  const { minutes, value } = useLessonOneWait({ goalKind, run });

  const label = {
    notice: noticeTitle,
    preparing: t("Getting lesson 1 ready"),
    writing: t("Writing lesson 1"),
  }[phase];

  return (
    <WaitStrip
      label={label}
      minutes={minutes}
      steps={<GenerationSteps kind="curriculum" run={run ?? WAITING_RUN} />}
      value={value}
    >
      {children}
    </WaitStrip>
  );
}

function PlanStrip({ children, run }: StripProps) {
  const t = useExtracted();
  const { minutes, value } = useRunWait({ kind: "curriculum", run: run ?? WAITING_RUN });

  return (
    <WaitStrip
      label={t("Building your plan")}
      minutes={minutes}
      steps={<GenerationSteps kind="curriculum" run={run ?? WAITING_RUN} />}
      value={value}
    >
      {children}
    </WaitStrip>
  );
}

function NoticeStrip({ children, notice }: { children?: ReactNode; notice: PlanNotice }) {
  const since = useMountTime().getTime();
  const label = useNoticeTitle(notice.lastNotice);
  const value = useNoticeProgress(since);
  const endsAt = since + READING_SECONDS * MS_PER_SECOND;
  const minutes = useMinutesLeft({ endsAt, seconds: NOTICE_SECONDS, value });

  return (
    <WaitStrip label={label} minutes={minutes} steps={<NoticeWords {...notice} />} value={value}>
      {children}
    </WaitStrip>
  );
}

export function SetupStrip({
  arrives = false,
  children,
  goalKind,
  lessonHref,
  notice = null,
  run,
  wait,
}: StripProps & {
  arrives?: boolean;
  goalKind: GoalPathView["kind"];
  lessonHref: (lessonId: string) => string;
  notice?: PlanNotice | null;
  wait: SetupWait;
}) {
  const t = useExtracted();
  const pressGuard = usePressGuard(wait.kind, { arrives: true });

  if (notice && isReadingNotice(wait)) {
    return <NoticeStrip notice={notice}>{children}</NoticeStrip>;
  }

  switch (wait.kind) {
    case "lesson":
      return (
        <LessonStrip goalKind={goalKind} phase={wait.phase} run={run}>
          {children}
        </LessonStrip>
      );
    case "lessonReady":
      return (
        <ReadyStrip
          arrives={arrives}
          facts={<LessonOneFacts minutes={wait.lesson.minutes} />}
          href={lessonHref(wait.lesson.id)}
          pressGuard={pressGuard}
          title={wait.lesson.title}
        >
          {children}
        </ReadyStrip>
      );
    case "plan":
      return <PlanStrip run={run}>{children}</PlanStrip>;
    case "planReady":
      return (
        <ReadyStrip arrives={arrives} title={t("Your plan is ready")}>
          {children}
        </ReadyStrip>
      );
    case "stopped":
      return (
        <StoppedStrip failure={wait.failure} retry={wait.retry}>
          {children}
        </StoppedStrip>
      );
    default:
      return wait satisfies never;
  }
}
