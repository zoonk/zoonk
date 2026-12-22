"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { usePressGuard } from "@zoonk/learn/_utils/use-press-guard";
import { SetupStrip } from "@zoonk/learn/onboarding/steps/setup-strip";
import { NO_PLAN, getSetupWait } from "@zoonk/learn/onboarding/steps/setup-wait";
import { getRunStop } from "@zoonk/learn/onboarding/steps/wait-run";
import { type FirstLessonRead, useFirstLesson } from "@zoonk/learn/onboarding/use-first-lesson";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getGoalSetupHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { readGoalGenerationId } from "@zoonk/learner-web/lib/goals/read-goal-generation-id";
import {
  type GoalPlace,
  getGoalLessonHref,
  getGoalPlaceHref,
} from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { useWorkflowRun } from "@zoonk/learner-web/lib/workflow/use-workflow-run";
import { readFirstLessonAction } from "@zoonk/learner-web/onboarding/first-lesson-action";
import { retryGenerationAction } from "@zoonk/learner-web/onboarding/onboarding-actions";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { LessonPlayerClient } from "./lesson-player-client";

export type WaitingGoal = FirstLessonRead & {
  kind: GoalPathView["kind"];
  name: string;
  /** Opened from Today showing the goal's wait, which the lesson leads back to. */
  today: boolean;
};

type EndingSlots = NonNullable<ComponentProps<typeof LessonPlayerClient>["endingSlots"]>;

function getPlace(goal: WaitingGoal): GoalPlace {
  return { goalId: goal.goalId, today: goal.today };
}

function OwnLesson({
  goal,
  onReady,
}: {
  goal: WaitingGoal;
  onReady: (lessonId: string | null) => void;
}) {
  const [read, setRead] = useState<FirstLessonRead>(goal);
  // A required question that came up meanwhile comes before lesson 1.
  const [setupFirst, setSetupFirst] = useState(false);

  const generation = useWorkflowRun({
    generationId: goal.generationId,
    kind: "placement",
    readGenerationId: () => readGoalGenerationId(goal.goalId),
    restart: () => retryGenerationAction(goal.goalId),
  });

  const { firstLesson, run } = useFirstLesson({
    generation,
    onRead: setRead,
    onRequired: () => setSetupFirst(true),
    read,
    readFirstLesson: readFirstLessonAction,
  });

  const wait = getSetupWait({ firstLesson, plan: NO_PLAN, stop: getRunStop(run) });

  const opened = useFirstValue(wait.kind);
  const readyId = wait.kind === "lessonReady" && !setupFirst ? wait.lesson.id : null;

  useEffect(() => onReady(readyId), [onReady, readyId]);

  return (
    <section className="flex flex-col gap-2">
      <Eyebrow>{goal.name}</Eyebrow>
      <SetupStrip
        arrives={wait.kind !== opened}
        goalKind={goal.kind}
        lessonHref={(lessonId) =>
          setupFirst
            ? getGoalSetupHref(goal.goalId)
            : getGoalLessonHref({ lessonId, place: getPlace(goal) })
        }
        run={run}
        wait={wait}
      />
    </section>
  );
}

function OwnLessonActions({
  back,
  place,
  readyLessonId,
}: {
  back: ReactNode;
  place: GoalPlace;
  readyLessonId: string | null;
}) {
  const t = useExtracted();
  const pressGuard = usePressGuard(readyLessonId ?? "waiting", { arrives: true });

  return (
    <TaskActionBar {...pressGuard}>
      <TaskActions back={back}>
        {readyLessonId ? (
          <EnterLink
            href={getGoalLessonHref({ lessonId: readyLessonId, place })}
            key={readyLessonId}
            link={Link}
          >
            {t({
              description: "[start-button] Button that starts a learning activity.",
              message: "Start",
            })}
          </EnterLink>
        ) : (
          <EnterLink href={getGoalPlaceHref(place)} link={Link}>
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
      <OwnLessonActions back={back} place={getPlace(goal)} readyLessonId={readyLessonId} />
    ),
    completionDetails: () => <OwnLesson goal={goal} onReady={onReady} />,
  };
}

export function WaitLessonPlayer({
  goal,
  ...props
}: Omit<ComponentProps<typeof LessonPlayerClient>, "endingSlots"> & { goal: WaitingGoal }) {
  const [readyLessonId, setReadyLessonId] = useState<string | null>(null);

  return (
    <LessonPlayerClient
      {...props}
      endingSlots={createWaitEnding({ goal, onReady: setReadyLessonId, readyLessonId })}
      startsForGoalId={goal.goalId}
    />
  );
}
