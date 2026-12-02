"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { ArrowRight } from "lucide-react";
import { useExtracted } from "next-intl";
import { ExplainLine, ExplainLines } from "../_components/activity-explain-lines";
import { type ActivityCheckedProps } from "../activity-renderer";
import { type Link, compareLinks, sameLink } from "./cause-effect-links";

type Fields = ActivityCheckedProps<"causeEffectChain">["content"]["fields"];

function LinkName({ fields, link }: { fields: Fields; link: Link }) {
  const t = useExtracted();
  const labelOf = (id: string) => fields.nodes.find((node) => node.id === id)?.label ?? id;

  return (
    <span className="flex flex-wrap items-center gap-x-1.5">
      <span>{labelOf(link.from)}</span>
      <ArrowRight
        aria-label={t("led to")}
        className="text-muted-foreground size-3.5 shrink-0"
        role="img"
      />
      <span>{labelOf(link.to)}</span>
    </span>
  );
}

/** Why each link of the story holds, the ones the learner missed named, and the links that aren't in it. */
export function CauseEffectChainExplain({
  answer,
  content,
}: ActivityCheckedProps<"causeEffectChain">) {
  const t = useExtracted();
  const { fields } = content;
  const learner = answer?.kind === "links" ? answer.links : [];
  const results = compareLinks(learner, fields.links);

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
          <LinkName fields={fields} link={link} />
        </ExplainLine>
      ))}
    </ExplainLines>
  );
}
