import { LoginBarLink } from "@/components/login-bar-link";
import { redirect } from "@/i18n/navigation";
import { GOAL_PARAM, PLAN_PARAM } from "@/lib/public/public-hrefs";
import { readReadyLessons } from "@/lib/ready-lessons/read-ready-lessons";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { StartEntrySkeleton } from "@zoonk/learn/onboarding/onboarding-skeletons";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { LazyStartClientOnRead } from "./lazy-start-client";
import { StartClient } from "./start-client";
import { DRAFT_PARAM, REVIEW_PARAM, START_AGAIN_PARAM } from "./start-params";
import { StartSkeleton } from "./start-skeleton";
import { findGoalInSetup, loadStartView } from "./start-view";

export async function generateMetadata(): Promise<Metadata> {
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
  query: Awaited<PageProps<"/[lang]/start">["searchParams"]>;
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

async function StartContent({ searchParams }: PageProps<"/[lang]/start">) {
  const [language, query] = await Promise.all([lang(), searchParams]);

  const restore = ![PLAN_PARAM, GOAL_PARAM, START_AGAIN_PARAM].some((key) => query[key]);

  const [
    { allowance, canAttach, draft, goalLimit, hasSession, needsAccount, unsent },
    readyLessons,
  ] = await Promise.all([
    loadStartView(readParam(query[DRAFT_PARAM]), restore),
    readReadyLessons(),
  ]);

  const confirmation = await reviewCard(draft, readParam(query[REVIEW_PARAM]));

  // A guest who can't start another goal returns to their unfinished setup.
  const setup = draft?.goalId ?? (needsAccount ? await findGoalInSetup() : null);

  if (setup && !confirmation) {
    redirect({ href: `/start/${setup}`, locale: language });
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
        canAttach={canAttach}
        confirmation={confirmation}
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
export default function StartPage(props: PageProps<"/[lang]/start">) {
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
