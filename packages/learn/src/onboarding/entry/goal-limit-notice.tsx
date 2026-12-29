"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";
import { useLiveWords } from "../../_components/comes-back-words";
import { GateWords, SubscribeGate, SubscribeMainLink } from "../../_components/subscribe-gate";
import { useLearnRoutes } from "../../learn-context";
import { LearnLink } from "../../learn-link";
import { useGoalLimitWords } from "../goal-errors";
import { type GoalLimit, type GoalLimitReason } from "../onboarding-actions";
import { ONBOARDING_ACTION_LINK_CLASS, OnboardingActions } from "../onboarding-frame";

export function isPlusGoalLimit(reason: GoalLimitReason): boolean {
  return reason === "activeGoals" || reason === "monthlyGoals";
}

/** What the gate says when the learner's plan has no room for another goal. */
function usePlusLimitWords(
  limit: GoalLimit,
): { line?: string; provisional?: boolean; title: string } | null {
  const { line, provisional, title } = useLiveWords(useGoalLimitWords()(limit));
  return isPlusGoalLimit(limit.reason) && title ? { line, provisional, title } : null;
}

function PlanLink({ className }: { className: string }) {
  const t = useExtracted();
  const routes = useLearnRoutes();
  const words = t("See plan");

  return routes.allGoals ? (
    <DocumentLink className={className} href={routes.allGoals}>
      {words}
    </DocumentLink>
  ) : (
    <LearnLink className={className} href={routes.stages}>
      {words}
    </LearnLink>
  );
}

/** The gate a learner meets on trying to start a goal their plan has no room for. */
export function GoalLimitNotice({ limit }: { limit: GoalLimit }) {
  const words = usePlusLimitWords(limit);

  if (!words) {
    return null;
  }

  return (
    <SubscribeGate
      action={
        limit.reason === "activeGoals" && (
          <PlanLink className={buttonVariants({ size: "sm", variant: "outline" })} />
        )
      }
      isLimit
      provisional={words.provisional}
      title={words.title}
    >
      {words.line}
    </SubscribeGate>
  );
}

/**
 * The gate as an onboarding screen's bar: Subscribe as the main action, and All stages, where a goal
 * can be paused, before it. `words` puts the gate's words over the bar, for a screen whose own title
 * isn't the gate's.
 */
export function GoalLimitBar({ limit, words }: { limit: GoalLimit; words?: boolean }) {
  const said = usePlusLimitWords(limit);

  if (!said) {
    return null;
  }

  return (
    <OnboardingActions
      note={
        words && <GateWords line={said.line} provisional={said.provisional} title={said.title} />
      }
    >
      {limit.reason === "activeGoals" && (
        <PlanLink className={ONBOARDING_ACTION_LINK_CLASS.other} />
      )}
      <SubscribeMainLink />
    </OnboardingActions>
  );
}
