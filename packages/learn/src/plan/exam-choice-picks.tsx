"use client";

import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { CheckList, type Choice } from "../onboarding/choice-list";
import { toggleExamOption } from "./exam-option-toggle";

type ExamChoicePicksProps = {
  choice: ExamChoiceView;
  onSave: (subjects: string[]) => void;
  pending: boolean;
  /** Outline where the page beside it keeps its own filled action. */
  saveVariant?: "default" | "outline";
};

function Picks({ choice, onSave, pending, saveVariant = "default" }: ExamChoicePicksProps) {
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
        size="sm"
        variant={saveVariant}
      >
        {t("Save")}
      </Button>
    </div>
  );
}

/** Each option's words, an option candidates take only in a fixed pick saying so. */
function useExamOptionChoices(choice: ExamChoiceView): Choice<string>[] {
  const t = useExtracted();
  const format = useFormatter();

  const labelOf = (name: string) => {
    const option = choice.options.find((item) => item.name === name);
    return option?.shortName ?? option?.name ?? name;
  };

  const describe = (option: ExamChoiceView["options"][number]) => {
    if (!option.fixedPick) {
      return null;
    }

    const others = option.fixedPick.filter((name) => name !== option.name);

    return others.length === 0
      ? t({
          description:
            "Under an exam option, such as a double-length module, that candidates take alone, never with any other option of the same choice",
          message: "Taken on its own",
        })
      : t({
          description:
            "Under an exam option, such as a general module, that candidates take only together with the options named in {options} and with no other",
          message: "Taken together with {options}",
          values: {
            options: format.list(
              others.map((name) => labelOf(name)),
              { type: "conjunction" },
            ),
          },
        });
  };

  return choice.options.map((option) => ({
    description: describe(option),
    label: option.shortName ?? option.name,
    value: option.name,
  }));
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
