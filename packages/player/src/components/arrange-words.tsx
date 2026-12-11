"use client";

import { type WordBankOption } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { useRef, useState } from "react";
import { useWebHaptics } from "web-haptics/react";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { useWordAudio } from "../use-word-audio";
import { ArrangeWordsAnswerArea, type PlacedWord } from "./arrange-words-answer-area";
import { InteractiveStepLayout } from "./step-layouts";
import { WordBank } from "./word-bank";

type WordBankTile = { index: number; isUsed: boolean; key: string; option: WordBankOption };
type PlacedWordWithBankIndex = PlacedWord & { wordBankIndex: number | null };

function isUntrackedOccurrenceUsed({
  index,
  option,
  placedWords,
  words,
}: {
  index: number;
  option: WordBankOption;
  placedWords: PlacedWordWithBankIndex[];
  words: WordBankOption[];
}): boolean {
  const usedCount = placedWords.filter(
    (placed) => placed.wordBankIndex === null && placed.word === option.word,
  ).length;

  const occurrenceCount = words
    .slice(0, index + 1)
    .filter((item) => item.word === option.word).length;

  return usedCount >= occurrenceCount;
}

function getWordBankTile({
  index,
  option,
  placedWords,
  words,
}: {
  index: number;
  option: WordBankOption;
  placedWords: PlacedWordWithBankIndex[];
  words: WordBankOption[];
}): WordBankTile {
  const isUsed =
    placedWords.some((placed) => placed.wordBankIndex === index) ||
    isUntrackedOccurrenceUsed({ index, option, placedWords, words });

  return { index, isUsed, key: `bank-${option.word}-${index}`, option };
}

function getWordBankTiles({
  placedWords,
  words,
}: {
  placedWords: PlacedWordWithBankIndex[];
  words: WordBankOption[];
}): WordBankTile[] {
  return words.map((option, index) => getWordBankTile({ index, option, placedWords, words }));
}

export function ArrangeWordsInteraction({
  answerKind,
  children,
  correctWords,
  isLocked,
  onSelectAnswer,
  result,
  selectedAnswer,
  wordBankOptions,
}: {
  answerKind: "reading" | "listening";
  children: React.ReactNode;
  correctWords: string[];
  isLocked: boolean;
  onSelectAnswer: (answer: SelectedAnswer | null) => void;
  result?: StepResult;
  selectedAnswer?: SelectedAnswer;
  wordBankOptions: WordBankOption[];
}) {
  const { trigger } = useWebHaptics();

  const [placedWords, setPlacedWords] = useState<PlacedWordWithBankIndex[]>(() => {
    const built = result?.answer ?? selectedAnswer;

    if (built?.kind === answerKind && "arrangedWords" in built) {
      return built.arrangedWords.map((word, index) => ({
        audioUrl: null,
        id: String(index),
        romanization: null,
        translation: null,
        word,
        wordBankIndex: null,
      }));
    }

    return [];
  });

  const idCounter = useRef(placedWords.length);

  const { play } = useWordAudio({ preloadUrls: wordBankOptions.map((option) => option.audioUrl) });

  const syncSelectedAnswer = (next: PlacedWordWithBankIndex[]) => {
    const arrangedWords = next.map((placedWord) => placedWord.word);

    if (next.length > 0) {
      onSelectAnswer({ arrangedWords, kind: answerKind });
      return;
    }

    if (selectedAnswer) {
      onSelectAnswer(null);
    }
  };

  const handlePlace = (tile: WordBankTile) => {
    if (isLocked) {
      return;
    }

    void play(tile.option.audioUrl);

    const placed: PlacedWordWithBankIndex = {
      ...tile.option,
      id: String(idCounter.current),
      wordBankIndex: tile.index,
    };

    idCounter.current += 1;
    const next = [...placedWords, placed];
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
    <InteractiveStepLayout>
      {children}

      <ArrangeWordsAnswerArea
        correctWords={correctWords}
        isLocked={isLocked}
        onDragStart={() => void trigger("selection")}
        onMove={handleMove}
        onRemove={handleRemove}
        placedWords={placedWords}
        result={result}
      />

      <WordBank
        disabled={isLocked}
        fillsAnswer={placedWords.length + 1 === correctWords.length}
        onPlace={handlePlace}
        tiles={getWordBankTiles({ placedWords, words: wordBankOptions })}
      />
    </InteractiveStepLayout>
  );
}
