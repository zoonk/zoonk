"use client";

import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { SuggestionAction, SuggestionActions } from "../_components/suggestion";
import { takesAny } from "../_utils/use-choice-left-out";
import { CheckList, type Choice } from "../onboarding/choice-list";
import { toggleExamOption } from "./exam-option-toggle";

type ExamChoicePicksProps = {
  choice: ExamChoiceView;
  onSave: (subjects: string[]) => void;
  pending: boolean;
  editor?: boolean;
  /** Outline where the page beside it keeps its own filled action. */
  saveVariant?: "default" | "outline";
};

function Picks({
  choice,
  onSave,
  pending,
  editor = false,
  saveVariant = "default",
}: ExamChoicePicksProps) {
  const t = useExtracted();
  const [draft, setDraft] = useState<string[]>(choice.subjects);

  const isSaved =
    draft.length === choice.subjects.length &&
    draft.every((name) => choice.subjects.includes(name));

  const action = {
    busy: pending,
    disabled: draft.length === 0 || isSaved,
    onClick: () =>
      onSave(
        choice.options.flatMap((option) => (draft.includes(option.name) ? [option.name] : [])),
      ),
    variant: saveVariant,
  };

  return (
    <div className="flex flex-col gap-3">
      <ExamOptionChecks
        choice={choice}
        numberKeys={false}
        onChange={setDraft}
        readOnly={pending}
        value={draft}
      />

      {editor ? (
        // oxlint-disable-next-line zoonk/main-action-in-bar -- One question among the plan editor's, saved by itself.
        <Button {...action} className="self-start" focusableWhenDisabled size="lg">
          {t("Save")}
        </Button>
      ) : (
        <SuggestionActions main={<SuggestionAction {...action}>{t("Save")}</SuggestionAction>} />
      )}
    </div>
  );
}

/**
 * One row per pick a tap makes: options taken only together share a row ("A + B"), and an option
 * that fills every place alone says so, since picking it replaces the rest.
 */
function useExamOptionChoices(choice: ExamChoiceView): Choice<string>[] {
  const t = useExtracted();

  const labelOf = (name: string) => {
    const option = choice.options.find((item) => item.name === name);
    return option?.shortName ?? option?.name ?? name;
  };

  return choice.options.flatMap((option) => {
    const pick = option.fixedPick;

    if (pick && pick.length > 1) {
      const label = pick.map((name) => labelOf(name)).join(" + ");
      return pick[0] === option.name ? [{ label, value: option.name }] : [];
    }

    const fillsAll =
      choice.take === 2
        ? t({
            description:
              "Under an exam option, such as a double-length module, that takes both places of a choice whose candidates take two options, so picking it replaces the others",
            message: "Counts as both",
          })
        : t({
            description:
              "Under an exam option that takes every place of a choice whose candidates take {take} options, so picking it replaces the others. {take} is 3 or more",
            message: "Counts as all {take, number}",
            values: { take: choice.take },
          });

    const label = labelOf(option.name);
    return [{ label: pick ? `${label} · ${fillsAll}` : label, value: option.name }];
  });
}

/**
 * The options of a choice whose candidates take several, as check rows: up to `take` that combine,
 * or one fixed pick whole, which a tap swaps for the rest.
 */
export function ExamOptionChecks({
  choice,
  numberKeys,
  onChange,
  readOnly,
  value,
}: {
  choice: ExamChoiceView;
  numberKeys: boolean;
  onChange: (value: string[]) => void;
  readOnly: boolean;
  value: readonly string[];
}) {
  return (
    <CheckList
      choices={useExamOptionChoices(choice)}
      label={choice.group}
      numberKeys={numberKeys}
      onChange={onChange}
      readOnly={readOnly}
      toggle={(picked, name) => toggleExamOption({ choice, name, picked })}
      value={value}
    />
  );
}

/** How many options a choice takes, where nothing above the picks says it already; nothing when any number may be taken. */
export function ExamPickLimit({ choice }: { choice: Pick<ExamChoiceView, "options" | "take"> }) {
  const t = useExtracted();

  if (takesAny(choice)) {
    return null;
  }

  return (
    <p className="text-muted-foreground text-sm">
      {t("Pick up to {take, number}.", { take: choice.take })}
    </p>
  );
}

/**
 * The options of a choice whose candidates take several, saved together so the plan isn't rebuilt
 * on every tick; the draft starts again from the saved pick whenever it changes, as after an undo.
 */
export function ExamChoicePicks(props: ExamChoicePicksProps) {
  return (
    <Picks
      key={JSON.stringify([props.choice.group, props.choice.options, props.choice.subjects])}
      {...props}
    />
  );
}

function replacesSubject(choice: ExamChoiceView) {
  return (
    choice.take === 1 && choice.unavailable?.length === 1 && choice.unavailable[0] === choice.group
  );
}

export function useReplacementQuestion() {
  const t = useExtracted();

  return function replacementQuestion(choice: ExamChoiceView): string | null {
    return replacesSubject(choice)
      ? t("Which subject should replace {subject}?", { subject: choice.group })
      : null;
  };
}

export function UnavailableChoice({ choice }: { choice: ExamChoiceView }) {
  const t = useExtracted();
  const format = useFormatter();

  return choice.unavailable?.length && !replacesSubject(choice) ? (
    <p className="text-muted-foreground text-sm">
      <s>{format.list(choice.unavailable, { type: "conjunction" })}</s>
      {" · "}
      {t("No longer available")}
    </p>
  ) : null;
}
