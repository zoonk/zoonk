"use client";

import { type PathLinkOutline } from "@zoonk/core/plans/plan-link-contract";
import { useExtracted } from "next-intl";
import { PATH_ROW_CLASS, PATH_ROW_LEADING_CLASS, PathRowBody } from "../journey/path-rows";
import { PathStageNode, railProps } from "../journey/rail";
import { useLessonCount } from "./use-bases-texts";

type SharedTopic = PathLinkOutline["topics"][number];

function SharedTopicRow({
  edge,
  showLessonCounts,
  topic,
}: {
  edge?: "end" | "start";
  showLessonCounts: boolean;
  topic: SharedTopic;
}) {
  const lessonCount = useLessonCount();

  return (
    <li>
      <div className={PATH_ROW_CLASS} data-slot="path-row" {...railProps("ahead", edge)}>
        <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
          <PathStageNode mark="untouched" />
        </span>
        <PathRowBody
          value={
            showLessonCounts && (
              <span className="text-muted-foreground font-mono tabular-nums">
                {lessonCount(topic.lessons)}
              </span>
            )
          }
        >
          <span className="font-semibold tracking-[-0.01em]">{topic.name}</span>
        </PathRowBody>
      </div>
    </li>
  );
}

function getEdge(index: number, lastIndex: number): "end" | "start" | undefined {
  if (index === 0) {
    return "start";
  }

  return index === lastIndex ? "end" : undefined;
}

/** A shared plan's topics on the rail, in the order they're studied. Nobody has walked it yet. */
export function SharedPlanPath({
  showLessonCounts,
  topics,
}: {
  showLessonCounts: boolean;
  topics: readonly SharedTopic[];
}) {
  const t = useExtracted();
  const lastIndex = topics.length - 1;

  return (
    <ol aria-label={t("Topics")} className="flex flex-col" data-slot="shared-plan-path">
      {topics.map((topic, index) => (
        <SharedTopicRow
          edge={getEdge(index, lastIndex)}
          // oxlint-disable-next-line react/no-array-index-key -- A shared plan's topics are fixed; their order is their identity.
          key={index}
          showLessonCounts={showLessonCounts}
          topic={topic}
        />
      ))}
    </ol>
  );
}
