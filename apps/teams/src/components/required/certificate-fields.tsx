"use client";

import { useExtracted } from "next-intl";
import { LabeledInput } from "./labeled-input";

const MAX_TEXT = 200;

/** Empty words are nothing said. */
export type Said = { doneOn: string; givenBy: string; title: string; validUntil: string };

export function isComplete({ doneOn, title, validUntil }: Said, today: string): boolean {
  return (
    title.trim() !== "" && doneOn !== "" && doneOn <= today && (!validUntil || validUntil >= doneOn)
  );
}

export function toKept({ doneOn, givenBy, title, validUntil }: Said) {
  return {
    doneOn,
    givenBy: givenBy.trim() || null,
    title: title.trim(),
    validUntil: validUntil || null,
  };
}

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

  const texts = [
    {
      key: "title",
      label: t({
        description:
          "[certificate-subject] Label of a field: what a certificate is for, such as First aid.",
        id: "certificateSubject",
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
        <LabeledInput
          key={key}
          label={label}
          maxLength={MAX_TEXT}
          onChange={(typed) => onChange({ ...said, [key]: typed })}
          value={said[key]}
        />
      ))}
      <LabeledInput
        label={t({
          description: "Label of a field: the day somebody earned a certificate.",
          message: "Earned on",
        })}
        max={today}
        onChange={(doneOn) => onChange({ ...said, doneOn })}
        type="date"
        value={said.doneOn}
      />
      <LabeledInput
        label={t({
          description: "Label of a field: the last day a certificate is good.",
          message: "Until, if it ends",
        })}
        min={said.doneOn}
        onChange={(validUntil) => onChange({ ...said, validUntil })}
        type="date"
        value={said.validUntil}
      />
    </div>
  );
}
