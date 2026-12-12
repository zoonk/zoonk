"use client";

import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { useExtracted } from "next-intl";
import {
  SuggestionAction,
  SuggestionDescription,
  useMainActionVariant,
} from "../_components/suggestion";
import { SuggestionChoices } from "../_components/suggestion-choices";
import { useChoiceLeftOutLine } from "../_utils/use-choice-left-out";
import { ExamChoicePicks, UnavailableChoice, useReplacementQuestion } from "./exam-choice-picks";

/** The question an exam choice asks, on the Plan and on Today alike. */
export function useExamChoiceQuestion() {
  const t = useExtracted();

  const replacement = useReplacementQuestion();

  return (choice: ExamChoiceView): string =>
    replacement(choice) ??
    (choice.take > 1
      ? t("{group}: which ones will you take?", { group: choice.group })
      : t("{group}: which one will you take?", { group: choice.group }));
}

/** What leaves the plan, then a button per option, or a pick when the exam takes several. */
export function ExamChoiceAnswers({
  choice,
  onPick,
  pending,
}: {
  choice: ExamChoiceView;
  onPick: (input: { group: string; subjects: string[] }) => void;
  pending: boolean;
}) {
  const leftOutLine = useChoiceLeftOutLine(choice.take);
  const saveVariant = useMainActionVariant();

  return (
    <>
      <UnavailableChoice choice={choice} />
      {(choice.take > 1 || !choice.unavailable?.length) && (
        <SuggestionDescription>{leftOutLine}</SuggestionDescription>
      )}

      {choice.take > 1 ? (
        <ExamChoicePicks
          choice={choice}
          onSave={(subjects) => onPick({ group: choice.group, subjects })}
          pending={pending}
          saveVariant={saveVariant}
        />
      ) : (
        <SuggestionChoices>
          {choice.options.map((option) => (
            <SuggestionAction
              onClick={() => onPick({ group: choice.group, subjects: [option.name] })}
              disabled={pending}
              key={option.name}
              variant="outline"
            >
              {option.shortName ?? option.name}
            </SuggestionAction>
          ))}
        </SuggestionChoices>
      )}
    </>
  );
}
