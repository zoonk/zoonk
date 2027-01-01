"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { GradeTabs } from "@/components/app/grade-tabs";
import { TextField } from "@/components/app/text-field";
import { useChange } from "@/lib/use-change";
import { setDatesAction, setDayLengthAction, setHolidayAction } from "@/lib/year-actions";
import { Input } from "@zoonk/ui/components/input";
import { MINUTES_PER_HOUR } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type YearView } from "./year-view";

type SheetProps = { onClose: () => void; year: Pick<YearView, "id" | "starts" | "ends" | "terms"> };

export function useYearProblems(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    dates: t("Each part of the year has to start after the last one ends."),
    hasMarks: t("Grades were already given this year, so it stays as it is."),
    outsideYear: t("That day isn’t in this school year."),
  };
}

function DateFields({
  ends,
  name,
  onChange,
  starts,
}: {
  ends: string;
  name: string;
  onChange: (dates: { ends?: string; starts?: string }) => void;
  starts: string;
}) {
  const t = useExtracted();

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{name}</legend>
      <div className="grid grid-cols-2 gap-3">
        <Input
          aria-label={t({ description: "The date a school term starts.", message: "Starts" })}
          onChange={(event) => onChange({ starts: event.target.value })}
          required
          type="date"
          value={starts}
        />
        <Input
          aria-label={t({ description: "The date a school term ends.", message: "Ends" })}
          onChange={(event) => onChange({ ends: event.target.value })}
          required
          type="date"
          value={ends}
        />
      </div>
    </fieldset>
  );
}

export function DatesSheet({ onClose, year }: SheetProps) {
  const t = useExtracted();
  const why = useYearProblems();
  const { change, pending } = useChange();
  const [terms, setTerms] = useState(year.terms);
  const [first, last] = [terms.at(0), terms.at(-1)];

  function save() {
    change(
      () =>
        setDatesAction({
          ends: last?.ends ?? year.ends,
          starts: first?.starts ?? year.starts,
          terms: terms.map(({ ends, key, starts }) => ({ ends, key, starts })),
          yearId: year.id,
        }),
      { onDone: onClose, why },
    );
  }

  return (
    <FormSheet
      busy={pending}
      canSave={terms.every(({ ends, starts }) => starts && ends)}
      onClose={onClose}
      onSubmit={save}
      title={t("Dates")}
    >
      {terms.map(({ ends, key, name, starts }) => (
        <DateFields
          ends={ends}
          key={key}
          name={name}
          onChange={(dates) =>
            setTerms((all) => all.map((term) => (term.key === key ? { ...term, ...dates } : term)))
          }
          starts={starts}
        />
      ))}
    </FormSheet>
  );
}

const LONGEST_DAY = 16;

export type DayLength = { for: string[]; minutes: number; name: string };

export function DayLengthSheet({ lengths, onClose, year }: SheetProps & { lengths: DayLength[] }) {
  const [shown, setShown] = useState(0);
  const length = lengths[shown] ?? lengths[0];
  const [edited, setEdited] = useState<{ hours: string; rest: string } | null>(null);
  const t = useExtracted();
  const { change, pending } = useChange();

  if (!length) {
    return null;
  }

  const { for: reach, minutes } = length;

  const { hours, rest } = edited ?? {
    hours: String(Math.floor(minutes / MINUTES_PER_HOUR)),
    rest: String(minutes % MINUTES_PER_HOUR),
  };

  const total = Number(hours) * MINUTES_PER_HOUR + Number(rest);

  return (
    <FormSheet
      busy={pending}
      canSave={total > 0 && total !== minutes}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            setDayLengthAction({
              ...(reach.length > 0 && { for: reach }),
              minutes: total,
              yearId: year.id,
            }),
          { onDone: onClose },
        )
      }
      title={t("How long is a school day?")}
    >
      <GradeTabs
        groups={lengths.map(({ name }, index) => ({ key: String(index), name }))}
        onShow={(key) => {
          setEdited(null);
          setShown(Number(key));
        }}
        shown={String(shown)}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          inputMode="numeric"
          label={t({
            description: "[time-spent] How many hours.",
            id: "hoursSpent",
            message: "Hours",
          })}
          max={LONGEST_DAY}
          min={0}
          onChange={(value) => setEdited({ hours: value, rest })}
          required
          type="number"
          value={hours}
        />
        <TextField
          inputMode="numeric"
          label={t("Minutes")}
          max={MINUTES_PER_HOUR - 1}
          min={0}
          onChange={(value) => setEdited({ hours, rest: value })}
          required
          type="number"
          value={rest}
        />
      </div>
    </FormSheet>
  );
}

export function HolidaySheet({
  holiday,
  onClose,
  year,
}: SheetProps & { holiday: YearView["undated"][number] }) {
  const t = useExtracted();
  const why = useYearProblems();
  const { change, pending } = useChange();
  const [date, setDate] = useState("");

  return (
    <FormSheet
      busy={pending}
      canSave={date !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(() => setHolidayAction({ date, key: holiday.key, yearId: year.id }), {
          onDone: onClose,
          why,
        })
      }
      title={holiday.name}
    >
      <Input
        aria-label={t("Date")}
        max={year.ends}
        min={year.starts}
        onChange={(event) => setDate(event.target.value)}
        required
        type="date"
        value={date}
      />
    </FormSheet>
  );
}
