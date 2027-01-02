"use client";

import { type ClassField } from "@zoonk/core/requirements/certificate-fields";
import { useExtracted } from "next-intl";
import { useCertificateLabels } from "./certificate-words";
import { LabeledInput } from "./labeled-input";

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
      <LabeledInput
        label={t({ description: "Label over the day a training happened.", message: "Day" })}
        max={today}
        onChange={(day) => onChange({ day })}
        type="date"
        value={value.day}
      />
      {fields.includes("hours") && (
        <LabeledInput
          inputMode="decimal"
          label={labels.hours}
          onChange={(hours) => onChange({ hours })}
          value={value.hours}
        />
      )}
      {texts.map(
        ({ isShown, key, label, max }) =>
          isShown && (
            <LabeledInput
              key={key}
              label={label}
              maxLength={max}
              onChange={(typed) => onChange({ [key]: typed })}
              value={value[key]}
            />
          ),
      )}
    </div>
  );
}
