"use client";

import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { InheritedLearnMessages } from "@/i18n/learn-messages/learn-messages";
import { useGoalLimitText } from "@zoonk/learn/onboarding/goal-errors";
import { type GoalLimit } from "@zoonk/learn/onboarding/onboarding-actions";
import { cn } from "@zoonk/ui/lib/utils";

function LimitWords({ limit }: { limit: GoalLimit }) {
  const said = useGoalLimitText(limit);
  return <span className={cn(said.hidden && "invisible")}>{said.text}</span>;
}

/**
 * What a limit says, in the app's words for it: loaded only once a question is refused, since a
 * public page carries only its own catalog.
 */
export function AskLimitWords({ limit }: { limit: GoalLimit }) {
  return (
    <InheritedLearnMessages>
      <MainLearnProvider>
        <LimitWords limit={limit} />
      </MainLearnProvider>
    </InheritedLearnMessages>
  );
}
