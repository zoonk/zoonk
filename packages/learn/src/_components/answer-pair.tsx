"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { isolateRightToLeft } from "@zoonk/utils/right-to-left";
import { CheckIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SpokenMath } from "../rich-text/spoken-math";
import { OptionMarker, SpokenAnswerResult, TagBesideOrUnder } from "./answer-option";
import { ANSWER_OPTION_CLASS, ANSWER_TONE } from "./answer-tone";

/** An answer shown after the fact: drawn as an option with its result, but nothing to pick. */
function ShownAnswer({
  children,
  label,
  marker,
  result,
}: {
  children: React.ReactNode;
  /** Says whose answer it is to a screen reader, which can't see its mark. */
  label?: string;
  marker: React.ReactNode;
  result: "right" | "wrong";
}) {
  return (
    <div
      className={cn(
        ANSWER_OPTION_CLASS,
        "wrap-anywhere",
        result === "right" ? ANSWER_TONE.right : ANSWER_TONE.wrong,
      )}
      data-result={result}
      data-slot="answer-option"
    >
      <OptionMarker layout="row" marker={marker} picked={false} />

      <TagBesideOrUnder tag={null}>
        {label && <span className="sr-only">{label}</span>}
        <SpokenMath>
          {typeof children === "string" ? isolateRightToLeft(children) : children}
        </SpokenMath>
        <SpokenAnswerResult picked={false} result={result} />
      </TagBesideOrUnder>
    </div>
  );
}

/** What the learner answered over the right answer, after the fact: a mock's review, the notebook. */
export function AnswerPair({
  right,
  yours,
}: {
  right: React.ReactNode | null;
  yours: React.ReactNode | null;
}) {
  const t = useExtracted();
  const paired = yours !== null && right !== null;

  return (
    <div
      aria-label={paired ? t("Your answer and the right one") : undefined}
      className="flex flex-col gap-2"
      role={paired ? "group" : undefined}
    >
      {yours !== null && (
        <ShownAnswer label={t("Your answer")} marker={<XIcon />} result="wrong">
          {yours}
        </ShownAnswer>
      )}
      {right !== null && (
        <ShownAnswer marker={<CheckIcon />} result="right">
          {right}
        </ShownAnswer>
      )}
    </div>
  );
}
