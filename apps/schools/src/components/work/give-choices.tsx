"use client";

import { showNearDay } from "@/lib/school-clock";
import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Toggle } from "@zoonk/ui/components/toggle";
import { CalendarDaysIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useRef } from "react";
import { Choices } from "../app/choices";
import { PickStudents } from "../app/pick-students";

/** Another day than the two offered, in the phone's own calendar. */
function OtherDay({
  lastDay,
  onPick,
  picked,
  today,
}: {
  lastDay: string;
  onPick: (day: string) => void;
  /** Set when it isn't one of the offered days. */
  picked: string | null;
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const ref = useRef<HTMLInputElement>(null);

  return (
    <span className="relative">
      <input
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full opacity-0"
        max={lastDay}
        min={today}
        onChange={({ target }) => target.value && target.validity.valid && onPick(target.value)}
        ref={ref}
        tabIndex={-1}
        type="date"
        value={picked ?? ""}
      />
      <Toggle
        aria-label={picked ? undefined : t("Another day")}
        onPressedChange={() => ref.current?.showPicker()}
        pressed={picked !== null}
        size="lg"
        variant="outline"
      >
        {picked ? (
          <span className="block first-letter:uppercase">
            {showNearDay({ day: picked, locale, today })}
          </span>
        ) : (
          <CalendarDaysIcon />
        )}
      </Toggle>
    </span>
  );
}

/** Two days work is usually for, any day, or one from the calendar. */
export function DueChoices({
  dueOn,
  given: { dueDays, lastDay, today },
  onPick,
}: {
  /** Null for any day. */
  dueOn: string | null;
  given: Pick<ToGive, "dueDays" | "lastDay" | "today">;
  onPick: (day: string | null) => void;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <Choices label={t({ description: "The day work is due by.", message: "By" })}>
      {dueDays.map((day) => (
        <Toggle
          key={day}
          onPressedChange={() => onPick(day)}
          pressed={dueOn === day}
          size="lg"
          variant="outline"
        >
          <span className="block first-letter:uppercase">
            {showNearDay({ day, locale, today })}
          </span>
        </Toggle>
      ))}
      <Toggle
        onPressedChange={() => onPick(null)}
        pressed={dueOn === null}
        size="lg"
        variant="outline"
      >
        {t("Any day")}
      </Toggle>
      <OtherDay
        lastDay={lastDay}
        onPick={onPick}
        picked={dueOn && !dueDays.includes(dueOn) ? dueOn : null}
        today={today}
      />
    </Choices>
  );
}

/** `these` are the ones the teacher came here for. */
export type Receivers = { ids: string[]; kind: "all" | "picked" | "these" };

/** The group they came for, the whole class, or a few by name. */
export function WhoChoices({
  given: { className, isForAll, students },
  onPick,
  receivers: { ids, kind },
  these,
}: {
  given: Pick<ToGive, "className" | "isForAll" | "students">;
  onPick: (receivers: Receivers) => void;
  receivers: Receivers;
  these: string[];
}) {
  const format = useFormatter();
  const t = useExtracted();

  const nameThem = (enrollmentIds: readonly string[]) =>
    format.list(
      students
        .filter(({ enrollmentId }) => enrollmentIds.includes(enrollmentId))
        .map(({ name }) => name.short),
    );

  // One student is their name, and needs no line that says it again.
  const isOne = these.length === 1;

  return (
    <>
      <Choices label={t("Who")}>
        {these.length > 0 && (
          <Toggle
            onPressedChange={() => onPick({ ids: these, kind: "these" })}
            pressed={kind === "these"}
            size="lg"
            variant="outline"
          >
            {isOne ? nameThem(these) : t("These {count, number}", { count: these.length })}
          </Toggle>
        )}
        <Toggle
          onPressedChange={() => onPick({ ids: [], kind: "all" })}
          pressed={kind === "all"}
          size="lg"
          variant="outline"
        >
          {isForAll
            ? t({
                description: "The whole class. {name} is its name, such as 6A.",
                message: "All of {name}",
                values: { name: className },
              })
            : t({
                description:
                  "In a class of several grades, everyone but the ones who are too young for this.",
                message: "Older students",
              })}
        </Toggle>
        <PickStudents
          active={kind === "picked"}
          ids={ids}
          label={t({ description: "[button] Picks a few students by name.", message: "Pick…" })}
          onPick={(picked) => onPick({ ids: picked, kind: "picked" })}
          students={students.map(({ enrollmentId, name }) => ({
            id: enrollmentId,
            name: name.short,
          }))}
        />
      </Choices>
      {(kind === "picked" || (kind === "these" && !isOne)) && (
        <p className="text-sm" role="status">
          {nameThem(ids)}
        </p>
      )}
    </>
  );
}
