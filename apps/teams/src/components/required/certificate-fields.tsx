"use client";

import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId } from "react";

const MAX_TEXT = 200;

/** What a certificate from another school says, as somebody types or fixes it. Empty words are nothing said. */
export type Said = { doneOn: string; givenBy: string; title: string; validUntil: string };

export function isComplete({ doneOn, title, validUntil }: Said, today: string): boolean {
  return (
    title.trim() !== "" && doneOn !== "" && doneOn <= today && (!validUntil || validUntil >= doneOn)
  );
}

/** The same with nothing where nothing was said, which is how it's kept. */
export function toKept({ doneOn, givenBy, title, validUntil }: Said) {
  return {
    doneOn,
    givenBy: givenBy.trim() || null,
    title: title.trim(),
    validUntil: validUntil || null,
  };
}

/** Beside the photo, so each one can be checked against it. */
export function CertificateFields({
  onChange,
  said,
  today,
}: {
  onChange: (said: Said) => void;
  said: Said;
  today: string;
}) {
  const t = useExtracted();
  const id = useId();

  const texts = [
    {
      key: "title",
      label: t({
        description: "Label of a field: what a certificate is for, such as First aid.",
        message: "What it is",
      }),
    },
    {
      key: "givenBy",
      label: t({
        description: "Label of a field: the school that gave a certificate.",
        message: "Given by",
      }),
    },
  ] as const;

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {texts.map(({ key, label }) => (
        <Field key={key}>
          <FieldLabel htmlFor={`${id}-${key}`}>{label}</FieldLabel>
          <Input
            id={`${id}-${key}`}
            maxLength={MAX_TEXT}
            onChange={(event) => onChange({ ...said, [key]: event.target.value })}
            value={said[key]}
          />
        </Field>
      ))}
      <Field>
        <FieldLabel htmlFor={`${id}-from`}>
          {t({
            description: "Label of a field: the day somebody earned a certificate.",
            message: "Earned on",
          })}
        </FieldLabel>
        <Input
          id={`${id}-from`}
          max={today}
          onChange={(event) => onChange({ ...said, doneOn: event.target.value })}
          type="date"
          value={said.doneOn}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-until`}>
          {t({
            description: "Label of a field: the last day a certificate is good.",
            message: "Until, if it ends",
          })}
        </FieldLabel>
        <Input
          id={`${id}-until`}
          min={said.doneOn}
          onChange={(event) => onChange({ ...said, validUntil: event.target.value })}
          type="date"
          value={said.validUntil}
        />
      </Field>
    </div>
  );
}
