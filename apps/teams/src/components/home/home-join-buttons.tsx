"use client";

import { JoinButtons } from "@/components/people/join-buttons";
import { useSettle } from "./queue-context";

/** What was said stays on the cover. */
export function HomeJoinButtons(props: Omit<React.ComponentProps<typeof JoinButtons>, "onAnswer">) {
  return <JoinButtons {...props} onAnswer={useSettle()} />;
}
