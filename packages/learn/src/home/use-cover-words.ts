"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useExtracted } from "next-intl";
import { useStopAbout, useStopFacts, useStopTitle } from "../_components/stop-copy";

/** What's next in words: its name and the one line that makes someone want to open it. */
export function useCoverWords() {
  const t = useExtracted();
  const title = useStopTitle();
  const about = useStopAbout();
  const facts = useStopFacts();

  const line = (stop: GoalStop): string | null => {
    switch (stop.kind) {
      case "essay":
      case "mock":
      case "test":
        return facts(stop) ?? about(stop);
      case "review":
        return stop.questions
          ? t({
              description: "Under “Review”, on the screen that offers it as what to do next.",
              message:
                "{count, plural, one {# question on what you’ve learned.} other {# questions on what you’ve learned.}}",
              values: { count: stop.questions },
            })
          : null;
      case "call":
      case "lesson":
      case "mistakes":
      case "practice":
      case "trickster":
        return about(stop);
      default:
        return stop.kind satisfies never;
    }
  };

  return (stop: GoalStop) => ({ line: line(stop), title: title(stop) });
}
