"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useState } from "react";
import { usePoll } from "../../_utils/use-poll";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { type GenerationFirstLesson, type GenerationRun } from "../../generation/generation-run";
import { type OnboardingActions, type OpenStop, type RevealedPlan } from "../onboarding-actions";
import { type LibraryCourseLink, PlanWait } from "./plan-wait";
import { RevealBody, getFirstSet } from "./reveal-body";
import { StepLoading } from "./step-parts";
import {
  WAITING_RUN,
  getNoticeStop,
  getRevealWait,
  getWaitRun,
  isPlanMade,
  isRunStopped,
} from "./wait-run";

const POLL_MS = 3000;

/** The first lessons are still being chosen, or the first one is still being written. */
function isFirstSetComing(next: RevealedPlan["next"]): boolean {
  return next?.status === "preparing" || getFirstSet(next)?.stop.wait === "writing";
}

export function PlanReveal({
  actions,
  buddy,
  builtAudience,
  firstLesson,
  goalId,
  goalName,
  initialPlan,
  lessonHref,
  library,
  openStop,
  run,
  toToday,
}: {
  actions: Pick<OnboardingActions, "getPlan" | "markPlanRevealed" | "readWarmUp">;
  buddy?: LearnBuddy | null;
  /** Whom the plan's lessons are written for; the plan is read again when it changes. */
  builtAudience?: string;
  firstLesson: GenerationFirstLesson | null;
  goalId: string;
  goalName: string;
  initialPlan: RevealedPlan | null;
  lessonHref: (lessonId: string) => string;
  library: LibraryCourseLink | null;
  openStop: OpenStop;
  run: GenerationRun | null;
  toToday: () => void;
}) {
  const [revealed, setRevealed] = useState(initialPlan);
  const plan = revealed?.plan ?? null;

  const refresh = async () => {
    const outcome = await actions.getPlan(goalId);

    if (outcome.status !== "ready") {
      throw new Error("The plan couldn't be read");
    }

    setRevealed(outcome);
  };

  // The first plan read can predate placement's answers.
  const readAgain = useEffectEvent((hasAudience: boolean) => {
    if (plan?.ready && (initialPlan?.plan.ready || hasAudience)) {
      void safeAsync(refresh);
    }
  });

  useEffect(() => {
    readAgain(builtAudience !== undefined);
  }, [builtAudience]);

  const poll = usePoll({
    active:
      (!plan?.ready && !isRunStopped(run)) ||
      plan?.notice === "reading" ||
      isFirstSetComing(revealed?.next ?? null),
    intervalMs: POLL_MS,
    key: String(isPlanMade(run)),
    onPoll: refresh,
    timeoutMs: Infinity,
  });

  if (!revealed && poll.status === "polling") {
    return <StepLoading />;
  }

  // Today waits for this: until it's saved, Today sends the learner back here.
  const markRevealed = async (): Promise<boolean> => {
    const { data: saved } = await safeAsync(() => actions.markPlanRevealed(goalId));
    return saved === true;
  };

  return (
    <PlanWait
      buddy={buddy}
      firstLesson={firstLesson}
      lessonHref={lessonHref}
      library={library}
      notice={
        plan
          ? {
              document: plan.examDocument,
              lastNotice: plan.examDate?.earlierNotice ?? false,
              stopped: getNoticeStop({ poll, run }),
            }
          : undefined
      }
      readWarmUp={actions.readWarmUp}
      run={getWaitRun({ poll, run: run ?? WAITING_RUN })}
      wait={getRevealWait(plan)}
    >
      {revealed && (
        <RevealBody
          goalId={goalId}
          goalName={goalName}
          markRevealed={markRevealed}
          openStop={openStop}
          revealed={revealed}
          toToday={toToday}
        />
      )}
    </PlanWait>
  );
}
