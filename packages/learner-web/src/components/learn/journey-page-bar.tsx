"use client";

import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";

/** `listed`: a learner's sidebar lists the page, so from `lg` it has no way back. */
export function JourneyPageBar({
  listed = false,
  root = false,
  title,
}: {
  listed?: boolean;
  root?: boolean;
  title?: string;
}) {
  return (
    <LearnPageBar
      back={{ href: "/plan" }}
      listed={listed ? "learner" : undefined}
      root={root && "tab"}
      title={title}
    />
  );
}
