"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { TaughtText } from "@zoonk/learn/language/taught-text";
import { cn } from "@zoonk/ui/lib/utils";
import { keepSpacedMarks, splitMarkAtStart } from "@zoonk/utils/spaced-marks";
import { useExtracted } from "next-intl";
import { useMemo, useState } from "react";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { getTemplateRomanization } from "./_utils/template-romanization";
import { removeKeepingFocus } from "./_utils/word-bank-focus";
import { QuestionText } from "./question-text";
import { RomanizationText } from "./romanization-text";
import { FILL_FOR_WORD_BANK_CLASS, InteractiveStepLayout } from "./step-layouts";
import { type PlacedWord, WordBank, restoreWords } from "./word-bank";

function getBlankResultState(
  index: number,
  blanks: (string | null)[],
  answers: string[],
): "correct" | "incorrect" | null {
  const userAnswer = blanks[index];

  if (!userAnswer) {
    return null;
  }

  return userAnswer.toLowerCase() === answers[index]?.toLowerCase() ? "correct" : "incorrect";
}

function BlankSlot({
  index,
  isLocked,
  onRemove,
  resultState,
  word,
}: {
  index: number;
  isLocked: boolean;
  onRemove: () => void;
  resultState: "correct" | "incorrect" | null;
  word: string | null;
}) {
  const t = useExtracted();
  const hasResult = Boolean(resultState);

  if (word) {
    return (
      <button
        aria-label={
          hasResult
            ? t({
                description:
                  "The numbered gap in a fill-in-the-blank sentence, read by screen readers. {item} is the word placed in it.",
                message: "Blank {position}: {item}. {result}.",
                values: {
                  item: word,
                  position: String(index + 1),
                  result:
                    resultState === "correct"
                      ? t({
                          description:
                            "[word-status] Indicates that a word was entered or placed correctly.",
                          id: "wordPlacementCorrect",
                          message: "Correct",
                        })
                      : t("Incorrect"),
                },
              })
            : t({
                description:
                  "The numbered gap in a fill-in-the-blank sentence, read by screen readers. {item} is the word placed in it.",
                message: "Blank {position}: {item}. Remove.",
                values: { item: word, position: String(index + 1) },
              })
        }
        className={cn(
          "text-foreground inline-flex min-w-16 items-center justify-center border-b-2 px-1 transition-colors select-none",
          isLocked && "pointer-events-none",
          !resultState && "border-foreground/40",
          resultState === "correct" && "border-success",
          resultState === "incorrect" && "border-destructive in-data-arrives:animate-dip",
        )}
        disabled={isLocked}
        onClick={(event) => removeKeepingFocus(event, onRemove)}
        type="button"
      >
        {word}
      </button>
    );
  }

  return (
    <span
      aria-label={t({
        description: "The numbered gap in a fill-in-the-blank sentence, read by screen readers.",
        message: "Blank {position}",
        values: { position: String(index + 1) },
      })}
      className="border-muted-foreground/30 inline-flex min-w-16 border-b-2 px-1"
      role="img"
    >
      {/* A line of text's height and baseline, as a filled blank has, so filling it moves nothing. */}
      {"\u00A0"}
    </span>
  );
}

function TemplateText({
  answers,
  blanks,
  hasResult,
  isLocked,
  language,
  onRemoveWord,
  template,
  titled,
}: {
  answers: string[];
  blanks: (string | null)[];
  hasResult: boolean;
  isLocked: boolean;
  language: string;
  onRemoveWord: (blankIndex: number) => void;
  template: string;
  /** Under the screen's own question, the sentence is what the learner works on, not a second title. */
  titled: boolean;
}) {
  const segments = template.split("[BLANK]").map((segment) => keepSpacedMarks(segment));
  const { arrives } = useAnswerFeel();

  return (
    <QuestionTitle
      className={cn("leading-10", titled && "font-normal")}
      data-arrives={arrives ? "" : undefined}
      data-bar-anchor=""
      data-slot="word-answer"
      heading={false}
    >
      <TaughtText language={language}>
        {segments.map((segment, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- The template's segments are fixed and can repeat, so their place is their identity.
          <span key={`seg-${segment}-${index}`}>
            {index === 0 ? segment : splitMarkAtStart(segment).rest}

            {index < segments.length - 1 && (
              <span className="inline-flex max-w-full items-baseline">
                <BlankSlot
                  index={index}
                  isLocked={isLocked}
                  onRemove={() => onRemoveWord(index)}
                  resultState={hasResult ? getBlankResultState(index, blanks, answers) : null}
                  word={blanks[index] ?? null}
                />
                {splitMarkAtStart(segments[index + 1] ?? "").mark}
              </span>
            )}
          </span>
        ))}
      </TaughtText>
    </QuestionTitle>
  );
}

export function FillBlankStep({
  isLocked,
  language,
  onSelectAnswer,
  result,
  selectedAnswer,
  step,
}: {
  isLocked: boolean;
  /** The language the sentence and its words are written in. */
  language: string;
  onSelectAnswer: (answer: SelectedAnswer | null) => void;
  result?: StepResult;
  selectedAnswer?: SelectedAnswer;
  step: SerializedStep;
}) {
  const content = useMemo(() => parseStepContent("fillBlank", step.content), [step.content]);
  const blankCount = content.answers.length;
  const hasResult = result !== undefined;

  const firstAnswer = content.answers[0] ?? "";

  const templateRomanization = getTemplateRomanization({
    answer: content.romanizations?.[firstAnswer],
    sentence: content.romanizations?.[content.template.replace("[BLANK]", firstAnswer)],
  });

  const [blanks, setBlanks] = useState<(PlacedWord | null)[]>(() => {
    const filled = result?.answer ?? selectedAnswer;

    if (filled?.kind === "fillBlank") {
      return restoreWords({ options: step.fillBlankOptions, words: filled.userAnswers });
    }

    return Array.from({ length: blankCount }, () => null);
  });

  const handlePlaceWord = (option: PlacedWord) => {
    const firstEmptyIndex = blanks.indexOf(null);

    if (firstEmptyIndex === -1) {
      return;
    }

    const next = [...blanks];
    next[firstEmptyIndex] = option;
    setBlanks(next);

    if (next.every((tile) => tile !== null)) {
      onSelectAnswer({ kind: "fillBlank", userAnswers: next.map((tile) => tile.word) });
    }
  };

  const handleRemoveWord = (blankIndex: number) => {
    const next = [...blanks];
    next[blankIndex] = null;
    setBlanks(next);

    if (selectedAnswer) {
      onSelectAnswer(null);
    }
  };

  return (
    <InteractiveStepLayout className={FILL_FOR_WORD_BANK_CLASS}>
      <QuestionPages
        support={
          <>
            {content.question && <QuestionText>{content.question}</QuestionText>}

            <TemplateText
              answers={content.answers}
              blanks={blanks.map((tile) => tile?.word ?? null)}
              hasResult={hasResult}
              isLocked={isLocked}
              language={language}
              titled={Boolean(content.question)}
              onRemoveWord={handleRemoveWord}
              template={content.template}
            />

            <RomanizationText>{templateRomanization}</RomanizationText>
          </>
        }
      >
        <WordBank
          fillsAnswer={blanks.filter((tile) => tile === null).length <= 1}
          placed={blanks}
          disabled={isLocked}
          language={language}
          onPlace={handlePlaceWord}
          options={step.fillBlankOptions}
        />
      </QuestionPages>
    </InteractiveStepLayout>
  );
}
