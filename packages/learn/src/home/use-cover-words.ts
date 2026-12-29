"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import { useQuestionCount, useStopTitle } from "../_components/stop-copy";
import { useFormatDuration } from "../_utils/time-format";

/** What's next in words: its name and the one line that makes someone want to open it. */
export function useCoverWords() {
  const t = useExtracted();
  const title = useStopTitle();
  const formatDuration = useFormatDuration();
  const questionCount = useQuestionCount();

  const facts = ({ kind, minutes, questions }: GoalStop): string | null =>
    [minutes && formatDuration(minutes), questions && questionCount(questions, kind)]
      .filter(Boolean)
      .join(FACT_SEPARATOR) || null;

  const line = (stop: GoalStop): string | null => {
    switch (stop.kind) {
      case "call":
      case "lesson":
        return stop.line ?? stop.summary;
      case "essay":
      case "mock":
      case "test":
        return facts(stop) ?? stop.summary;
      case "review":
        return stop.questions
          ? t({
              description: "Under “Review”, on the screen that offers it as what to do next.",
              message:
                "{count, plural, one {# question on what you’ve learned.} other {# questions on what you’ve learned.}}",
              values: { count: stop.questions },
            })
          : null;
      case "trickster":
        return t({
          description:
            "What the Trickster, a playful rival the learner fights with right answers, says under his name to dare them. In quotation marks, as his own words.",
          message: "“Think you’ve got all this? Show me.”",
        });
      case "mistakes":
      case "practice":
        return stop.summary;
      default:
        return stop.kind satisfies never;
    }
  };

  return (stop: GoalStop) => ({ line: line(stop), title: title(stop) });
}
