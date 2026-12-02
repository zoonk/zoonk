"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Check, X } from "lucide-react";
import { useExtracted } from "next-intl";
import { ExplainLine, ExplainLines } from "../_components/activity-explain-lines";
import { type ActivityCheckedProps } from "../activity-renderer";
import { ArgumentText } from "./argument-parts";

type Candidate = { citation?: string; id: string; isStrong: boolean; text: string; why: string };

function PickedLine({ pick }: { pick: Candidate }) {
  const Mark = pick.isStrong ? Check : X;

  return (
    <ExplainLine
      lead={
        <Mark
          aria-hidden="true"
          className={
            pick.isStrong
              ? "text-success-text mt-0.5 size-4 shrink-0"
              : "text-destructive-text mt-0.5 size-4 shrink-0"
          }
        />
      }
      note={<LessonRichText text={pick.why} />}
    >
      <ArgumentText citation={pick.citation} text={pick.text} />
    </ExplainLine>
  );
}

function StrongerLine({ label, strong }: { label: string; strong: Candidate }) {
  return (
    <ExplainLine className="pl-6.5" note={<LessonRichText text={strong.why} />}>
      <span className="text-success-text block text-xs font-semibold">{label}</span>
      <ArgumentText citation={strong.citation} text={strong.text} />
    </ExplainLine>
  );
}

/** Why each picked part is strong or weak, with the stronger one where a pick was weak. */
export function ArgumentBuilderExplain({
  answer,
  content,
}: ActivityCheckedProps<"argumentBuilder">) {
  const t = useExtracted();
  const ids = answer?.kind === "selection" ? answer.ids : [];
  const quotes = content.fields.evidence.map((item) => ({ ...item, text: item.quote }));
  const reasoning: readonly Candidate[] = content.fields.reasoning;
  const quote = quotes.find((item) => ids.includes(item.id));
  const reason = reasoning.find((item) => ids.includes(item.id));
  const strongQuote = quotes.find((item) => item.isStrong);
  const strongReason = reasoning.find((item) => item.isStrong);

  return (
    <ExplainLines>
      {quote && <PickedLine pick={quote} />}

      {strongQuote && !quote?.isStrong && (
        <StrongerLine label={t("Stronger evidence")} strong={strongQuote} />
      )}

      {reason && <PickedLine pick={reason} />}

      {strongReason && !reason?.isStrong && (
        <StrongerLine label={t("Stronger reasoning")} strong={strongReason} />
      )}
    </ExplainLines>
  );
}
