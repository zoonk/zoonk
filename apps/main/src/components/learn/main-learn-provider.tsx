"use client";
import { loadCountries } from "@/lib/countries/load-countries";
import { useWriteNow } from "@/lib/essays/use-write-now";
import { onNavigationStart } from "@/lib/session/tap-answer";
import { WorkflowRunFollower } from "@/lib/workflow/workflow-run-follower";
import { trackEvent } from "@zoonk/core/analytics/client";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import { type LearnAdapters, LearnProvider } from "@zoonk/learn/learn-provider";
import { useMemo } from "react";
import { LearningLink } from "./learning-link";
import { useSignUpHref } from "./use-sign-up-href";

const MAIN_LEARN_ADAPTERS: LearnAdapters = {
  analytics: { track: trackEvent },
  linkComponent: LearningLink,
  loadCountries,
  onNavigate: onNavigationStart,
  routes: {
    buddy: "/buddy",
    journey: "/plan",
    signUp: "/login",
    speaking: "/speaking",
    today: "/today",
    upgrade: "/subscription",
  },
};

export function MainLearnProvider({ children }: { children: React.ReactNode }) {
  const signUp = useSignUpHref();
  const writeNow = useWriteNow();

  const adapters = useMemo(
    (): LearnAdapters => ({
      ...MAIN_LEARN_ADAPTERS,
      routes: { ...MAIN_LEARN_ADAPTERS.routes, signUp },
      writeNow,
    }),
    [signUp, writeNow],
  );

  return (
    <LearnProvider adapters={adapters}>
      <GenerationFollowerProvider follower={WorkflowRunFollower}>
        {children}
      </GenerationFollowerProvider>
    </LearnProvider>
  );
}
