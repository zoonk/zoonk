"use client";

import { type ClassField } from "@zoonk/core/requirements/certificate-fields";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { useCertificateLabels } from "./certificate-words";

const MAX_PLACE = 120;
const MAX_TEACHER = 200;
const MOST_HOURS = 400;
const MINUTES_PER_HOUR = 60;

/** As it's typed. */
export type ClassFacts = {
  at: string;
  by: string;
  day: string;
  hours: string;
  jobTitle: string;
  qualification: string;
};

export function toMinutes(hours: string): number | null {
  const minutes = Math.round(Number(hours.replace(",", ".")) * MINUTES_PER_HOUR);
  return minutes > 0 && minutes <= MOST_HOURS * MINUTES_PER_HOUR ? minutes : null;
}

/** What's sent of it: a law's own fields only where it wants them. */
export function toClassInput(
  { at, by, day, hours, jobTitle, qualification }: ClassFacts,
  fields: readonly ClassField[],
) {
  return {
    at: at.trim(),
    by: by.trim(),
    day,
    ...(fields.includes("hours") && { minutes: toMinutes(hours) ?? undefined }),
    ...(fields.includes("instructorQualifications") && { qualification: qualification.trim() }),
    ...(fields.includes("jobTitle") && { jobTitle: jobTitle.trim() }),
  };
}

/** The day, the place and who taught it, and what else its law wants on the certificate. */
export function ClassFactFields({
  fields,
  onChange,
  today,
  value,
}: {
  fields: readonly ClassField[];
  onChange: (changed: Partial<ClassFacts>) => void;
  today: string;
  value: ClassFacts;
}) {
  const t = useExtracted();
  const labels = useCertificateLabels();
  const id = useId();

  const texts = [
    { isShown: true, key: "at", label: labels.place, max: MAX_PLACE },
    { isShown: true, key: "by", label: labels.instructors, max: MAX_TEACHER },
    {
      isShown: fields.includes("instructorQualifications"),
      key: "qualification",
      label: labels.instructorQualifications,
      max: MAX_TEACHER,
    },
    {
      isShown: fields.includes("jobTitle"),
      key: "jobTitle",
      label: labels.jobTitle,
      max: MAX_TEACHER,
    },
  ] as const;

  return (
    <div className="grid gap-5 sm:grid-cols-3">
      <Field>
        <FieldLabel htmlFor={`${id}-day`}>
          {t({ description: "Label over the day a training happened.", message: "Day" })}
        </FieldLabel>
        <Input
          id={`${id}-day`}
          max={today}
          onChange={(event) => onChange({ day: event.target.value })}
          type="date"
          value={value.day}
        />
      </Field>
      {fields.includes("hours") && (
        <Field>
          <FieldLabel htmlFor={`${id}-hours`}>{labels.hours}</FieldLabel>
          <Input
            id={`${id}-hours`}
            inputMode="decimal"
            onChange={(event) => onChange({ hours: event.target.value })}
            value={value.hours}
          />
        </Field>
      )}
      {texts.map(
        ({ isShown, key, label, max }) =>
          isShown && (
            <Field key={key}>
              <FieldLabel htmlFor={`${id}-${key}`}>{label}</FieldLabel>
              <Input
                id={`${id}-${key}`}
                maxLength={max}
                onChange={(event) => onChange({ [key]: event.target.value })}
                value={value[key]}
              />
            </Field>
          ),
      )}
    </div>
  );
}
