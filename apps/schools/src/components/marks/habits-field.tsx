"use client";

import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId } from "react";

const MOST_HABITS = 12;
const MOST_NAME = 60;

/** The habits typed, once each. */
export function readHabits(text: string): string[] {
  const lines = text.split("\n").map((line) => line.trim().slice(0, MOST_NAME));
  return [...new Set(lines.filter(Boolean))].slice(0, MOST_HABITS);
}

/** What the columns of a term are called, of one kind. */
export function listTitles({
  columns,
  kind,
  termKey,
}: Pick<SeenGrades, "columns"> & { kind: "habit" | "skill"; termKey: string | undefined }) {
  return columns
    .filter((column) => column.termKey === termKey && column.kind === kind)
    .map(({ title }) => title);
}

/** The term before had them, and a report sets the two side by side. */
export function findTermBefore({
  termKey,
  terms,
}: Pick<SeenGrades, "terms"> & { termKey: string }): string | undefined {
  return terms[terms.findIndex(({ key }) => key === termKey) - 1]?.key;
}

export function HabitsField({
  onChange,
  text,
}: {
  onChange: (text: string) => void;
  text: string;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>
        {t({
          description:
            "How students work, such as listening to others: each habit gets its own level in a report.",
          message: "Habits of work, one on each line",
        })}
      </FieldLabel>
      <Textarea
        id={id}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("Works well with others")}
        value={text}
      />
    </Field>
  );
}
