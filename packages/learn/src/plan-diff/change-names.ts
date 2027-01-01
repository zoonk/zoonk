"use client";

import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { useExtracted, useFormatter } from "next-intl";
import { toTopicWords } from "../syllabus/topic-number";

type PathEffect = NonNullable<PathChangeView["effect"]>;

export type AudienceMove = NonNullable<NonNullable<PlanChangeView["effect"]>["audience"]>;

/**
 * What a change does to a plan: its lessons and topics, its chapters' order, or whom the lessons
 * ahead are written for.
 */
export type ChangeEffect = Pick<PathEffect, "lessonsAdded" | "lessonsRemoved"> & {
  audience?: AudienceMove;
  chapters?: PathEffect["chapters"];
  topics?: readonly string[];
};

const TOPICS_NAMED = 3;

/** The first few topics, then how many more: a change never lists every topic. */
export function useTopicNames() {
  const t = useExtracted();
  const format = useFormatter();

  return (topics: readonly string[]): string => {
    const named = topics
      .slice(0, TOPICS_NAMED)
      .map((topic) =>
        t({
          description: "One topic title in a list of topics affected by a plan change",
          message: "“{topic}”",
          values: { topic: toTopicWords(topic) },
        }),
      );

    const count = topics.length - named.length;

    return count === 0
      ? format.list(named, { type: "conjunction" })
      : t("{names} and {count, plural, one {# more topic} other {# more topics}}", {
          count,
          names: named.join(", "),
        });
  };
}
