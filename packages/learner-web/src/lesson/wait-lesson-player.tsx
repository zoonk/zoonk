"use client";

import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import {
  type LessonLimit,
  LimitMainLink,
  needsAccount,
  toLessonLimit,
  useHasWayOn,
  useLiveLimit,
} from "@zoonk/learn/_components/help-limit-notice";
import { LogInLink, SignUpMainLink } from "@zoonk/learn/_components/subscribe-gate";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { usePressGuard } from "@zoonk/learn/_utils/use-press-guard";
import { SetupStrip } from "@zoonk/learn/onboarding/steps/setup-strip";
import { NO_PLAN, getSetupWait } from "@zoonk/learn/onboarding/steps/setup-wait";
import { getRunStop } from "@zoonk/learn/onboarding/steps/wait-run";
import { type FirstLessonRead, useFirstLesson } from "@zoonk/learn/onboarding/use-first-lesson";
import { QUIET_ACTION_LINK_CLASS } from "@zoonk/ui/components/quiet-action";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { Link } from "../i18n/navigation";
import { getGoalSetupHref } from "../lib/goals/goal-start-hrefs";
import { readGoalGenerationId } from "../lib/goals/read-goal-generation-id";
import { type GoalPlace, getGoalLessonHref, getGoalPlaceHref } from "../lib/lessons/lesson-origin";
import { useWorkflowRun } from "../lib/workflow/use-workflow-run";
import { readFirstLessonAction } from "../onboarding/first-lesson-action";
import { retryGenerationAction } from "../onboarding/onboarding-actions";
import { LessonPlayerClient } from "./lesson-player-client";

export type WaitingGoal = FirstLessonRead & {
  kind: GoalView["kind"];
  name: string;
  /** Opened from Learn showing the goal's wait, which the lesson leads back to. */
  home: boolean;
};

type EndingSlots = NonNullable<ComponentProps<typeof LessonPlayerClient>["endingSlots"]>;

function getPlace(goal: WaitingGoal): GoalPlace {
  return { goalId: goal.goalId, home: goal.home };
}

type OwnLessonProps = {
  goal: WaitingGoal;
  onRead: (read: FirstLessonRead) => void;
  onReady: (lessonId: string | null) => void;
  read: FirstLessonRead;
};

function OwnLesson({ goal, onRead, onReady, read }: OwnLessonProps) {
  // A required question that came up meanwhile comes before lesson 1.
  const [setupFirst, setSetupFirst] = useState(false);

  const generation = useWorkflowRun({
    generationId: goal.generationId,
    kind: "placement",
    readGenerationId: () => readGoalGenerationId(goal.goalId),
    restart: () => retryGenerationAction(goal.goalId),
  });

  const { firstLesson, limit, run } = useFirstLesson({
    generation,
    onRead: (next, asking) => {
      onRead(next);

      if (asking) {
        setSetupFirst(true);
      }
    },
    read,
    readFirstLesson: readFirstLessonAction,
    rereads: true,
  });

  const wait = getSetupWait({ firstLesson, limit, plan: NO_PLAN, stop: getRunStop(run) });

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

type OwnLessonActionProps = {
  limit: LessonLimit | null;
  place: GoalPlace;
  readyLessonId: string | null;
  signUpHref: string;
};

function OwnLessonAction({ limit, place, readyLessonId, signUpHref }: OwnLessonActionProps) {
  const t = useExtracted();

  if (limit) {
    return needsAccount(limit) ? (
      <SignUpMainLink href={signUpHref} />
    ) : (
      <LimitMainLink limit={limit} />
    );
  }

  if (readyLessonId) {
    return (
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
    );
  }

  return (
    <EnterLink href={getGoalPlaceHref(place)} link={Link}>
      {t("Continue")}
    </EnterLink>
  );
}

function OwnLessonActions({
  back,
  hold,
  place,
  readyLessonId,
}: Pick<FirstLessonRead, "hold"> & {
  back: ReactNode;
  place: GoalPlace;
  readyLessonId: string | null;
}) {
  const t = useExtracted();
  const hasWayOn = useHasWayOn();
  const lessonLimit = useLiveLimit(hold && toLessonLimit(hold));
  const limit = lessonLimit && hasWayOn(lessonLimit) ? lessonLimit : null;
  const playsReady = hold?.playsReady === true;
  // Back on this page the finished lesson would start over, so an account made here leads to the goal.
  const signUpHref = useSignUpHref(getGoalPlaceHref(place));

  const held = playsReady ? "playing" : "held";

  const pressGuard = usePressGuard(limit ? held : (readyLessonId ?? "waiting"), { arrives: true });

  return (
    <TaskActionBar {...pressGuard}>
      <TaskActions
        back={back}
        secondary={
          limit &&
          needsAccount(limit) &&
          (playsReady ? (
            <Link className={QUIET_ACTION_LINK_CLASS} href={getGoalPlaceHref(place)}>
              {t("Continue")}
            </Link>
          ) : (
            <LogInLink href={signUpHref} />
          ))
        }
      >
        <OwnLessonAction
          limit={limit}
          place={place}
          readyLessonId={readyLessonId}
          signUpHref={signUpHref}
        />
      </TaskActions>
    </TaskActionBar>
  );
}

function createWaitEnding({
  readyLessonId,
  ...own
}: OwnLessonProps & { readyLessonId: string | null }): EndingSlots {
  return {
    completionActions: ({ back }) => (
      <OwnLessonActions
        back={back}
        hold={own.read.hold}
        place={getPlace(own.goal)}
        readyLessonId={readyLessonId}
      />
    ),
    completionDetails: () => <OwnLesson {...own} />,
  };
}

export function WaitLessonPlayer({
  goal,
  ...props
}: Omit<ComponentProps<typeof LessonPlayerClient>, "endingSlots"> & { goal: WaitingGoal }) {
  const [read, setRead] = useState<FirstLessonRead>(goal);
  const [readyLessonId, setReadyLessonId] = useState<string | null>(null);

  return (
    <LessonPlayerClient
      {...props}
      endingSlots={createWaitEnding({
        goal,
        onRead: setRead,
        onReady: setReadyLessonId,
        read,
        readyLessonId,
      })}
      startsForGoalId={goal.goalId}
    />
  );
}
