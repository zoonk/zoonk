"use client";

import {
  type ReadingPromptWord,
  type SerializedStep,
} from "@zoonk/core/player/contracts/prepare-lesson-data";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@zoonk/ui/components/popover";
import { cn } from "@zoonk/ui/lib/utils";
import { splitEdgePunctuation, stripWrappingQuotes } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { ArrangeWordsInteraction } from "./arrange-words";
import { QuestionText } from "./question-text";

export function PromptWord({
  above,
  promptWord,
  standalone,
}: {
  /** Opens the meaning above this element instead of under the word, so it covers nothing below. */
  above?: React.RefObject<HTMLElement | null>;
  promptWord: ReadingPromptWord;
  standalone: boolean;
}) {
  if (!promptWord.translation) {
    return <span>{promptWord.word}</span>;
  }

  const { after, before, word } = splitEdgePunctuation(promptWord.word);

  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          "group focus-visible:border-ring focus-visible:ring-ring/50 rounded-sm border-0 bg-transparent p-0 text-start font-[inherit] text-inherit outline-none focus-visible:ring-[3px]",
          standalone ? "inline-flex min-h-11 min-w-11 items-center" : "inline",
        )}
      >
        {before}
        <span className="decoration-foreground/30 group-hover:decoration-foreground/70 group-data-held:decoration-foreground underline decoration-dotted underline-offset-4 transition-colors">
          {word}
        </span>
        {after}
      </PopoverTrigger>

      <PopoverContent
        anchor={above}
        backdrop={false}
        className="w-fit max-w-(--available-width) min-w-0 gap-0 rounded-xl px-3 py-2 shadow-md"
        side={above ? "top" : "bottom"}
        sideOffset={8}
      >
        <PopoverHeader className="gap-0.5">
          <PopoverTitle className="text-base">{promptWord.translation}</PopoverTitle>
        </PopoverHeader>
      </PopoverContent>
    </Popover>
  );
}

function ReadingPromptText({
  promptWords,
  sentence,
}: {
  promptWords: ReadingPromptWord[];
  sentence: string;
}) {
  const hasWordSpaces = stripWrappingQuotes(sentence).includes(" ");

  return (
    <span>
      {promptWords.map((promptWord, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- A sentence's words are fixed and can repeat, so their place is their identity.
        <Fragment key={`${promptWord.word}-${promptWord.translation ?? "none"}-${index}`}>
          {index > 0 && hasWordSpaces ? " " : null}
          <PromptWord promptWord={promptWord} standalone={promptWords.length === 1} />
        </Fragment>
      ))}
    </span>
  );
}

export function ReadingStep({
  isLocked,
  language,
  onSelectAnswer,
  result,
  selectedAnswer,
  step,
}: {
  isLocked: boolean;
  /** The language the sentence's tiles are written in. */
  language: string;
  onSelectAnswer: (answer: SelectedAnswer | null) => void;
  result?: StepResult;
  selectedAnswer?: SelectedAnswer;
  step: SerializedStep;
}) {
  const t = useExtracted();

  if (!step.sentence) {
    return null;
  }

  return (
    <ArrangeWordsInteraction
      answerKind="reading"
      correctWords={step.sentenceWordOptions.map((option) => option.word)}
      isLocked={isLocked}
      onSelectAnswer={onSelectAnswer}
      result={result}
      selectedAnswer={selectedAnswer}
      tileLanguage={language}
      wordBankOptions={step.wordBankOptions}
    >
      <div className="flex flex-col gap-2">
        <Eyebrow>{t("Translate")}</Eyebrow>
        <QuestionText>
          <ReadingPromptText
            promptWords={step.readingPromptWords}
            sentence={step.sentence.translation}
          />
        </QuestionText>
      </div>
    </ArrangeWordsInteraction>
  );
}
