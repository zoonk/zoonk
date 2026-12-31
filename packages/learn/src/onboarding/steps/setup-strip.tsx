"use client";

import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { useAnimatedProgress } from "@zoonk/ui/hooks/use-animated-progress";
import { useMountTime } from "@zoonk/ui/hooks/use-mount-time";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { HeldLessonLine } from "../../_components/held-lesson-line";
import { usePressGuard } from "../../_utils/use-press-guard";
import { type GenerationRun } from "../../generation/generation-run";
import { GenerationSteps } from "../../generation/generation-steps";
import {
  HeldStrip,
  LessonOneFacts,
  ReadyStrip,
  StoppedStrip,
  WaitStrip,
  useMinutesLeft,
  useRunWait,
} from "../../wait/wait-strip";
import { type SetupWait, getLessonOneSeconds, getRunStartedAt } from "./setup-wait";
import { WAITING_RUN } from "./wait-run";

type StripProps = { run: GenerationRun | null };

/** Lesson 1's ring and minutes left, timed from the run's first step or this screen's opening. */
export function useLessonOneWait({
  goalKind,
  preparationMinutes = null,
  run,
}: {
  goalKind: GoalView["kind"];
  /** The guide's own estimate, which wins when lesson 1 takes longer than its kind's usually does. */
  preparationMinutes?: number | null;
  run: GenerationRun | null;
}) {
  const opened = useMountTime().getTime();
  const seconds = getLessonOneSeconds(goalKind, preparationMinutes);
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
  goalKind,
  phase,
  run,
}: StripProps & {
  goalKind: GoalView["kind"];
  phase: Extract<SetupWait, { kind: "lesson" }>["phase"];
}) {
  const t = useExtracted();
  const { minutes, value } = useLessonOneWait({ goalKind, run });

  return (
    <WaitStrip
      label={phase === "writing" ? t("Writing lesson 1") : t("Getting lesson 1 ready")}
      minutes={minutes}
      steps={<GenerationSteps kind="curriculum" run={run ?? WAITING_RUN} />}
      value={value}
    />
  );
}

function PlanStrip({ run }: StripProps) {
  const t = useExtracted();
  const { minutes, value } = useRunWait({ kind: "curriculum", run: run ?? WAITING_RUN });

  return (
    <WaitStrip
      label={t("Building your plan")}
      minutes={minutes}
      steps={<GenerationSteps kind="curriculum" run={run ?? WAITING_RUN} />}
      value={value}
    />
  );
}

export function SetupStrip({
  arrives = false,
  goalKind,
  lessonHref,
  run,
  wait,
}: StripProps & {
  arrives?: boolean;
  goalKind: GoalView["kind"];
  lessonHref: (lessonId: string) => string;
  wait: SetupWait;
}) {
  const t = useExtracted();
  const pressGuard = usePressGuard(wait.kind, { arrives: true });

  switch (wait.kind) {
    case "held":
      return (
        <HeldStrip title={wait.lesson?.title ?? t("Lesson 1")}>
          <HeldLessonLine limit={wait.limit} />
        </HeldStrip>
      );
    case "lesson":
      return <LessonStrip goalKind={goalKind} phase={wait.phase} run={run} />;
    case "lessonReady":
      return (
        <ReadyStrip
          arrives={arrives}
          facts={<LessonOneFacts minutes={wait.lesson.minutes} />}
          href={lessonHref(wait.lesson.id)}
          pressGuard={pressGuard}
          title={wait.lesson.title}
        />
      );
    case "plan":
      return <PlanStrip run={run} />;
    case "planReady":
      return null;
    case "stopped":
      return <StoppedStrip failure={wait.failure} retry={wait.retry} />;
    default:
      return wait satisfies never;
  }
}
