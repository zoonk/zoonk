"use client";

import { readFirstLessonAction } from "@/app/[lang]/(app)/(onboarding)/start/first-lesson-action";
import { retryGenerationAction } from "@/app/[lang]/(app)/(onboarding)/start/onboarding-actions";
import { Link } from "@/i18n/navigation";
import { readGoalGenerationId } from "@/lib/goals/read-goal-generation-id";
import { getGoalSetupHref } from "@/lib/public/public-hrefs";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { usePressGuard } from "@zoonk/learn/_utils/use-press-guard";
import { SetupStrip } from "@zoonk/learn/onboarding/steps/setup-strip";
import { NO_PLAN, getSetupWait } from "@zoonk/learn/onboarding/steps/setup-wait";
import { getRunStop } from "@zoonk/learn/onboarding/steps/wait-run";
import { type FirstLessonRead, useFirstLesson } from "@zoonk/learn/onboarding/use-first-lesson";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { type ComponentProps, type ReactNode, useEffect, useMemo, useState } from "react";
import { LessonPlayerClient } from "./lesson-player-client";

/** The goal whose first lesson is being written while its learner plays another one. */
export type WaitingGoal = FirstLessonRead & { kind: GoalPathView["kind"]; name: string };

type EndingSlots = NonNullable<ComponentProps<typeof LessonPlayerClient>["endingSlots"]>;

function lessonHref(lessonId: string) {
  return `/learn/${lessonId}`;
}

/** The learner's own lesson under the one they finished: ready, or still on its way. */
function OwnLesson({
  goal,
  onReady,
}: {
  goal: WaitingGoal;
  onReady: (lessonId: string | null) => void;
}) {
  const [read, setRead] = useState<FirstLessonRead>(goal);

  const run = useWorkflowRun({
    generationId: goal.generationId,
    kind: "placement",
    readGenerationId: () => readGoalGenerationId(goal.goalId),
    restart: () => retryGenerationAction(goal.goalId),
  });

  const firstLesson = useFirstLesson({
    generation: run,
    onRead: setRead,
    read,
    readFirstLesson: readFirstLessonAction,
  });

  const wait = getSetupWait({ firstLesson, plan: NO_PLAN, stop: getRunStop(run), tailor: false });

  const opened = useFirstValue(wait.kind);
  const readyId = wait.kind === "lessonReady" ? wait.lesson.id : null;

  useEffect(() => onReady(readyId), [onReady, readyId]);

  return (
    <section className="flex flex-col gap-2">
      <Eyebrow>{goal.name}</Eyebrow>
      <SetupStrip
        arrives={wait.kind !== opened}
        goalKind={goal.kind}
        lessonHref={lessonHref}
        run={run}
        wait={wait}
      />
    </section>
  );
}

function OwnLessonActions({
  back,
  goalId,
  readyLessonId,
}: {
  back: ReactNode;
  goalId: string;
  readyLessonId: string | null;
}) {
  const t = useExtracted();
  const pressGuard = usePressGuard(readyLessonId ?? "waiting", { arrives: true });

  return (
    <TaskActionBar {...pressGuard}>
      <TaskActions back={back}>
        {readyLessonId ? (
          <EnterLink href={`/learn/${readyLessonId}`} key={readyLessonId} link={Link}>
            {t({
              description: "[start-button] Button that starts a learning activity.",
              message: "Start",
            })}
          </EnterLink>
        ) : (
          <EnterLink href={getGoalSetupHref(goalId)} link={Link}>
            {t("Continue")}
          </EnterLink>
        )}
      </TaskActions>
    </TaskActionBar>
  );
}

function createWaitEnding({
  goal,
  onReady,
  readyLessonId,
}: {
  goal: WaitingGoal;
  onReady: (lessonId: string | null) => void;
  readyLessonId: string | null;
}): EndingSlots {
  return {
    completionActions: ({ back }) => (
      <OwnLessonActions back={back} goalId={goal.goalId} readyLessonId={readyLessonId} />
    ),
    completionDetails: () => <OwnLesson goal={goal} onReady={onReady} />,
  };
}

/** A lesson tried while the learner's own is written: it ends by leading back to theirs. */
export function WaitLessonPlayer({
  goal,
  ...props
}: Omit<ComponentProps<typeof LessonPlayerClient>, "endingSlots"> & { goal: WaitingGoal }) {
  const [readyLessonId, setReadyLessonId] = useState<string | null>(null);

  const endingSlots = useMemo(
    () => createWaitEnding({ goal, onReady: setReadyLessonId, readyLessonId }),
    [goal, readyLessonId],
  );

  return <LessonPlayerClient {...props} endingSlots={endingSlots} startsForGoalId={goal.goalId} />;
}
