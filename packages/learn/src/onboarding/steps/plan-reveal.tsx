"use client";

import { type PlanView } from "@zoonk/core/plans/plan-view-contract";
import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { type PlanRevealDays } from "@zoonk/core/view-models/today/get-plan-reveal-today";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useState } from "react";
import { usePoll } from "../../_utils/use-poll";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { type GenerationFirstLesson, type GenerationRun } from "../../generation/generation-run";
import { type PlanActions, type PlanGoal, PlanScreenProvider } from "../../plan/plan-context";
import { PlanSheetHosts } from "../../plan/plan-sheet-hosts";
import { type OnboardingActions, type RevealedPlan } from "../onboarding-actions";
import { type LibraryCourseLink, PlanWait } from "./plan-wait";
import { RevealBody } from "./reveal-body";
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

export function PlanReveal({
  actions,
  buddy,
  firstLesson,
  focusTestHref,
  goal,
  goalId,
  initialPlan,
  isGuest,
  lessonHref,
  library,
  planActions,
  planLinkHref,
  run,
  signUpHref,
  toToday,
}: {
  actions: OnboardingActions;
  buddy?: LearnBuddy | null;
  firstLesson: GenerationFirstLesson | null;
  focusTestHref: string;
  goal: PlanGoal;
  goalId: string;
  initialPlan: RevealedPlan | null;
  isGuest: boolean;
  lessonHref: (lessonId: string) => string;
  library: LibraryCourseLink | null;
  planActions: Omit<PlanActions, "readPlanAgain">;
  planLinkHref: (planId: string) => string;
  run: GenerationRun | null;
  signUpHref: string;
  toToday: () => void;
}) {
  const [plan, setPlan] = useState<PlanView | null>(initialPlan?.plan ?? null);
  const [reveal, setReveal] = useState<PlanRevealDays | null>(initialPlan?.reveal ?? null);
  const [syllabus, setSyllabus] = useState<SyllabusView | null>(initialPlan?.syllabus ?? null);
  const [read, setRead] = useState(initialPlan !== null);

  const refresh = async () => {
    const outcome = await actions.getPlan(goalId);

    if (outcome.status !== "ready") {
      throw new Error("The plan couldn't be read");
    }

    setPlan(outcome.plan);
    setReveal(outcome.reveal);
    setSyllabus(outcome.syllabus);
    setRead(true);
  };

  const readingNotice = plan?.notice === "reading";
  const wait = getRevealWait(plan);

  // The first plan read can predate placement's answers.
  const readAgain = useEffectEvent((hasAudience: boolean) => {
    if (plan?.ready && (initialPlan?.plan.ready || hasAudience)) {
      void safeAsync(refresh);
    }
  });

  const builtAudience = goal.audience?.built;

  useEffect(() => {
    readAgain(builtAudience !== undefined);
  }, [builtAudience]);

  const poll = usePoll({
    active: (!plan?.ready && !isRunStopped(run)) || readingNotice,
    intervalMs: POLL_MS,
    key: String(isPlanMade(run)),
    onPoll: refresh,
    timeoutMs: Infinity,
  });

  const isLoading = !read && poll.status === "polling";

  const waitRun = getWaitRun({ poll, run: run ?? WAITING_RUN });

  if (isLoading) {
    return <StepLoading />;
  }

  // Today waits for this: until it's saved, Today sends the learner back here.
  const markRevealed = async (): Promise<boolean> => {
    const { data: saved } = await safeAsync(() => actions.markPlanRevealed(goalId));
    return saved === true;
  };

  const start = async (): Promise<boolean> => {
    const saved = await markRevealed();

    if (saved) {
      toToday();
    }

    return saved;
  };

  async function refreshAfter<T>(change: Promise<T>): Promise<T> {
    const done = await change;
    await safeAsync(refresh);
    return done;
  }

  const refreshingActions: PlanActions = {
    adviseOnBases: planActions.adviseOnBases,
    change: (operations) => refreshAfter(planActions.change(operations)),
    chooseExamOption: (input) => refreshAfter(planActions.chooseExamOption(input)),
    chooseTools: (input) => refreshAfter(planActions.chooseTools(input)),
    decide: (input) => refreshAfter(planActions.decide(input)),
    findTimeToCover: planActions.findTimeToCover,
    preview: planActions.preview,
    readPlanAgain: () => void safeAsync(refresh),
  };

  return (
    <PlanWait
      buddy={buddy}
      firstLesson={firstLesson}
      lessonHref={lessonHref}
      library={library}
      next="plan"
      notice={
        plan
          ? {
              document: plan.examDocument,
              lastNotice: plan.schedule.targetDateEarlierNotice,
              stopped: getNoticeStop({ poll, run }),
            }
          : undefined
      }
      readWarmUp={actions.readWarmUp}
      run={waitRun}
      wait={wait}
    >
      {plan && (
        <PlanScreenProvider
          value={{
            actions: refreshingActions,
            focusTestHref,
            goal,
            plan,
            shareHref: planLinkHref(plan.planId),
          }}
        >
          <PlanSheetHosts>
            <RevealBody
              buddy={buddy}
              goalId={goalId}
              isGuest={isGuest}
              markRevealed={markRevealed}
              onStart={start}
              refresh={() => void safeAsync(refresh)}
              signUpHref={signUpHref}
              reveal={reveal}
              syllabus={syllabus}
            />
          </PlanSheetHosts>
        </PlanScreenProvider>
      )}
    </PlanWait>
  );
}
