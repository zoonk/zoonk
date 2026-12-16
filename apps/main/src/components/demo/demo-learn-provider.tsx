"use client";

import { type LearnAdapters, LearnProvider } from "@zoonk/learn/learn-provider";
import { PreviewLink } from "@zoonk/player/preview/preview-link";
import { type ReactNode } from "react";

/** Nothing on a demo goes anywhere or tracks anything: its links stay put. */
const DEMO_ADAPTERS: LearnAdapters = {
  analytics: { track: () => null },
  linkComponent: PreviewLink,
  loadCountries: () => Promise.resolve(null),
  routes: {
    buddy: "#",
    journey: "#",
    signUp: "/start",
    speaking: "#",
    today: "#",
    upgrade: "/pricing",
  },
};

/** The product's screens as examples, which change nothing when pressed. */
export function DemoLearnProvider({ children }: { children: ReactNode }) {
  return <LearnProvider adapters={DEMO_ADAPTERS}>{children}</LearnProvider>;
}
