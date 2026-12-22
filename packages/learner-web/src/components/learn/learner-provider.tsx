"use client";
import { trackEvent } from "@zoonk/core/analytics/client";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import { type LearnAdapters, LearnProvider } from "@zoonk/learn/learn-provider";
import { useMemo } from "react";
import { loadCountries } from "../../lib/countries/load-countries";
import { useWriteNow } from "../../lib/essays/use-write-now";
import { WorkflowRunFollower } from "../../lib/workflow/workflow-run-follower";
import { useLearnerSite } from "./learner-site";
import { LearningLink } from "./learning-link";
import { useSignUpHref } from "./use-sign-up-href";

const LEARN_ADAPTERS = {
  analytics: { track: trackEvent },
  linkComponent: LearningLink,
  loadCountries,
  routes: { buddy: "/buddy", journey: "/plan", signUp: "/login", today: "/today" },
} satisfies Omit<LearnAdapters, "routes"> & { routes: Partial<LearnAdapters["routes"]> };

export function LearnerProvider({ children }: { children: React.ReactNode }) {
  const { allGoalsHref, upgradeHref } = useLearnerSite();
  const signUp = useSignUpHref();
  const writeNow = useWriteNow();

  const adapters = useMemo(
    (): LearnAdapters => ({
      ...LEARN_ADAPTERS,
      routes: { ...LEARN_ADAPTERS.routes, allGoals: allGoalsHref, signUp, upgrade: upgradeHref },
      writeNow,
    }),
    [allGoalsHref, signUp, upgradeHref, writeNow],
  );

  return (
    <LearnProvider adapters={adapters}>
      <GenerationFollowerProvider follower={WorkflowRunFollower}>
        {children}
      </GenerationFollowerProvider>
    </LearnProvider>
  );
}
