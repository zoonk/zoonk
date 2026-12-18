"use client";

import { MAX_CONDITION_NOTE_LENGTH } from "@zoonk/core/profile/questions/profile-question-rules";
import { MAX_SAYING_LENGTH } from "@zoonk/core/profile/sayings/saying-contract";
import { Label } from "@zoonk/ui/components/label";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { CheckList } from "../onboarding/choice-list";
import { TextField } from "../onboarding/steps/text-field";
import { type BodyProps, setText, usePicker } from "./profile-body-parts";
import { SuggestionChips } from "./profile-chips";

function changedRow(previous: readonly string[], next: readonly string[]): string | undefined {
  return next.find((id) => !previous.includes(id)) ?? previous.find((id) => !next.includes(id));
}

function RowsBody(props: BodyProps & { label: string }) {
  const { draft, question } = props;
  const picker = usePicker(props);

  return (
    <CheckList
      choices={question.options.map((option) => ({
        description: option.description ?? undefined,
        label: option.label,
        value: option.id,
      }))}
      label={props.label}
      onChange={(next) => {
        const changed = changedRow(draft.picks, next);

        if (changed) {
          picker.toggle(changed);
        }
      }}
      readOnly={props.readOnly}
      value={draft.picks}
    />
  );
}

export function ConditionsBody(props: BodyProps & { label: string }) {
  const t = useExtracted();
  const { draft } = props;

  return (
    <>
      <RowsBody {...props} />

      {draft.picks.includes("other") && (
        <TextField
          autoFocus={!props.question.saved.picks.includes("other")}
          label={t("What should we know?")}
          maxLength={MAX_CONDITION_NOTE_LENGTH}
          onChange={(text) => setText(props, text)}
          required
          value={draft.text}
        />
      )}
    </>
  );
}

/** Joins a suggestion to what's typed as its own sentence. */
function addSentence(text: string, sentence: string): string {
  const typed = text.trimEnd();

  if (!typed) {
    return sentence;
  }

  return `${typed}${/[.!?。！？]$/u.test(typed) ? "" : "."} ${sentence}`;
}

/**
 * One optional line in the learner's own words, saved as they wrote it. Each suggestion is a
 * sentence something already reads (the lesson order, the buddy), and goes once it's in the field.
 */
export function SupportBody(props: BodyProps & { label: string }) {
  const t = useExtracted();
  const fieldId = useId();
  const { draft } = props;

  const suggestions = [
    t({
      description:
        "A suggestion the learner can add to their answer about how they learn best: they want to try or decide something before it's explained.",
      message: "Let me try it first",
    }),
    t({
      description:
        "A suggestion the learner can add to their answer about how they learn best: they want the explanation before they try.",
      message: "Explain it before I try",
    }),
    t({
      description:
        "A suggestion the learner can add to their answer about how they learn best: short explanations and answers.",
      message: "Keep explanations short",
    }),
  ].filter((suggestion) => !draft.text.includes(suggestion));

  return (
    <div className="flex flex-col gap-3">
      <Label className="sr-only" htmlFor={fieldId}>
        {props.label}
      </Label>
      <Textarea
        autoFocus
        className="md:text-reading text-base"
        id={fieldId}
        maxLength={MAX_SAYING_LENGTH}
        onChange={(event) => setText(props, event.target.value)}
        readOnly={props.readOnly}
        value={draft.text}
      />

      {suggestions.length > 0 && !props.readOnly && (
        <SuggestionChips
          label={t({
            description:
              "Names, for screen readers, the sentences the learner can add with one tap.",
            message: "Suggestions",
          })}
          onPick={(suggestion) => setText(props, addSentence(draft.text, suggestion))}
          suggestions={suggestions}
        />
      )}
    </div>
  );
}
