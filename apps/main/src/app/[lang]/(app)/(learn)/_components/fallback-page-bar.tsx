"use client";

import { JourneyPageBar } from "@zoonk/learner-web/components/learn/journey-page-bar";
import { useIsTabRoot } from "./learn-tab-navigation";

export function FallbackPageBar() {
  return useIsTabRoot() ? null : <JourneyPageBar />;
}
