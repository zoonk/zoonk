"use client";

import { isSameLanguage } from "@zoonk/utils/languages";
import { AlphabetStep } from "../../components/alphabet-step";
import { CantListenSwitch } from "../../components/cant-listen-switch";
import { FillBlankStep } from "../../components/fill-blank-step";
import { ListeningStep } from "../../components/listening-step";
import { MatchColumnsStep } from "../../components/match-columns-step";
import { MultipleChoiceStep } from "../../components/multiple-choice-step";
import { ReadingStep } from "../../components/reading-step";
import { TranslationStep } from "../../components/translation-step";
import { VocabularyStep } from "../../components/vocabulary-step";
import { getPlayerStepAudioUrl } from "../../player-step";
import { type SelectedAnswer, type StepResult } from "../../step-answer";
import { useLessonPlayerConfig } from "../lesson-player-context";
import {
  type LessonPlayerAnswer,
  type PlayableLanguageStep,
  type PlayableWordHints,
} from "../lesson-player-types";
import { CANT_LISTEN_TODAY, useTodayChoice } from "../use-today-choice";
import { type LessonStepViewProps } from "./lesson-step-view-props";
import { WordHints } from "./word-hints";

const EXERCISE_ANSWER_KINDS = new Set<string>([
  "fillBlank",
  "listening",
  "matchColumns",
  "multipleChoice",
  "reading",
  "translation",
]);

function isExerciseAnswer(
  answer: LessonPlayerAnswer,
): answer is LessonPlayerAnswer & SelectedAnswer {
  return EXERCISE_ANSWER_KINDS.has(answer.kind);
}

function toSelectedAnswer(answer: LessonPlayerAnswer | undefined): SelectedAnswer | undefined {
  return answer && isExerciseAnswer(answer) ? answer : undefined;
}

function hasWordHints(hints: PlayableWordHints | null): hints is PlayableWordHints {
  return Boolean(hints?.note) || Boolean(hints?.pronunciationTip);
}

function useDefinesWords(): boolean {
  const { language, targetLanguage } = useLessonPlayerConfig().lesson;
  return targetLanguage ? isSameLanguage({ learnerLanguage: language, targetLanguage }) : false;
}

function ListeningWayOuts({
  canListen,
  isLocked,
  onCantListenChange,
  wayOut,
}: {
  canListen: boolean;
  isLocked: boolean;
  onCantListenChange?: () => void;
  wayOut: React.ReactNode;
}) {
  const [cantListen, setCantListen] = useTodayChoice(CANT_LISTEN_TODAY);

  const change = (next: boolean) => {
    onCantListenChange?.();
    setCantListen(next);
  };

  return (
    <>
      {canListen && (
        <CantListenSwitch cantListen={cantListen} disabled={isLocked} onChange={change} />
      )}
      {wayOut}
    </>
  );
}

export function ExerciseStepView({
  answer,
  isLocked,
  onAnswer,
  result,
  onCantListenChange,
  step,
  wayOut,
}: LessonStepViewProps<PlayableLanguageStep> & {
  /** Another way around the step, shown after "I can't listen now" ("I can talk now"). */
  wayOut?: React.ReactNode;
  onCantListenChange?: () => void;
}) {
  const { exercise } = step;
  const selectedAnswer = toSelectedAnswer(answer);
  const definesWords = useDefinesWords();

  const stepResult: StepResult | undefined = result
    ? {
        answer: selectedAnswer,
        checked: result.checked,
        result: {
          correctAnswer: result.correctAnswer,
          feedback: result.feedback,
          isCorrect: result.isCorrect,
        },
      }
    : undefined;

  function handleSelect(value: SelectedAnswer | null) {
    if (!isLocked) {
      onAnswer(value);
    }
  }

  const shared = { onSelectAnswer: handleSelect, selectedAnswer, step: exercise };

  switch (step.kind) {
    case "alphabet":
      return <AlphabetStep step={exercise} />;
    case "vocabulary":
      return (
        <VocabularyStep step={exercise}>
          {hasWordHints(step.wordHints) && <WordHints hints={step.wordHints} />}
        </VocabularyStep>
      );
    case "fillBlank":
      return <FillBlankStep {...shared} isLocked={isLocked} result={stepResult} />;
    case "listening":
      return (
        <ListeningStep
          {...shared}
          isLocked={isLocked}
          result={stepResult}
          wayOuts={
            <ListeningWayOuts
              canListen={getPlayerStepAudioUrl(exercise) !== null}
              isLocked={isLocked}
              onCantListenChange={onCantListenChange}
              wayOut={wayOut}
            />
          }
        />
      );
    case "matchColumns":
      return <MatchColumnsStep {...shared} revealed={Boolean(result && !answer)} />;
    case "multipleChoice":
      return <MultipleChoiceStep {...shared} result={stepResult} />;
    case "reading":
      return <ReadingStep {...shared} isLocked={isLocked} result={stepResult} />;
    case "translation":
      return <TranslationStep {...shared} definesWords={definesWords} result={stepResult} />;
    default:
      return null;
  }
}
