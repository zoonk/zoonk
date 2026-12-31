"use client";

import { segmentArrangeWords } from "@zoonk/core/player/contracts/arrange-words-answers";
import { type WordBankOption } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { useState } from "react";
import { useWebHaptics } from "web-haptics/react";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { useOptionAudio } from "../use-word-audio";
import { ArrangeWordsAnswerArea } from "./arrange-words-answer-area";
import { FILL_FOR_WORD_BANK_CLASS, InteractiveStepLayout } from "./step-layouts";
import { type PlacedWord, WordBank, restoreWords } from "./word-bank";

export function ArrangeWordsInteraction({
  answerKind,
  children,
  correctWords,
  isLocked,
  onSelectAnswer,
  result,
  selectedAnswer,
  tileLanguage,
  wordBankOptions,
}: {
  answerKind: "reading" | "listening" | "reply";
  children: React.ReactNode;
  correctWords: string[];
  isLocked: boolean;
  onSelectAnswer: (answer: SelectedAnswer | null) => void;
  result?: StepResult;
  selectedAnswer?: SelectedAnswer;
  /** The language the tiles are written in. */
  tileLanguage?: string;
  wordBankOptions: WordBankOption[];
}) {
  const { trigger } = useWebHaptics();

  const [placedWords, setPlacedWords] = useState<PlacedWord[]>(() => {
    const built = result?.answer ?? selectedAnswer;

    if (built?.kind === answerKind && "arrangedWords" in built) {
      return restoreWords({ options: wordBankOptions, words: built.arrangedWords });
    }

    return [];
  });

  const expected =
    result && !result.result.isCorrect && result.result.correctAnswer
      ? segmentArrangeWords({ kind: answerKind, text: result.result.correctAnswer })
      : correctWords;

  const play = useOptionAudio(wordBankOptions);

  const syncSelectedAnswer = (next: PlacedWord[]) => {
    const arrangedWords = next.map((placedWord) => placedWord.word);

    if (next.length > 0) {
      onSelectAnswer({ arrangedWords, kind: answerKind });
      return;
    }

    if (selectedAnswer) {
      onSelectAnswer(null);
    }
  };

  const handlePlace = (tile: PlacedWord) => {
    if (isLocked) {
      return;
    }

    play?.(tile.audioUrl);

    const next = [...placedWords, tile];
    setPlacedWords(next);
    syncSelectedAnswer(next);
  };

  const handleRemove = (index: number) => {
    const next = placedWords.filter((_, idx) => idx !== index);
    setPlacedWords(next);
    syncSelectedAnswer(next);
  };

  const handleMove = ({ from, to }: { from: number; to: number }) => {
    const moved = placedWords[from];

    if (!moved) {
      return;
    }

    const reordered = placedWords.toSpliced(from, 1).toSpliced(to, 0, moved);
    setPlacedWords(reordered);
    syncSelectedAnswer(reordered);
  };

  return (
    <InteractiveStepLayout className={FILL_FOR_WORD_BANK_CLASS}>
      <QuestionPages support={children}>
        <ArrangeWordsAnswerArea
          correctWords={expected}
          isLocked={isLocked}
          language={tileLanguage}
          onDragStart={() => void trigger("selection")}
          onMove={handleMove}
          onRemove={handleRemove}
          placedWords={placedWords}
          result={result}
          romanized={wordBankOptions.some((option) => option.romanization)}
        />

        <WordBank
          disabled={isLocked}
          fillsAnswer={answerKind !== "reply" && placedWords.length + 1 === correctWords.length}
          language={tileLanguage}
          onPlace={handlePlace}
          options={wordBankOptions}
          placed={placedWords}
        />
      </QuestionPages>
    </InteractiveStepLayout>
  );
}
