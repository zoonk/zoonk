"use client";

import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { ExplainLine, ExplainLines } from "../_components/activity-explain-lines";
import { expectedInteraction } from "../_utils/activity-expected";
import { type ActivityCheckedProps } from "../activity-renderer";
import { misplacedItems } from "./categorize-placements";

function MisplacedItem({ group, item }: { group: string; item: string }) {
  const t = useExtracted();
  const groupText = () => <LessonRichText text={group} />;
  const itemText = () => <LessonRichText text={item} />;

  return t.rich("<item></item> belongs in <group></group>.", { group: groupText, item: itemText });
}

/** The group each misplaced card belongs in, and why. */
export function CategorizeExplain({
  answer,
  content,
  expected,
}: ActivityCheckedProps<"categorize">) {
  const { groups, items } = content.fields;

  const pairs =
    expectedInteraction(expected ?? getActivityExpected(content), "assignment")?.pairs ?? {};

  const placements = answer?.kind === "assignment" ? answer.pairs : {};

  return (
    <ExplainLines>
      {misplacedItems({ expected: pairs, items, placements }).map((item) => (
        <ExplainLine
          key={item.id}
          note={
            <LessonRichText
              text={(expected?.kind === "interaction" && expected.reasons?.[item.id]) || item.why}
            />
          }
        >
          <MisplacedItem
            group={groups.find((group) => group.id === pairs[item.id])?.label ?? ""}
            item={item.text}
          />
        </ExplainLine>
      ))}
    </ExplainLines>
  );
}
