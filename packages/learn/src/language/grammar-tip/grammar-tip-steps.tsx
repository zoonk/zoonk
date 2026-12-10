"use client";

import { tipStepSentence } from "@zoonk/core/library/language/_utils/grammar-tip";
import { type GrammarTip } from "@zoonk/core/library/steps/contract/step-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { NumberedLine } from "../../_components/numbered-line";
import { getChangedWords } from "../../_utils/changed-words";
import { LessonRichText } from "../../rich-text/lesson-rich-text";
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
              {part.text}
            </span>
          ) : (
            <span key={key}>{part.text}</span>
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
  const changed = getChangedWords({ answer: mistake, correct: tipStepSentence(step) });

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
        lead={t("Correct version")}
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
      <span>
        <LessonRichText text={step.text} />
      </span>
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
              size === "row" ? "text-xs" : "text-sm md:text-base",
            )}
            lang={`${language}-Latn`}
          >
            {step.romanization}
          </p>
        )}
      </div>
      {step.translation && <p className={quiet}>{step.translation}</p>}
    </>
  );
}

/**
 * A grammar tip as numbered steps, each its point over a sentence that shows it, the pattern
 * underlined, and that sentence's meaning. A step about a mistake shows the wrong sentence struck
 * over its fix. `row` draws the same steps at a page list's size.
 */
export function GrammarTipSteps({ size = "lesson", tip }: { size?: TipSize; tip: GrammarTip }) {
  return (
    <ol className="divided-rows flex w-full flex-col">
      {tip.steps.map((step, index) => (
        <NumberedLine
          className={cn("border-border", size === "row" ? "py-2" : "py-3")}
          key={step.text}
          number={index + 1}
          size={size}
        >
          <TipStepLines language={tip.language} size={size} step={step} />
        </NumberedLine>
      ))}
    </ol>
  );
}
