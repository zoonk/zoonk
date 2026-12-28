import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { StartEntrySkeleton } from "@zoonk/learn/onboarding/onboarding-skeletons";
import { GOAL_PARAM } from "@zoonk/utils/typed-words-params";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { LoginBarLink } from "../components/login-bar-link";
import { redirect } from "../i18n/navigation";
import { type RouteProps } from "../i18n/route-props";
import { PLAN_PARAM } from "../lib/goals/goal-start-hrefs";
import { readReadyLessons } from "../lib/ready-lessons/read-ready-lessons";
import { LazyStartClientOnRead } from "./lazy-start-client";
import { StartClient } from "./start-client";
import { DRAFT_PARAM, REVIEW_PARAM, START_AGAIN_PARAM } from "./start-params";
import { StartSkeleton } from "./start-skeleton";
import { loadStartView } from "./start-view";

export async function getStartMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t(
      "Write what you want to achieve in your own words. Zoonk asks only what’s missing and builds your plan. Start free, no account needed.",
    ),
    title: t("Start with your goal"),
  };
}

function readParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

/**
 * "Start over" comes back here with a new key, so nothing typed before is kept, and opening another
 * draft or a confirmed card, or a link with other words or another plan, shows those.
 */
function getStartKey({
  draftId,
  goal,
  owner,
  plan,
  query,
}: {
  draftId?: string;
  goal: string;
  owner?: string;
  plan: string | null;
  query: Awaited<RouteProps["searchParams"]>;
}) {
  return `${owner ?? ""}:${readParam(query[START_AGAIN_PARAM]) ?? "start"}:${draftId ?? ""}:${String(query[REVIEW_PARAM])}:${goal}:${plan ?? ""}`;
}

async function reviewCard(
  draft: React.ComponentProps<typeof StartClient>["initialDraft"],
  review: string | null,
) {
  if (!draft?.goalId || draft.goalId !== review?.split(",")[0]) {
    return null;
  }

  const setup = await getPathOnboarding({ goalId: draft.goalId });

  if (
    setup.status !== "ready" ||
    setup.onboarding.planRevealed ||
    setup.onboarding.goalIds.join(",") !== review
  ) {
    return null;
  }

  const { goalIds } = setup.onboarding;

  // A confirmed card's guide is its goal's: the draft has none once the goal exists.
  const card = {
    ...draft,
    activeGoalsLeft: draft.activeGoalsLeft === null ? null : draft.activeGoalsLeft + goalIds.length,
    guide: draft.guide ?? setup.onboarding.guide,
  };

  return { draft: card, goalIds };
}

async function StartContent({ searchParams }: RouteProps) {
  const [language, query] = await Promise.all([lang(), searchParams]);

  const restore = ![PLAN_PARAM, GOAL_PARAM, START_AGAIN_PARAM].some((key) => query[key]);

  const [
    { allowance, buddy, canAttach, coveredBy, draft, goalLimit, hasSession, needsAccount, unsent },
    readyLessons,
  ] = await Promise.all([
    loadStartView(readParam(query[DRAFT_PARAM]), restore),
    readReadyLessons(),
  ]);

  const confirmation = await reviewCard(draft, readParam(query[REVIEW_PARAM]));

  if (draft?.goalId && !confirmation) {
    redirect({ href: `/start/${draft.goalId}`, locale: language });
  }

  const plan = readParam(query[PLAN_PARAM]);
  const goal = readParam(query[GOAL_PARAM]) ?? "";
  const Client = draft?.status === "understood" ? LazyStartClientOnRead : StartClient;

  return (
    <OnboardingPage
      backHref={hasSession ? "/today" : "/"}
      barEnd={hasSession ? null : <LoginBarLink className="lg:hidden" edge="end" />}
    >
      <Client
        key={getStartKey({ draftId: draft?.id, goal, owner: unsent?.owner, plan, query })}
        allowance={allowance}
        learnerBuddy={buddy}
        canAttach={canAttach}
        confirmation={confirmation}
        coveredBy={coveredBy}
        defaultGoal={goal}
        goalLimit={goalLimit}
        initialDraft={draft}
        needsAccount={needsAccount}
        unsent={draft && unsent?.sources.length ? null : unsent}
        planId={plan && isUuid(plan) ? plan : null}
        readyLessons={readyLessons}
      />
    </OnboardingPage>
  );
}

/** `?goal=` only fills the box: reading a goal starts from the learner's own tap. */
export function StartPage(props: RouteProps) {
  // The skeleton follows the address (a goal on its way shows the wait's shape), which the
  // prerendered page doesn't know: there it's the first screen's.
  return (
    <Suspense
      fallback={
        <OnboardingPage backHref="/today">
          <Suspense fallback={<StartEntrySkeleton />}>
            <StartSkeleton />
          </Suspense>
        </OnboardingPage>
      }
    >
      <StartContent {...props} />
    </Suspense>
  );
}
