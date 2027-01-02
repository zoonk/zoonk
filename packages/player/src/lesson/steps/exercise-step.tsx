"use client";

import { isSameLanguage } from "@zoonk/utils/languages";
import { AlphabetStep } from "../../components/alphabet-step";
import { FillBlankStep } from "../../components/fill-blank-step";
import { ListeningStep } from "../../components/listening-step";
import { MatchColumnsStep } from "../../components/match-columns-step";
import { MultipleChoiceStep } from "../../components/multiple-choice-step";
import { ReadingStep } from "../../components/reading-step";
import { ReplyStep } from "../../components/reply-step";
import { TranslationStep } from "../../components/translation-step";
import { useListeningOption } from "../../components/use-listening-option";
import { VocabularyStep } from "../../components/vocabulary-step";
import { getPlayerStepAudioUrl } from "../../player-step";
import { type SelectedAnswer, type StepResult } from "../../step-answer";
import { getSentReplies } from "../_utils/sent-replies";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import {
  type LessonPlayerAnswer,
  type PlayableLanguageStep,
  type PlayableWordHints,
} from "../lesson-player-types";
import { useScreenArrival } from "../screen-arrival";
import { type LessonStepViewProps } from "./lesson-step-view-props";
import { WordHints } from "./word-hints";

const EXERCISE_ANSWER_KINDS = new Set<string>([
  "fillBlank",
  "listening",
  "matchColumns",
  "multipleChoice",
  "reading",
  "reply",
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

export function ExerciseStepView({
  answer,
  isLocked,
  onAnswer,
  result,
  step,
  talkOption,
}: LessonStepViewProps<PlayableLanguageStep> & { talkOption?: React.ReactNode }) {
  const { exercise } = step;

  const cantListen = useListeningOption({
    asksByEar: step.kind === "listening" && !isLocked && getPlayerStepAudioUrl(exercise) !== null,
    talkOption,
  });

  const selectedAnswer = toSelectedAnswer(answer);
  const definesWords = useDefinesWords();
  const { lesson } = useLessonPlayerConfig();
  const targetLanguage = lesson.targetLanguage ?? lesson.language;
  const arrival = useScreenArrival();
  const { played } = useLessonPlayer();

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
    case "reply":
      return (
        <ReplyStep
          {...shared}
          arrived={arrival.arrived && !answer && !cantListen}
          continues={arrival.continues}
          isLocked={isLocked}
          language={targetLanguage}
          result={stepResult}
          sentReplies={getSentReplies(played)}
        />
      );
    case "alphabet":
      return <AlphabetStep step={exercise} />;
    case "vocabulary":
      return (
        <VocabularyStep language={targetLanguage} step={exercise}>
          {hasWordHints(step.wordHints) && <WordHints hints={step.wordHints} />}
        </VocabularyStep>
      );
    case "fillBlank":
      return (
        <FillBlankStep
          {...shared}
          isLocked={isLocked}
          language={targetLanguage}
          result={stepResult}
        />
      );
    case "listening":
      return (
        <ListeningStep
          {...shared}
          isLocked={isLocked}
          language={targetLanguage}
          result={stepResult}
        />
      );
    case "matchColumns":
      return <MatchColumnsStep {...shared} revealed={Boolean(result && !answer)} />;
    case "multipleChoice":
      return (
        <MultipleChoiceStep {...shared} language={lesson.targetLanguage} result={stepResult} />
      );
    case "reading":
      return (
        <ReadingStep
          {...shared}
          isLocked={isLocked}
          language={targetLanguage}
          result={stepResult}
        />
      );
    case "translation":
      return (
        <TranslationStep
          {...shared}
          definesWords={definesWords}
          language={targetLanguage}
          result={stepResult}
        />
      );
    default:
      return null;
  }
}
