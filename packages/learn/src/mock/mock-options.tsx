"use client";

import { type MockQuestion } from "@zoonk/core/exams/mocks/mock-view-contract";
import { useWrongAnswerCost } from "../exam/use-wrong-answer-cost";
import { isMultiPick, togglePick } from "../questions/pick-rule";
import { ChoiceRows } from "../session/question-block/choice-question";
import { TrueFalseQuestion } from "../session/question-block/true-false-question";
import { useMockScreen } from "./mock-context";

export function MockStatement({ question }: { question: MockQuestion }) {
  const { runner } = useMockScreen();
  const locked = useLocked();
  const cost = useWrongAnswerCost();
  const penalty = question.wrongPenalty ?? 0;
  const draft = runner.drafts[question.itemId];
  const current = draft?.answer;
  const blank = draft?.blankPicked ? { dontKnow: true as const } : null;

  return (
    <TrueFalseQuestion
      allowBlank={runner.view.scoring === "net" && !runner.moves.mustAnswer}
      blankDetail={penalty > 0 ? cost(penalty) : undefined}
      disabled={locked}
      onChange={(next) => {
        if (next || !runner.moves.mustAnswer) {
          runner.answer(next);
        }
      }}
      result={null}
      statement={question.question}
      trueFalseLabels={runner.view.trueFalseLabels}
      value={current && "isTrue" in current ? current : blank}
    />
  );
}

export function MockOptions({ question }: { question: MockQuestion }) {
  const { runner } = useMockScreen();
  const locked = useLocked();
  const answer = runner.drafts[question.itemId]?.answer;
  const selected = answer && "selectedIndex" in answer ? [answer.selectedIndex] : [];
  const picks = answer && "selectedIndexes" in answer ? answer.selectedIndexes : selected;

  function pick(index: number) {
    if (isMultiPick(question.select)) {
      const next = togglePick(picks, index);
      runner.answer(next.length > 0 ? { selectedIndexes: next } : null);
      return;
    }

    if (selected[0] !== index || !runner.moves.mustAnswer) {
      runner.answer(selected[0] === index ? null : { selectedIndex: index });
    }
  }

  return (
    <ChoiceRows
      disabled={locked}
      onPick={pick}
      options={question.options ?? []}
      picked={picks}
      select={question.select}
    />
  );
}

export function useLocked(): boolean {
  const { runner } = useMockScreen();
  return runner.pending || !runner.moves.canChange(runner.position);
}
