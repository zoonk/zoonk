import { LoginBarLink } from "@/components/login-bar-link";
import { redirect } from "@/i18n/navigation";
import { GOAL_PARAM, PLAN_PARAM } from "@/lib/public/public-hrefs";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { StartEntrySkeleton } from "@zoonk/learn/onboarding/onboarding-skeletons";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { StartClient } from "./start-client";
import { DRAFT_PARAM, START_AGAIN_PARAM } from "./start-params";
import { StartSkeleton } from "./start-skeleton";
import { findGoalInSetup, loadStartView } from "./start-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t(
      "Write what you want to achieve in your own words. Zoonk asks only what's missing and builds your plan. Start free, no account needed.",
    ),
    title: t("Start with your goal"),
  };
}

function readParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

async function reviewCard(
  draft: NonNullable<React.ComponentProps<typeof StartClient>["initialDraft"]>,
  review: string | null,
) {
  if (!draft.goalId || draft.goalId !== review?.split(",")[0]) {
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

  const card = {
    ...draft,
    activeGoalsLeft: draft.activeGoalsLeft === null ? null : draft.activeGoalsLeft + goalIds.length,
  };

  return { draft: card, goalIds };
}

async function StartContent({ searchParams }: PageProps<"/[lang]/start">) {
  const [language, query] = await Promise.all([lang(), searchParams]);

  const { allowance, canAttach, draft, goalLimit, hasSession, needsAccount } = await loadStartView(
    readParam(query[DRAFT_PARAM]),
  );

  const confirmation = draft?.goalId ? await reviewCard(draft, readParam(query.review)) : null;

  if (draft?.goalId && !confirmation) {
    redirect({ href: `/start/${draft.goalId}`, locale: language });
  }

  // A guest can't start another goal, so their goal still being set up is what this page means.
  const setup = needsAccount && !confirmation ? await findGoalInSetup() : null;

  if (setup) {
    redirect({ href: `/start/${setup}`, locale: language });
  }

  const plan = readParam(query[PLAN_PARAM]);
  const goal = readParam(query[GOAL_PARAM]) ?? "";

  return (
    <OnboardingPage
      backHref={hasSession ? "/today" : "/"}
      barEnd={hasSession ? null : <LoginBarLink className="lg:hidden" edge="end" />}
    >
      <StartClient
        // "Start over" comes back here with a new key, so nothing typed before is kept, and
        // opening another draft, or a link with other words or another plan, shows those.
        key={`${readParam(query[START_AGAIN_PARAM]) ?? "start"}:${draft?.id ?? ""}:${goal}:${plan ?? ""}`}
        allowance={allowance}
        canAttach={canAttach}
        confirmation={confirmation}
        defaultGoal={goal}
        goalLimit={goalLimit}
        initialDraft={draft}
        needsAccount={needsAccount}
        planId={plan && isUuid(plan) ? plan : null}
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
