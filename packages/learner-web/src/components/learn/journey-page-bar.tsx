"use client";

import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";

export function JourneyPageBar({ root = false, title }: { root?: boolean; title?: string }) {
  return <LearnPageBar back={{ href: "/plan" }} root={root && "tab"} title={title} />;
}
