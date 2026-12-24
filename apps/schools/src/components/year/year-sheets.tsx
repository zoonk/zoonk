"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { useChange } from "@/lib/use-change";
import {
  setCycleAction,
  setDatesAction,
  setDayLengthAction,
  setHolidayAction,
  splitYearAction,
} from "@/lib/year-actions";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { MINUTES_PER_HOUR } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type YearCalendar, type YearView } from "./year-view";

type SheetProps = { onClose: () => void; year: YearView };

function useWhy(): Partial<Record<string, string>> {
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
  const why = useWhy();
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

export function SplitSheet({ onClose, year }: SheetProps) {
  const t = useExtracted();
  const why = useWhy();
  const { change, pending } = useChange();
  const used = year.splits.find(({ isUsed }) => isUsed)?.key ?? null;
  const [into, setInto] = useState(used);

  return (
    <FormSheet
      busy={pending}
      canSave={into !== null && into !== used}
      onClose={onClose}
      onSubmit={() =>
        change(() => splitYearAction({ into: into ?? "", yearId: year.id }), {
          onDone: onClose,
          why,
        })
      }
      title={t("How the year is split")}
    >
      <ChoiceRows
        choices={year.splits.map(({ key, name }) => ({ label: name, value: key }))}
        label={t("How the year is split")}
        onChange={setInto}
        value={into}
      />
    </FormSheet>
  );
}

const LONGEST_DAY = 16;

/** For whoever keeps the calendar on the screen, and nobody else. */
export function DayLengthSheet({
  calendar: { for: reach },
  minutes,
  onClose,
  year,
}: SheetProps & { calendar: YearCalendar; minutes: number }) {
  const t = useExtracted();
  const ids = { hours: useId(), minutes: useId() };
  const { change, pending } = useChange();
  const [hours, setHours] = useState(String(Math.floor(minutes / MINUTES_PER_HOUR)));
  const [rest, setRest] = useState(String(minutes % MINUTES_PER_HOUR));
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
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor={ids.hours}>{t("Hours")}</FieldLabel>
          <Input
            id={ids.hours}
            inputMode="numeric"
            max={LONGEST_DAY}
            min={0}
            onChange={(event) => setHours(event.target.value)}
            required
            type="number"
            value={hours}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={ids.minutes}>{t("Minutes")}</FieldLabel>
          <Input
            id={ids.minutes}
            inputMode="numeric"
            max={MINUTES_PER_HOUR - 1}
            min={0}
            onChange={(event) => setRest(event.target.value)}
            required
            type="number"
            value={rest}
          />
        </Field>
      </div>
    </FormSheet>
  );
}

const CYCLES = {
  ab: { by: "classDay", days: 2 },
  everyTwoWeeks: { by: "week", weeks: 2 },
  everyWeek: { by: "week", weeks: 1 },
} as const satisfies Record<string, YearView["cycle"]>;

type CycleKey = keyof typeof CYCLES;

export function toCycleKey(cycle: YearView["cycle"]): CycleKey {
  if (cycle.by === "classDay") {
    return "ab";
  }

  return cycle.weeks > 1 ? "everyTwoWeeks" : "everyWeek";
}

export function useCycleNames(): Record<CycleKey, string> {
  const t = useExtracted();

  return {
    ab: t({
      description: "A school timetable whose days take turns, whatever the weekday.",
      message: "A and B days",
    }),
    everyTwoWeeks: t({
      description: "A school timetable that comes round every two weeks.",
      message: "Two weeks that alternate",
    }),
    everyWeek: t({
      description: "A school timetable that's the same every week.",
      message: "The same every week",
    }),
  };
}

export function CycleSheet({ onClose, year }: SheetProps) {
  const t = useExtracted();
  const names = useCycleNames();
  const { change, pending } = useChange();
  const used = toCycleKey(year.cycle);
  const [next, setNext] = useState(used);
  // Weekdays and A and B days don't line up, so hours can't be carried over between them.
  const losesHours = (used === "ab") !== (next === "ab");

  return (
    <FormSheet
      busy={pending}
      canSave={next !== used}
      onClose={onClose}
      onSubmit={() =>
        change(() => setCycleAction({ cycle: CYCLES[next], yearId: year.id }), { onDone: onClose })
      }
      title={t("Timetable")}
    >
      <ChoiceRows
        choices={(["everyWeek", "everyTwoWeeks", "ab"] as const).map((key) => ({
          label: names[key],
          value: key,
        }))}
        label={t("Timetable")}
        onChange={setNext}
        value={next}
      />
      <div role="status">
        <p className={losesHours ? "text-muted-foreground text-sm" : "invisible text-sm"}>
          {t("The hours your classes already have will be cleared.")}
        </p>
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
  const why = useWhy();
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
