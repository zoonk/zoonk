"use client";

import { getSchoolSubject } from "@/lib/school-subject";
import { type TimetableRow } from "@zoonk/core/schools/classes/class-timetable";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { Input } from "@zoonk/ui/components/input";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type SubjectView } from "./class-setup-view";

const NOTHING = "";
const DASH = "–";

type Day = { day: number; name: string };

/** Typed on a computer and picked on a phone, where the browser's own clock is a tap on it. */
const TIME_CLASS = "w-fit px-2 tabular-nums [&::-webkit-calendar-picker-indicator]:hidden";

/** One time of one day: the subject there, and every other to pick from. */
function SubjectCell({
  label,
  onPick,
  subjects,
  value,
}: {
  label: string;
  onPick: (subjectId: string | undefined) => void;
  subjects: readonly SubjectView[];
  value: string | undefined;
}) {
  const subject = subjects.find(({ id }) => id === value);

  return (
    <div
      className={cn(
        "has-[select:focus-visible]:ring-ring/50 relative flex h-11 items-center gap-2 rounded-lg px-2.5 transition-colors has-[select:focus-visible]:ring-[3px]",
        subject ? "bg-muted hover:bg-muted/70" : "hover:bg-muted border border-dashed",
      )}
    >
      {subject && <SubjectGlyph subject={getSchoolSubject(subject.key)} />}
      <span className="truncate text-sm">{subject?.name}</span>
      <select
        aria-label={label}
        className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
        onChange={({ target }) => onPick(target.value === NOTHING ? undefined : target.value)}
        value={value ?? NOTHING}
      >
        <option value={NOTHING}>{DASH}</option>
        {subjects.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}

function TimeBoxes({
  onChange,
  row: { ends, starts },
}: {
  onChange: (time: { ends: string; starts: string }) => void;
  row: TimetableRow;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Input
        aria-label={t({ description: "The hour a lesson starts.", message: "Starts" })}
        className={TIME_CLASS}
        onChange={({ target }) => target.value && onChange({ ends, starts: target.value })}
        type="time"
        value={starts}
      />
      <span aria-hidden="true" className="text-muted-foreground">
        {DASH}
      </span>
      <Input
        aria-invalid={ends <= starts || undefined}
        aria-label={t({ description: "The hour a lesson ends.", message: "Ends" })}
        className={TIME_CLASS}
        onChange={({ target }) => target.value && onChange({ ends: target.value, starts })}
        type="time"
        value={ends}
      />
    </div>
  );
}

/** The days across and the times down. On a phone the times stay while the days go by. */
export function TimetableTable({
  days,
  label,
  onChange,
  rows,
  subjects,
}: {
  days: readonly Day[];
  label: string;
  onChange: (rows: TimetableRow[]) => void;
  rows: readonly TimetableRow[];
  subjects: readonly SubjectView[];
}) {
  const t = useExtracted();

  const change = (at: number, next: Partial<TimetableRow>) =>
    onChange(rows.map((row, index) => (index === at ? { ...row, ...next } : row)));

  return (
    <div
      aria-label={label}
      className="scroll-fade-x -mx-(--page-gutter) overflow-x-auto px-(--page-gutter) [--scroll-fade-s-size:0px]"
      role="group"
    >
      <table className="w-full table-fixed border-separate border-spacing-0">
        <thead>
          <tr>
            <th className="bg-background sticky inset-s-0 z-10 w-38 sm:w-52" scope="col">
              <span className="sr-only">
                {t({ description: "The hours of a class's lessons.", message: "Time" })}
              </span>
            </th>
            {days.map(({ day, name }) => (
              <th
                className="text-muted-foreground w-34 px-1 pb-2 text-start text-sm font-medium lg:w-auto"
                key={day}
                scope="col"
              >
                <span className="block first-letter:uppercase">{name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, at) => (
            // oxlint-disable-next-line react/no-array-index-key -- Two lines may share a time, and none moves.
            <tr key={at}>
              <th
                className="bg-background sticky inset-s-0 z-10 py-1 pe-3 text-start font-normal"
                scope="row"
              >
                <TimeBoxes onChange={(time) => change(at, time)} row={row} />
              </th>
              {days.map(({ day, name }) => (
                <td className="p-1" key={day}>
                  <SubjectCell
                    label={`${name} ${row.starts}`}
                    onPick={(subjectId) =>
                      change(at, { subjects: { ...row.subjects, [day]: subjectId } })
                    }
                    subjects={subjects}
                    value={row.subjects[day]}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
