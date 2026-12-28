"use client";

import { type GrammarTip } from "@zoonk/core/library/steps/contract/step-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { useExtracted } from "next-intl";
import { NumberedLine, listNumber } from "../../_components/numbered-line";
import { getChangedWords } from "../../_utils/changed-words";
import { ChangedLine } from "../changed-line";

type TipStep = GrammarTip["steps"][number];
type TipSize = "lesson" | "row";

/** Drawn from its parts as plain text, so a `$` or a `*` in the sentence stays what it is. */
function TipSentence({ language, parts }: { language: string; parts: TipStep["parts"] }) {
  return (
    <p>
      <span dir="auto" lang={language}>
        {parts.map((part, index) => {
          const key = `${index}-${part.text}`;

          return part.mark ? (
            <span className="hand-underline" data-slot="underline" key={key}>
              {keepSpacedMarks(part.text)}
            </span>
          ) : (
            <span key={key}>{keepSpacedMarks(part.text)}</span>
          );
        })}
      </span>
    </p>
  );
}

function TipMistake({
  language,
  mistake,
  size,
  step,
}: {
  language: string;
  mistake: string;
  size: TipSize;
  step: TipStep;
}) {
  const t = useExtracted();
  const sentence = step.parts.map((part) => part.text).join("");
  const changed = getChangedWords({ answer: mistake, correct: sentence });

  return (
    <ul className="flex flex-col gap-1">
      <ChangedLine
        lang={language}
        lead={t({
          description:
            "[spoken-lead-in] A screen reader introduction to the wrong sentence a grammar tip crosses out, before its fix.",
          message: "Wrong",
        })}
        parts={changed.answer}
        result="wrong"
        size={size}
      />
      <ChangedLine
        lang={language}
        lead={t({
          description:
            "[spoken-lead-in] A screen reader introduction to the fixed sentence under the wrong one.",
          message: "Correct version",
        })}
        parts={changed.correct}
        result="right"
        size={size}
      />
    </ul>
  );
}

function TipStepLines({
  language,
  size,
  step,
}: {
  language: string;
  size: TipSize;
  step: TipStep;
}) {
  const quiet = cn("text-muted-foreground", size === "row" ? "text-xs" : "text-base md:text-lg");

  return (
    <>
      <span>{keepSpacedMarks(step.text)}</span>
      <div className="flex flex-col">
        <div className="font-medium">
          {step.mistake ? (
            <TipMistake language={language} mistake={step.mistake} size={size} step={step} />
          ) : (
            <TipSentence language={language} parts={step.parts} />
          )}
        </div>
        {step.romanization && (
          <p
            aria-hidden="true"
            className={cn(
              "text-muted-foreground",
              size === "row" ? "mt-0.5 text-xs" : "text-sm md:text-base",
            )}
            lang={`${language}-Latn`}
          >
            {step.romanization}
          </p>
        )}
      </div>
      {step.translation && <p className={quiet}>{keepSpacedMarks(step.translation)}</p>}
    </>
  );
}

export function GrammarTipSteps({ size = "lesson", tip }: { size?: TipSize; tip: GrammarTip }) {
  return (
    <ol className={cn("flex w-full flex-col", size === "row" ? "gap-3" : "divided-rows")}>
      {tip.steps.map((step, index) => (
        <NumberedLine
          className={size === "row" ? undefined : "border-border py-3"}
          key={step.text}
          number={listNumber(index, tip.steps.length)}
          size={size}
        >
          <TipStepLines language={tip.language} size={size} step={step} />
        </NumberedLine>
      ))}
    </ol>
  );
}
