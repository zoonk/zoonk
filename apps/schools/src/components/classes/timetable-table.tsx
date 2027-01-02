"use client";

import { type TimetableRow } from "@zoonk/core/schools/classes/class-timetable";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Input } from "@zoonk/ui/components/input";
import { cn } from "@zoonk/ui/lib/utils";
import { formatClockTime } from "@zoonk/utils/date-format";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { getSubjectPicture } from "../look/kind-stickers";
import { type SubjectView } from "./class-setup-view";

const NOTHING = "";
const DASH = "–";
const PICTURE_SIZE = 96;

type Day = { day: number; name: string };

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
        "has-[select:focus-visible]:ring-ring/50 relative flex h-15 items-center justify-center gap-3 rounded-lg transition-colors has-[select:focus-visible]:ring-[3px] lg:h-16 lg:justify-start lg:px-3",
        subject ? "bg-muted/70 hover:bg-muted" : "hover:bg-muted border-input border border-dashed",
      )}
    >
      {subject ? (
        <LessonPicture
          className="size-9 shrink-0 lg:size-10"
          picture={getSubjectPicture({ subjectKey: subject.key })}
          size={PICTURE_SIZE}
        />
      ) : (
        <PlusIcon aria-hidden="true" className="text-muted-foreground size-4 lg:mx-auto" />
      )}
      {subject && (
        <span className="long-words line-clamp-2 min-w-0 text-sm leading-4.5 font-medium max-lg:hidden">
          {subject.name}
        </span>
      )}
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

/** Typed on a computer. A phone has no room for the browser's own, so it's drawn short, and a tap opens the clock. */
function TimeBox({
  isWrong = false,
  label,
  onChange,
  time,
}: {
  isWrong?: boolean;
  label: string;
  onChange: (time: string) => void;
  time: string;
}) {
  const locale = useAppLocale();

  return (
    <span className="max-lg:has-[input:focus-visible]:ring-ring/50 relative flex h-7 w-full items-center justify-center rounded-md max-lg:has-[input:focus-visible]:ring-[3px] lg:h-auto lg:w-fit">
      <span
        aria-hidden="true"
        className={cn("text-xs tabular-nums lg:hidden", isWrong && "text-destructive")}
      >
        {formatClockTime({ locale, time })}
      </span>
      <Input
        aria-invalid={isWrong || undefined}
        aria-label={label}
        className="text-center tabular-nums max-lg:absolute max-lg:inset-0 max-lg:h-full max-lg:opacity-0 lg:w-fit lg:px-2 lg:text-sm [&::-webkit-calendar-picker-indicator]:hidden"
        onChange={({ target }) => target.value && onChange(target.value)}
        type="time"
        value={time}
      />
    </span>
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
    <div className="flex flex-col items-center lg:flex-row lg:gap-1">
      <TimeBox
        label={t({ description: "The hour a lesson starts.", message: "Starts" })}
        onChange={(time) => onChange({ ends, starts: time })}
        time={starts}
      />
      <span aria-hidden="true" className="text-muted-foreground max-lg:hidden">
        {DASH}
      </span>
      <TimeBox
        isWrong={ends <= starts}
        label={t({ description: "The hour a lesson ends.", message: "Ends" })}
        onChange={(time) => onChange({ ends: time, starts })}
        time={ends}
      />
    </div>
  );
}

/** The days across and the times down, all of it in sight on a phone too, where a subject is its picture. */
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
    <div aria-label={label} role="group">
      <table className="w-full table-fixed border-separate border-spacing-0">
        <thead>
          <tr>
            <th className="w-13 lg:w-52" scope="col">
              <span className="sr-only">
                {t({ description: "The hours of a class's lessons.", message: "Time" })}
              </span>
            </th>
            {days.map(({ day, name }) => (
              <th
                className="text-muted-foreground px-0.5 pb-2 text-center text-xs font-medium lg:px-1 lg:text-start lg:text-sm"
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
              <th className="py-0.5 pe-1 text-start font-normal lg:py-1 lg:pe-3" scope="row">
                <TimeBoxes onChange={(time) => change(at, time)} row={row} />
              </th>
              {days.map(({ day, name }) => (
                <td className="p-0.5 lg:p-1" key={day}>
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
