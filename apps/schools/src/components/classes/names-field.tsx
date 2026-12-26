"use client";

import { readStudentNames } from "@zoonk/core/schools/classes/read-student-names";
import { CHIP_CLASS } from "@zoonk/learn/_components/chip";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { GradeRows, type PickedGrades } from "./grade-rows";

const MAX_WORDS = 10_000;

/** The names in the box, and in a class of several grades which one each is in. */
export type Named = { grades: PickedGrades; names: string };

export const NOBODY: Named = { grades: {}, names: "" };

/** Whether everybody in the box has a grade, which a class of one gives them all. */
export function areGradesPicked({ grades, names }: Named, gradeKeys: readonly string[]): boolean {
  return (
    gradeKeys.length < 2 ||
    readStudentNames(names).every(({ number }) => gradeKeys.includes(grades[number] ?? ""))
  );
}

/** A name put in the middle moves the numbers after it, and nobody takes the grade picked for another. */
function retype({ grades, names }: Named, typed: string): Named {
  const before = new Map(readStudentNames(names).map(({ name, number }) => [number, name]));

  const same = readStudentNames(typed).flatMap(({ name, number }) => {
    const grade = grades[number];
    return grade && before.get(number) === name ? [[number, grade] as const] : [];
  });

  return { grades: Object.fromEntries(same), names: typed };
}

/** One box for a whole class: names or numbers, however they come. Under it, who it made. */
export function NamesField({
  classGrades,
  onChange,
  value: { grades, names },
}: {
  classGrades: readonly { key: string; name: string }[];
  onChange: (value: Named) => void;
  value: Named;
}) {
  const t = useExtracted();
  const id = useId();
  const students = readStudentNames(names);

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("Students")}</FieldLabel>
      <Textarea
        autoComplete="off"
        className="min-h-32"
        id={id}
        maxLength={MAX_WORDS}
        onChange={(event) => onChange(retype({ grades, names }, event.target.value))}
        placeholder={t("First names, or just how many there are")}
        spellCheck={false}
        value={names}
      />
      {students.length > 0 && (
        <div className="flex flex-col gap-2" role="status">
          <span className="text-sm font-medium">
            {t("{count, plural, one {# student} other {# students}}", { count: students.length })}
          </span>
          {classGrades.length < 2 && (
            <span className="flex flex-wrap gap-1.5">
              {students.map(({ name, number }) => (
                <span className={CHIP_CLASS} key={number}>
                  {name}
                </span>
              ))}
            </span>
          )}
        </div>
      )}
      {students.length > 0 && classGrades.length > 1 && (
        <GradeRows
          grades={classGrades}
          onChange={(next) => onChange({ grades: next, names })}
          picked={grades}
          students={students.map(({ name, number }) => ({ id: String(number), name }))}
        />
      )}
    </Field>
  );
}
