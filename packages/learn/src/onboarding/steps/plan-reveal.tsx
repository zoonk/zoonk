"use client";

import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { type OnboardingView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type OnboardingGuide } from "@zoonk/core/view-models/onboarding/onboarding-guide-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useState } from "react";
import { type LessonLimit } from "../../_components/help-limit-notice";
import { usePageVisit } from "../../_utils/use-page-visit";
import { usePoll } from "../../_utils/use-poll";
import { type GenerationFirstLesson, type GenerationRun } from "../../generation/generation-run";
import { type StoryFacts } from "../../how-it-works/beat-picture";
import { HowItWorks } from "../../how-it-works/how-it-works";
import { type Story, useStory } from "../../how-it-works/use-story";
import { usePlayMissionDone } from "../../missions/mission-done-context";
import { type OnboardingActions, type OpenStop, type RevealedPlan } from "../onboarding-actions";
import { PlanWait } from "./plan-wait";
import { RevealBody, getFirstSet } from "./reveal-body";
import { getSetupWait } from "./setup-wait";
import { StepLoading } from "./step-parts";
import {
  WAITING_RUN,
  type WaitStop,
  getNoticeStop,
  getRunStop,
  getWaitRun,
  isPlanMade,
  isRunStopped,
} from "./wait-run";

const POLL_MS = 3000;

/** The first lessons are still being chosen, or the first one is still being written. */
function isFirstSetComing(next: RevealedPlan["next"]): boolean {
  return next?.status === "preparing" || getFirstSet(next)?.stop.wait === "writing";
}

function useRevealedPlan({
  actions,
  builtAudience,
  goalId,
  initialPlan,
  onAsking,
  run,
  tailor,
}: {
  actions: Pick<OnboardingActions, "getPlan">;
  builtAudience?: string;
  goalId: string;
  initialPlan: RevealedPlan | null;
  onAsking: (asking: OnboardingView) => void;
  run: GenerationRun | null;
  tailor: boolean;
}) {
  const [revealed, setRevealed] = useState(initialPlan);
  const plan = revealed?.plan ?? null;

  const { here } = usePageVisit();

  const active =
    (!plan?.ready && !isRunStopped(run)) ||
    plan?.notice === "reading" ||
    isFirstSetComing(revealed?.next ?? null);

  const readPlan = async (signal?: AbortSignal) => {
    const stayed = here.current;
    const outcome = await actions.getPlan(goalId, tailor);

    if (outcome.status !== "ready") {
      throw new Error("The plan couldn't be read");
    }

    if (signal?.aborted || !stayed()) {
      return;
    }

    if (outcome.asking) {
      onAsking(outcome.asking);
      return;
    }

    setRevealed(outcome);
  };

  // The first plan read can predate placement's answers.
  const readAgain = useEffectEvent((hasAudience: boolean) => {
    if (!active && plan?.ready && (initialPlan?.plan.ready || hasAudience) && here.current()) {
      void safeAsync(readPlan);
    }
  });

  useEffect(() => {
    readAgain(builtAudience !== undefined);
  }, [builtAudience]);

  const poll = usePoll({
    active,
    here,
    intervalMs: POLL_MS,
    key: `${plan?.ready || isPlanMade(run)}:${builtAudience}`,
    onPoll: readPlan,
    timeoutMs: Infinity,
  });

  return { plan, poll, revealed };
}

/** The plan, or the story of how it works while the learner who asked for it is in it. */
function ShownPlan({
  facts,
  story,
  ...reveal
}: Omit<React.ComponentProps<typeof RevealBody>, "onHowItWorks"> & {
  facts: StoryFacts | null;
  story: Story;
}) {
  const [asksHow, setAsksHow] = useState(false);

  if (facts && asksHow && story.state === "open") {
    return <HowItWorks facts={facts} story={story} />;
  }

  const open = () => {
    story.open();
    setAsksHow(true);
  };

  return (
    <RevealBody {...reveal} onHowItWorks={facts && story.state !== "told" ? open : undefined} />
  );
}

type PlanRevealGoal = Pick<GoalView, "displayName" | "id" | "kind">;
type PlanRevealExam = Pick<OnboardingView, "examSubjects" | "examWorth">;

/** Null for a later goal: whoever has a plan already knows how one works. */
function getStoryFacts({
  exam: { examSubjects, examWorth },
  firstLesson,
  guide,
}: {
  exam: PlanRevealExam;
  firstLesson: GenerationFirstLesson | null;
  guide: OnboardingGuide;
}): StoryFacts | null {
  return guide.firstGoal
    ? {
        // The run names the lesson after this guide was read.
        firstLesson: firstLesson?.title ?? guide.lesson.title,
        subjects: examSubjects.map(({ name, shortName }) => shortName ?? name),
        worth: examWorth,
      }
    : null;
}

export function PlanReveal({
  actions,
  builtAudience,
  exam,
  firstLesson,
  goal,
  guide,
  initialPlan,
  lessonHref,
  lessonLimit = null,
  lessonStop = null,
  onAsking,
  onTailor,
  openStop,
  planRevealed,
  run,
  subject,
  tailor,
  toLearn,
}: {
  actions: Pick<OnboardingActions, "getPlan" | "markPlanRevealed">;
  /** Whom the plan's lessons are written for; the plan is read again when it changes. */
  builtAudience?: string;
  /** What the exam covers, for the story of how the plan works; empty lists for any other goal. */
  exam: PlanRevealExam;
  firstLesson: GenerationFirstLesson | null;
  goal: PlanRevealGoal;
  guide: OnboardingGuide;
  initialPlan: RevealedPlan | null;
  lessonHref: (lessonId: string) => string;
  /** What holds lesson 1, where the learner came for it: a plan's own reveal shows the plan first. */
  lessonLimit?: LessonLimit | null;
  /** Lesson 1's reads stopped, so a lesson 1 still being written may be ready already. */
  lessonStop?: WaitStop | null;
  /** A question the goal can't be planned without came up while the plan was awaited. */
  onAsking: (asking: OnboardingView) => void;
  onTailor?: () => void;
  openStop: OpenStop;
  planRevealed?: boolean;
  run: GenerationRun | null;
  subject: string;
  tailor: boolean;
  toLearn: () => void;
}) {
  const { plan, poll, revealed } = useRevealedPlan({
    actions,
    builtAudience,
    goalId: goal.id,
    initialPlan,
    onAsking,
    run,
    tailor,
  });

  const [shows, setShows] = useState<"plan" | "wait" | null>(null);
  const playMissionDone = usePlayMissionDone();
  const story = useStory({ goalId: goal.id, kind: goal.kind });

  const facts = getStoryFacts({ exam, firstLesson, guide });

  const followed = getWaitRun({ poll, run: run ?? WAITING_RUN });

  const wait = getSetupWait({
    firstLesson,
    limit: lessonLimit,
    plan: { readingNotice: plan?.notice === "reading", ready: plan?.ready ?? false },
    planRevealed,
    stop: (plan?.ready ? getNoticeStop({ poll, run }) : getRunStop(followed)) ?? lessonStop,
  });

  if (shows === null && plan) {
    setShows(wait.kind === "planReady" ? "plan" : "wait");
  }

  if (!revealed && poll.status === "polling") {
    return <StepLoading />;
  }

  // Learn waits for this: until it's saved, Learn sends the learner back here.
  const markRevealed = async (): Promise<boolean> => {
    const { data: saved } = await safeAsync(() => actions.markPlanRevealed(goal.id));
    return Boolean(saved);
  };

  if (revealed && shows === "plan") {
    return (
      <ShownPlan
        facts={facts}
        goalId={goal.id}
        goalName={goal.displayName}
        markRevealed={markRevealed}
        onTailor={onTailor}
        openStop={openStop}
        revealed={revealed}
        story={story}
        toLearn={toLearn}
      />
    );
  }

  return (
    <PlanWait
      goalId={goal.id}
      goalKind={goal.kind}
      guide={guide}
      lessonHref={lessonHref}
      notice={plan && { lastNotice: plan.examDate?.earlierNotice ?? false }}
      onSeePlan={async () => {
        // See plan is the press that counts "See your plan": its mission plays before the plan.
        const { data: saved } = await safeAsync(() => actions.markPlanRevealed(goal.id));
        playMissionDone(saved?.onboardingMissions, () => setShows("plan"));
      }}
      run={followed}
      story={story}
      storyFacts={facts}
      subject={subject}
      wait={wait}
    />
  );
}
