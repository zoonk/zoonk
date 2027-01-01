"use client";

import { type OwnQuestion } from "@zoonk/core/schools/tests/own-question";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { RadioGroup, RadioGroupItem } from "@zoonk/ui/components/radio-group";
import { Textarea } from "@zoonk/ui/components/textarea";
import { Toggle } from "@zoonk/ui/components/toggle";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { Choices } from "../app/choices";

const MOST_CHOICES = 5;
const MAX_WORDS = 2000;
const LETTERS = ["A", "B", "C", "D", "E"];

/** A question being written. The rows left empty aren't part of it. */
export type QuestionDraft = {
  kind: OwnQuestion["kind"];
  options: string[];
  right: number;
  sample: string;
  text: string;
};

export const EMPTY_QUESTION: QuestionDraft = {
  kind: "choice",
  options: ["", "", "", ""],
  right: 0,
  sample: "",
  text: "",
};

/** Null while something a student needs is missing. */
export function toOwnQuestion(draft: QuestionDraft): OwnQuestion | null {
  const text = draft.text.trim();

  if (!text) {
    return null;
  }

  if (draft.kind === "written") {
    return { kind: "written", sample: draft.sample.trim(), text };
  }

  const options = draft.options.map((option) => option.trim());
  const right = options[draft.right];
  const filled = options.filter(Boolean);

  return right && filled.length > 1 && new Set(filled).size === filled.length
    ? { kind: "choice", options: filled, right: filled.indexOf(right), text }
    : null;
}

function OptionRows({
  draft: { options, right },
  onChange,
}: {
  draft: QuestionDraft;
  onChange: (change: Partial<QuestionDraft>) => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-sm font-medium">{t("Answers, with the right one picked")}</span>
      <RadioGroup
        aria-label={t("Right answer")}
        onValueChange={(value) => onChange({ right: Number(value) })}
        value={String(right)}
      >
        {options.map((option, place) => (
          <div className="flex items-center gap-3" key={LETTERS[place]}>
            <RadioGroupItem
              aria-label={t("{letter} is right", { letter: LETTERS[place] ?? "" })}
              value={String(place)}
            />
            <Input
              aria-label={t({
                description: "[answer-option] One of the answers of a teacher's own question.",
                message: "Answer {letter}",
                values: { letter: LETTERS[place] ?? "" },
              })}
              autoComplete="off"
              maxLength={MAX_WORDS}
              onChange={({ target }) =>
                onChange({
                  options: options.map((one, index) => (index === place ? target.value : one)),
                })
              }
              value={option}
            />
          </div>
        ))}
      </RadioGroup>
      {options.length < MOST_CHOICES && (
        <Button
          className="self-start"
          edge="start"
          onClick={() => onChange({ options: [...options, ""] })}
          type="button"
          variant="ghost"
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {t("Add an answer")}
        </Button>
      )}
    </div>
  );
}

/** A question in the teacher's own words, or one a model wrote that they're about to take. */
export function OwnQuestionForm({
  draft,
  onChange,
}: {
  draft: QuestionDraft;
  onChange: (draft: QuestionDraft) => void;
}) {
  const t = useExtracted();
  const [textId, sampleId] = [useId(), useId()];
  const patch = (change: Partial<QuestionDraft>) => onChange({ ...draft, ...change });

  return (
    <>
      <Field>
        <FieldLabel htmlFor={textId}>
          {t({
            description: "Over the field for a test's question, whose answers go under it.",
            message: "What do you ask?",
          })}
        </FieldLabel>
        <Textarea
          autoFocus
          className="min-h-24"
          id={textId}
          maxLength={MAX_WORDS}
          onChange={({ target }) => patch({ text: target.value })}
          value={draft.text}
        />
      </Field>
      <Choices label={t("They answer by")}>
        <Toggle
          onPressedChange={() => patch({ kind: "choice" })}
          pressed={draft.kind === "choice"}
          size="lg"
          variant="outline"
        >
          {t({ description: "How students answer a question.", message: "Picking one" })}
        </Toggle>
        <Toggle
          onPressedChange={() => patch({ kind: "written" })}
          pressed={draft.kind === "written"}
          size="lg"
          variant="outline"
        >
          {t({ description: "How students answer a question.", message: "Writing it" })}
        </Toggle>
      </Choices>
      {draft.kind === "choice" ? (
        <OptionRows draft={draft} onChange={patch} />
      ) : (
        <Field>
          <FieldLabel htmlFor={sampleId}>{t("A good answer, for when you check")}</FieldLabel>
          <Textarea
            className="min-h-20"
            id={sampleId}
            maxLength={MAX_WORDS}
            onChange={({ target }) => patch({ sample: target.value })}
            value={draft.sample}
          />
        </Field>
      )}
    </>
  );
}
