"use client";

import { useRouter } from "@/i18n/navigation";
import { loadCountries } from "@/lib/countries/load-countries";
import { useWriteNow } from "@/lib/essays/use-write-now";
import { WorkflowRunFollower } from "@/lib/workflow/workflow-run-follower";
import { trackEvent } from "@zoonk/core/analytics/client";
import { GenerationFollowerProvider } from "@zoonk/learn/generation/generation-follower";
import { type LearnAdapters, LearnProvider } from "@zoonk/learn/learn-provider";
import { useMemo } from "react";
import { LearningLink } from "./learning-link";
import { change, dates, undo } from "./mock-schedule-requests";
import { useSignUpHref } from "./use-sign-up-href";

const MAIN_LEARN_ADAPTERS: LearnAdapters = {
  analytics: { track: trackEvent },
  linkComponent: LearningLink,
  loadCountries,
  routes: {
    buddy: "/buddy",
    journey: "/plan",
    signUp: "/login",
    today: "/today",
    upgrade: "/subscription",
  },
};

export function MainLearnProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const signUp = useSignUpHref();
  const writeNow = useWriteNow();

  const adapters = useMemo(
    (): LearnAdapters => ({
      ...MAIN_LEARN_ADAPTERS,
      mockSchedule: {
        change,
        dates,
        showToday: () => {
          router.replace("/today");
          router.refresh();
        },
        undo,
      },
      routes: { ...MAIN_LEARN_ADAPTERS.routes, signUp },
      writeNow,
    }),
    [router, signUp, writeNow],
  );

  return (
    <LearnProvider adapters={adapters}>
      <GenerationFollowerProvider follower={WorkflowRunFollower}>
        {children}
      </GenerationFollowerProvider>
    </LearnProvider>
  );
}
