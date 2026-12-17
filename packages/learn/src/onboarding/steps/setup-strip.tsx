"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { usePressGuard } from "../../_utils/use-press-guard";
import { getGenerationSeconds } from "../../generation/generation-kinds";
import { type GenerationRun } from "../../generation/generation-run";
import { GenerationSteps } from "../../generation/generation-steps";
import { useGenerationProgress } from "../../generation/generation-wait";
import {
  LessonOneFacts,
  ReadyStrip,
  StoppedStrip,
  WaitStrip,
  useMinutesLeft,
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
  const opened = useMountTime().getTime();
  const noticeTitle = useNoticeTitle(false);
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
  const since = useMountTime().getTime();
  const value = useGenerationProgress({ kind: "curriculum", run: run ?? WAITING_RUN, since });
  const seconds = getGenerationSeconds("curriculum");
  const endsAt = (getRunStartedAt(run) ?? since) + seconds * MS_PER_SECOND;
  const minutes = useMinutesLeft({ endsAt, seconds, value });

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
