"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { type QuestionTitleProps } from "../../_components/question-title";
import { NumericAnswerField } from "../../questions/numeric-answer-field";
import { TypedAnswerField } from "../../questions/typed-answer-field";
import {
  type StudyBlockDetail,
  type StudyQuestion,
  type StudyQuestionAnswer,
} from "../session-types";
import { ChoiceQuestion, type ChoiceResult } from "./choice-question";
import { isWordBoard } from "./is-word-board";
import { MatchPairsQuestion } from "./match-pairs-question";
import { OrderQuestion, type OrderResult } from "./order-question";
import { type QuestionBlockPhase } from "./question-block-state";
import { TrueFalseQuestion, type TrueFalseResult } from "./true-false-question";

function getPicks(answer: StudyQuestionAnswer | null): number[] {
  if (!answer) {
    return [];
  }

  if ("selectedIndex" in answer) {
    return [answer.selectedIndex];
  }

  return "selectedIndexes" in answer ? answer.selectedIndexes : [];
}

type QuestionResult = {
  answer: StudyQuestionAnswer;
  correctAnswer: StudyQuestionAnswer | null;
  isCorrect: boolean;
};

function getChoiceResult(result: QuestionResult | null): ChoiceResult | null {
  return result
    ? { correct: getPicks(result.correctAnswer), picked: getPicks(result.answer) }
    : null;
}

function getTrueFalseResult(result: QuestionResult | null): TrueFalseResult | null {
  if (!result) {
    return null;
  }

  const { answer, correctAnswer } = result;

  return {
    answer: "isTrue" in answer ? { isTrue: answer.isTrue } : { dontKnow: true },
    correct: correctAnswer && "isTrue" in correctAnswer ? correctAnswer.isTrue : null,
  };
}

function getOrderResult(result: QuestionResult | null): OrderResult | null {
  if (!result) {
    return null;
  }

  const correct = result.correctAnswer;

  return {
    correctOrder: correct && "order" in correct ? correct.order : [],
    order: "order" in result.answer ? result.answer.order : null,
  };
}

/** The answer a learner who said "I don't know yet" sees on the board. */
function getRevealedMatches(result: QuestionResult | null): number[] | null {
  const correct = result?.correctAnswer;

  return result && "dontKnow" in result.answer && correct && "matches" in correct
    ? correct.matches
    : null;
}

function getAnswerMark(result: QuestionResult | null): "correct" | "wrong" | null {
  if (!result || "dontKnow" in result.answer) {
    return null;
  }

  return result.isCorrect ? "correct" : "wrong";
}

export function isNetScoredQuestion({
  detail,
  question,
}: {
  detail: StudyBlockDetail;
  question: StudyQuestion | null;
}) {
  const capsule = detail.block.capsules.find((candidate) => candidate.key === question?.capsuleKey);
  return capsule ? capsule.format === "swipe" : detail.block.netScored;
}

/**
 * `onChange` gets the answer as it's made, null until complete; `onSubmit` gets a typed answer
 * Enter sends from its field.
 */
export function QuestionView({
  detail,
  onChange,
  onSubmit,
  order,
  phase,
  question,
}: {
  detail: StudyBlockDetail;
  onChange: (answer: StudyQuestionAnswer | null) => void;
  onSubmit: (answer: StudyQuestionAnswer) => void;
  order?: readonly number[];
  phase: QuestionBlockPhase;
  question: StudyQuestion;
}) {
  return (
    <QuestionInputs
      allowBlank={isNetScoredQuestion({ detail, question })}
      disabled={phase.kind !== "answering" && phase.kind !== "answerFailed"}
      onChange={onChange}
      order={order}
      onSubmit={onSubmit}
      question={question}
      result={
        phase.kind === "feedback"
          ? {
              answer: phase.answer,
              correctAnswer: phase.feedback.correctAnswer,
              isCorrect: phase.feedback.isCorrect,
            }
          : null
      }
      trueFalseLabels={detail.trueFalseLabels}
    />
  );
}

/** A statement is answered on its own card, so the host leaves its title to the inputs. */
export function drawsOwnTitle(format: StudyQuestion["format"]): boolean {
  return format === "trueFalse";
}

type TestQuestion = {
  format: "matchPairs" | "multipleChoice" | "order" | "trueFalse";
  left?: string[] | null;
  options: string[] | null;
  question: string;
  right?: string[] | null;
  select?: StudyQuestion["select"];
};

/** A question a test grades later, as the inputs draw it: answered by tapping, never typed. */
export function toTestInputs(question: TestQuestion): QuestionInputsQuestion {
  return {
    entry: null,
    format: question.format,
    left: question.left ?? null,
    options: question.options,
    question: question.question,
    right: question.right ?? null,
    select: question.select ?? null,
    unit: null,
  };
}

/** What a test takes from the inputs: a typed answer never comes from a tapped question. */
export function toTestAnswer(
  answer: StudyQuestionAnswer,
): Exclude<StudyQuestionAnswer, { number: unknown } | { text: unknown }> | null {
  return "number" in answer || "text" in answer ? null : answer;
}

type QuestionInputsQuestion = Pick<
  StudyQuestion,
  "format" | "entry" | "unit" | "options" | "left" | "right" | "question" | "select"
> &
  Partial<Pick<StudyQuestion, "key" | "capsuleKey">>;

export function QuestionInputs({
  initial = null,
  allowBlank,
  disabled,
  onChange,
  onSubmit,
  order,
  question,
  result,
  title,
  trueFalseLabels,
}: {
  allowBlank: boolean;
  disabled: boolean;
  onChange: (answer: StudyQuestionAnswer | null) => void;
  onSubmit: (answer: StudyQuestionAnswer) => void;
  order?: readonly number[];
  initial?: StudyQuestionAnswer | null;
  /** `key` only on a learning match, which checks each pair as it's made. */
  question: QuestionInputsQuestion;
  result: QuestionResult | null;
  /** The title the inputs draw themselves (`drawsOwnTitle`), as the host's heading. */
  title?: QuestionTitleProps;
  trueFalseLabels: TrueFalseLabels;
}) {
  if (question.format === "numeric") {
    return (
      <NumericAnswerField
        entry={question.entry}
        locked={disabled}
        onChange={(number) => onChange(number === null ? null : { number })}
        onSubmit={(number) => onSubmit({ number })}
        result={getAnswerMark(result)}
        unit={question.unit}
      />
    );
  }

  if (question.format === "typed") {
    return (
      <TypedAnswerField
        locked={disabled}
        onChange={(text) => onChange(text ? { text } : null)}
        onSubmit={(text) => onSubmit({ text })}
        result={getAnswerMark(result)}
      />
    );
  }

  if (question.format === "order") {
    return (
      <OrderQuestion
        disabled={disabled}
        onChange={onChange}
        order={order}
        result={getOrderResult(result)}
        steps={question.options ?? []}
      />
    );
  }

  if (question.format === "matchPairs") {
    return (
      <MatchPairsQuestion
        initialMatches={initial && "matches" in initial ? initial.matches : undefined}
        answerKey={question.key}
        corrections={
          isWordBoard(question) && result && "misses" in result.answer
            ? result.answer.misses
            : undefined
        }
        disabled={disabled}
        left={question.left ?? []}
        onChange={onChange}
        onSubmit={onSubmit}
        revealed={getRevealedMatches(result)}
        right={question.right ?? []}
      />
    );
  }

  if (question.format === "trueFalse") {
    return (
      <TrueFalseQuestion
        allowBlank={allowBlank}
        disabled={disabled}
        onChange={onChange}
        initialPick={initial && "isTrue" in initial ? initial : null}
        result={getTrueFalseResult(result)}
        statement={question.question}
        title={title}
        trueFalseLabels={trueFalseLabels}
      />
    );
  }

  return (
    <ChoiceQuestion
      disabled={disabled}
      onChange={onChange}
      options={question.options ?? []}
      initialPicks={getPicks(initial)}
      result={getChoiceResult(result)}
      select={question.select}
    />
  );
}
