"use client";

import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { SignpostIcon, Undo2Icon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState, useTransition } from "react";
import {
  Suggestion,
  SuggestionAction,
  SuggestionActions,
  SuggestionContent,
  SuggestionHeader,
  SuggestionLine,
  SuggestionOpen,
  SuggestionResult,
  SuggestionSaveError,
  SuggestionSummary,
} from "../_components/suggestion";
import { ExamChoiceAnswers, useExamChoiceQuestion } from "../plan/exam-choice-question";
import { type ExamChoiceChange, useTodayScreen } from "./today-context";

type ExamChoice = NonNullable<ReturnType<typeof useTodayScreen>["today"]["examChoice"]>;

function useSave() {
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function save<T>(action: () => Promise<T | false | null>, onSaved: (result: T) => void) {
    setFailed(false);

    startTransition(async () => {
      const { data } = await safeAsync(() => untilNavigation(action()));

      if (data === LEFT) {
        return;
      }

      // Updates after an `await` join the transition only when started in one again.
      startTransition(() => {
        setFailed(!data);

        if (data) {
          onSaved(data);
        }
      });
    });
  }

  return { failed, isPending, save };
}

function ChoiceQuestion({
  choice,
  failed,
  isPending,
  onPick,
}: {
  choice: ExamChoice;
  failed: boolean;
  isPending: boolean;
  onPick: (input: { group: string; subjects: string[] }) => void;
}) {
  const t = useExtracted();
  const question = useExamChoiceQuestion()(choice);

  return (
    <>
      <SuggestionLine>
        <SuggestionSummary>{question}</SuggestionSummary>
        <SuggestionOpen>{t("Choose")}</SuggestionOpen>
      </SuggestionLine>

      <SuggestionContent>
        <SuggestionHeader>{question}</SuggestionHeader>
        <ExamChoiceAnswers choice={choice} onPick={onPick} pending={isPending} />
        {failed && <SuggestionSaveError />}
      </SuggestionContent>
    </>
  );
}

type Picked = { change: ExamChoiceChange | null; subjects: string[] };

function ChoicePicked({ onUndone, picked }: { onUndone: () => void; picked: Picked }) {
  const t = useExtracted();
  const format = useFormatter();
  const { actions } = useTodayScreen();
  const { failed, isPending, save } = useSave();
  const { change, subjects } = picked;

  const result = t({
    description:
      "After the learner picked which of the exam's options they take, such as Spanish. {subjects} names what they picked.",
    message: "{subjects} is in your plan.",
    values: { subjects: format.list(subjects, { type: "conjunction" }) },
  });

  const undoButton = change?.canUndo && (
    <SuggestionAction
      onClick={() => save(() => actions.undoExamChoice(change.id), onUndone)}
      busy={isPending}
      icon={<Undo2Icon aria-hidden="true" />}
      variant="outline"
    >
      {t("Undo")}
    </SuggestionAction>
  );

  return (
    <>
      <SuggestionLine>
        <SuggestionResult>{result}</SuggestionResult>
        {undoButton}
      </SuggestionLine>

      <SuggestionContent statement>
        <SuggestionResult>{result}</SuggestionResult>
        {undoButton && <SuggestionActions>{undoButton}</SuggestionActions>}
      </SuggestionContent>
      {failed && <SuggestionSaveError className="mt-2 px-4" />}
    </>
  );
}

export function TodayExamChoice() {
  const t = useExtracted();
  const { actions, today } = useTodayScreen();
  const [picked, setPicked] = useState<Picked | null>(null);
  const { failed, isPending, save } = useSave();
  const choice = today.examChoice;

  if (!picked && !choice) {
    return null;
  }

  const pick = (input: { group: string; subjects: string[] }) =>
    save(
      () => actions.chooseExamOption(input),
      ({ change }) => setPicked({ change, subjects: input.subjects }),
    );

  return (
    <Suggestion
      answered={picked ? (picked.change?.id ?? true) : false}
      data-slot="exam-choice-notice"
      label={t("Exam choice")}
      mark={<SignpostIcon />}
    >
      {picked ? (
        <ChoicePicked onUndone={() => setPicked(null)} picked={picked} />
      ) : (
        choice && (
          <ChoiceQuestion choice={choice} failed={failed} isPending={isPending} onPick={pick} />
        )
      )}
    </Suggestion>
  );
}
