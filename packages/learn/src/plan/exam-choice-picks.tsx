"use client";

import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CheckList, type Choice } from "../onboarding/choice-list";
import { toggleExamOption } from "./exam-option-toggle";

type ExamChoicePicksProps = {
  choice: ExamChoiceView;
  onSave: (subjects: string[]) => void;
  pending: boolean;
  saveSize?: "sm" | "lg";
  /** Outline where the page beside it keeps its own filled action. */
  saveVariant?: "default" | "outline";
};

function Picks({
  choice,
  onSave,
  pending,
  saveSize = "sm",
  saveVariant = "default",
}: ExamChoicePicksProps) {
  const t = useExtracted();
  const [draft, setDraft] = useState<string[]>(choice.subjects);

  const isSaved =
    draft.length === choice.subjects.length &&
    draft.every((name) => choice.subjects.includes(name));

  return (
    <div className="flex flex-col gap-3">
      <ExamOptionChecks
        choice={choice}
        numberKeys={false}
        onChange={setDraft}
        readOnly={pending}
        value={draft}
      />

      <Button
        busy={pending}
        className="self-start"
        disabled={draft.length === 0 || isSaved}
        focusableWhenDisabled
        onClick={() =>
          onSave(
            choice.options.flatMap((option) => (draft.includes(option.name) ? [option.name] : [])),
          )
        }
        size={saveSize}
        variant={saveVariant}
      >
        {t("Save")}
      </Button>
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

    return [
      { ...(pick && { description: fillsAll }), label: labelOf(option.name), value: option.name },
    ];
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

/** How many options a choice takes, where nothing above the picks says it already. */
export function ExamPickLimit({ take }: { take: number }) {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm">{t("Pick up to {take, number}.", { take })}</p>
  );
}

/**
 * The options of a choice whose candidates take several, saved together so the plan isn't rebuilt
 * on every tick; the draft starts again from the saved pick whenever it changes, as after an undo.
 */
export function ExamChoicePicks(props: ExamChoicePicksProps) {
  return <Picks key={props.choice.subjects.join("\n")} {...props} />;
}
