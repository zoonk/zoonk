"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { ExplainLine, ExplainLines } from "../_components/activity-explain-lines";
import { type ActivityCheckedProps } from "../activity-renderer";
import { CauseEffectLinkName } from "./cause-effect-link-name";
import { compareLinks, sameLink } from "./cause-effect-links";

/** Why each link of the story holds, the ones the learner missed named, and the links that aren't in it. */
export function CauseEffectChainExplain({
  answer,
  content,
}: ActivityCheckedProps<"causeEffectChain">) {
  const t = useExtracted();
  const { fields } = content;
  const learner = answer?.kind === "links" ? answer.links : [];
  const results = compareLinks(learner, fields.links);
  const labelOf = (id: string) => fields.nodes.find((node) => node.id === id)?.label ?? id;

  return (
    <ExplainLines>
      {results.map((link) => (
        <ExplainLine
          key={`${link.from}-${link.to}`}
          note={
            link.state === "incorrect" ? (
              t({
                description:
                  "Marks a cause-and-effect link the learner made that isn't part of the story.",
                message: "Not a link in this story",
              })
            ) : (
              <>
                {link.state === "missed" && (
                  <span className="text-foreground block text-xs">{t("Missed link")}</span>
                )}
                <LessonRichText
                  text={fields.links.find((item) => sameLink(item, link))?.why ?? ""}
                />
              </>
            )
          }
        >
          <CauseEffectLinkName cause={labelOf(link.from)} effect={labelOf(link.to)} />
        </ExplainLine>
      ))}
    </ExplainLines>
  );
}
