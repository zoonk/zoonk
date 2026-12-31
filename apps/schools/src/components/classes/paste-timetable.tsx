"use client";

import { type TimetableRow } from "@zoonk/core/schools/classes/class-timetable";
import { type ReadTimetable, readTimetable } from "@zoonk/core/schools/classes/read-timetable";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, FieldError, FieldLabel } from "@zoonk/ui/components/field";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type ClassView } from "./class-setup-view";

const SHOWN = 3;

/** What a school's own spreadsheet has already, in place of picking it all again. */
export function PasteTimetable({
  dayNames,
  onRead,
  rows,
  schoolClass: { cycle, subjects },
  week,
}: {
  dayNames: readonly string[];
  onRead: (read: ReadTimetable) => void;
  rows: readonly TimetableRow[];
  schoolClass: Pick<ClassView, "cycle" | "subjects">;
  /** Which of the cycle's weeks is on the screen. */
  week: number;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const id = useId();
  const [text, setText] = useState("");

  const example = [
    ["", ...dayNames.slice(0, SHOWN)],
    ...rows
      .slice(0, 2)
      .map(({ starts }, at) => [
        starts,
        ...Array.from(
          { length: SHOWN },
          (_, day) => subjects[(at + day) % Math.max(1, subjects.length)]?.name ?? "",
        ),
      ]),
  ];

  function read(typed: string) {
    const found = readTimetable({ bells: rows, cycle, language, subjects, text: typed, week });

    if (found && found.rows.length > 0) {
      onRead(found);
    } else {
      setText(typed);
    }
  }

  return (
    <Field className="max-w-column">
      <FieldLabel htmlFor={id}>{t("Paste it from your spreadsheet")}</FieldLabel>
      <Textarea
        aria-invalid={text !== "" || undefined}
        autoFocus
        className="text-sm tab-40"
        id={id}
        onChange={({ target }) => read(target.value)}
        placeholder={example.map((line) => line.join("\t")).join("\n")}
        rows={SHOWN}
        value={text}
        wrap="off"
      />
      {text !== "" && (
        <FieldError>{t("We found no table with the days of the week in it.")}</FieldError>
      )}
    </Field>
  );
}
