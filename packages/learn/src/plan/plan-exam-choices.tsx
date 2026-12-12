"use client";

import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { safeAsync } from "@zoonk/utils/error";
import { SignpostIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useTransition } from "react";
import { PageSectionTitle } from "../_components/page";
import { useChangeSaveFailed } from "../_components/save-error";
import { SelectRow } from "../_components/select-row";
import {
  Suggestion,
  SuggestionActions,
  SuggestionHeader,
  SuggestionLine,
  SuggestionOpen,
  SuggestionResult,
  SuggestionSummary,
} from "../_components/suggestion";
import { useStillMounted } from "../_utils/use-still-mounted";
import { ExamChoicePicks, ExamPickLimit } from "./exam-choice-picks";
import { ExamChoiceAnswers, useExamChoiceQuestion } from "./exam-choice-question";
import { useSharedRequest } from "./layout-shared";
import { usePlanScreen } from "./plan-context";
import { useReportEditorChange } from "./plan-editor-change-context";
import {
  SlotContent,
  type SlotItem,
  SlotUndo,
  usePlanSuggestionSlot,
  useSlotAnswer,
} from "./plan-suggestion-context";
import { usePlanChangeSentence } from "./use-change-sentence";
import { useTappedChoice } from "./use-tapped-choice";

function useExamChoice({ onChange }: { onChange?: (change: PathChangeView) => void } = {}) {
  const { actions, keepFocus } = usePlanScreen();
  const editor = useReportEditorChange();
  const [isPending, startTransition] = useTransition();
  const saveFailed = useChangeSaveFailed();
  const isMounted = useStillMounted();
  const request = useSharedRequest("choose", isPending);

  const choose = (input: { group: string; subjects: string[] }, answer?: () => void) => {
    keepFocus();

    startTransition(async () => {
      request.start();

      const { data: outcome } = await safeAsync(() =>
        untilNavigation(actions.chooseExamOption(input)),
      );

      if (outcome === LEFT) {
        return;
      }

      // Updates after an `await` join the transition only when started in one again.
      startTransition(() => {
        if (!outcome) {
          saveFailed();
        }

        if (outcome?.change) {
          editor.report(outcome.change);
        }

        if (isMounted()) {
          answer?.();

          if (outcome?.change) {
            onChange?.(outcome.change);
          }
        }
      });
    });
  };

  return { choose, isPending: request.busy };
}

/** A choice of one, as a row in the sheet's list. */
function OneOptionChoice({ choice }: { choice: ExamChoiceView }) {
  const t = useExtracted();
  const { choose, isPending } = useExamChoice();
  const [saved = ""] = choice.subjects;
  const tapped = useTappedChoice(saved);
  const picked = choice.options.find((option) => option.name === tapped.shown);

  return (
    <SelectRow
      icon={<SignpostIcon />}
      label={choice.group}
      onChange={(value) => choose({ group: choice.group, subjects: [value] }, tapped.pick(value))}
      pending={isPending}
      shown={picked ? (picked.shortName ?? picked.name) : t("Not set")}
      value={tapped.shown}
    >
      {!tapped.shown && (
        <option disabled value="">
          {t("Not set")}
        </option>
      )}
      {choice.options.map((option) => (
        <option key={option.name} value={option.name}>
          {option.shortName ?? option.name}
        </option>
      ))}
    </SelectRow>
  );
}

function ManyOptionsChoice({ choice }: { choice: ExamChoiceView }) {
  const labelId = useId();
  const { choose, isPending } = useExamChoice();

  return (
    <section aria-labelledby={labelId} className="flex flex-col gap-2">
      <PageSectionTitle id={labelId}>{choice.group}</PageSectionTitle>

      <div className="flex flex-col gap-3">
        <ExamPickLimit take={choice.take} />

        <ExamChoicePicks
          choice={choice}
          onSave={(subjects) => choose({ group: choice.group, subjects })}
          pending={isPending}
          saveSize="lg"
        />
      </div>
    </section>
  );
}

/** The exam's choices of one, as rows for the list they share with its other settings. */
export function ExamChoiceRows() {
  const { plan } = usePlanScreen();

  return plan.examChoices
    .filter((choice) => choice.take <= 1)
    .map((choice) => <OneOptionChoice choice={choice} key={choice.group} />);
}

/** The exam's choices of several, each with its options in sight. */
export function ExamChoiceSections() {
  const { plan } = usePlanScreen();

  return plan.examChoices
    .filter((choice) => choice.take > 1)
    .map((choice) => <ManyOptionsChoice choice={choice} key={choice.group} />);
}

export function ExamChoiceSuggestion({ item }: { item: Extract<SlotItem, { kind: "choice" }> }) {
  const t = useExtracted();
  const sentence = usePlanChangeSentence();
  const question = useExamChoiceQuestion();
  const { setResult } = usePlanSuggestionSlot();
  const answer = useSlotAnswer(item);
  const { choice } = item;
  const title = question(choice);

  const { choose, isPending } = useExamChoice({
    onChange: (change) => setResult({ change, item, text: sentence(change) }),
  });

  const undo = answer && <SlotUndo item={item} />;

  return (
    <Suggestion answered={answer !== null} label={title} mark={<SignpostIcon />}>
      <SuggestionLine className="**:data-[slot=button]:min-h-control">
        {answer ? (
          <>
            <SuggestionResult>{answer.text}</SuggestionResult>
            {undo}
          </>
        ) : (
          <>
            <SuggestionSummary>{title}</SuggestionSummary>
            <SuggestionOpen>{t("Choose")}</SuggestionOpen>
          </>
        )}
      </SuggestionLine>

      <SlotContent>
        <SuggestionHeader>{title}</SuggestionHeader>

        {answer ? (
          <>
            <SuggestionResult>{answer.text}</SuggestionResult>
            <SuggestionActions>{undo}</SuggestionActions>
          </>
        ) : (
          <ExamChoiceAnswers choice={choice} onPick={choose} pending={isPending} />
        )}
      </SlotContent>
    </Suggestion>
  );
}
