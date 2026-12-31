"use client";

import { type LearnAdapters, LearnProvider } from "@zoonk/learn/learn-provider";
import { loadCountries } from "@zoonk/learner-web/lib/countries/load-countries";
import { ReasonProvider } from "../reason/reason-provider";
import { SecondStepProvider } from "../second-step/second-step-provider";
import { SchoolLink } from "./school-link";

const ADAPTERS: LearnAdapters = {
  // Children use these screens, so nothing they press is recorded.
  analytics: { track: () => null },
  linkComponent: SchoolLink,
  loadCountries,
  // The kit names a learner's pages; a school has only Today.
  routes: {
    buddy: "/today",
    learn: "/today",
    practice: "/today",
    signUp: "/login",
    stages: "/today",
  },
};

/** Around every signed-in screen: the frame's pages, and a full-screen one from its own layout. */
export function SchoolProviders({ children }: { children: React.ReactNode }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <SecondStepProvider>
        <ReasonProvider>{children}</ReasonProvider>
      </SecondStepProvider>
    </LearnProvider>
  );
}
