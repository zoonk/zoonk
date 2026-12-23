"use client";

import { readStudentNames } from "@zoonk/core/schools/classes/read-student-names";
import { CHIP_CLASS } from "@zoonk/learn/_components/chip";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId } from "react";

const MAX_WORDS = 10_000;

/** One box for a whole class: names or numbers, however they come. Under it, who it made. */
export function NamesField({
  onChange,
  value,
}: {
  onChange: (value: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const id = useId();
  const students = readStudentNames(value);

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("Students")}</FieldLabel>
      <Textarea
        autoComplete="off"
        className="min-h-32"
        id={id}
        maxLength={MAX_WORDS}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("First names, or just how many there are")}
        spellCheck={false}
        value={value}
      />
      {students.length > 0 && (
        <div className="flex flex-col gap-2" role="status">
          <span className="text-sm font-medium">
            {t("{count, plural, one {# student} other {# students}}", { count: students.length })}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {students.map(({ name, number }) => (
              <span className={CHIP_CLASS} key={number}>
                {name}
              </span>
            ))}
          </span>
        </div>
      )}
    </Field>
  );
}
